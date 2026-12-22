import {Color, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, type IUniform, type MeshStandardMaterialParameters} from "three";

// Photographed CC0 surfaces from Poly Haven (see docs/campus/ASSET_SOURCES.md).
// A surface keeps its own colour; the photo adds real texture by multiplying it by
// (photo / photo average), so lawns stay the lawn colour and paths stay the path colour.
export type PhotoKind = "grass" | "paving" | "deck";
const files: Record<PhotoKind, string> = {grass: "/palace/photo-grass.webp", paving: "/palace/photo-paving.webp", deck: "/palace/photo-deck.webp"};
// Metres covered by one tile of the photo.
const metres: Record<PhotoKind, number> = {grass: 2.4, paving: 3.2, deck: 2.2};

type Uniforms = {photoMap: IUniform<Texture | null>; photoMean: IUniform<Color>; photoReady: IUniform<number>; photoMetres: IUniform<number>};
const shared = new Map<PhotoKind, Uniforms>();

function average(image: CanvasImageSource) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d", {willReadFrequently: true})!;
  context.drawImage(image, 0, 0, 32, 32);
  const data = context.getImageData(0, 0, 32, 32).data;
  const mean = new Color(0, 0, 0), sample = new Color();
  for (let i = 0; i < data.length; i += 4) mean.add(sample.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, SRGBColorSpace));
  return mean.multiplyScalar(4 / data.length);
}

/** Shared uniforms for one photo; the texture fades in once it has loaded. */
export function photoUniforms(kind: PhotoKind): Uniforms {
  let uniforms = shared.get(kind);
  if (uniforms) return uniforms;
  const made: Uniforms = {photoMap: {value: null}, photoMean: {value: new Color(1, 1, 1)}, photoReady: {value: 0}, photoMetres: {value: metres[kind]}};
  shared.set(kind, made);
  new TextureLoader().load(files[kind], texture => {
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.anisotropy = 8;
    made.photoMean.value = average(texture.image as CanvasImageSource);
    made.photoMap.value = texture;
    made.photoReady.value = 1;
  }, undefined, () => { /* Without the photo the surface keeps its plain colour. */ });
  return made;
}

// Two scales blended so the repeat is hard to see; far away the mipmaps settle on the average (no change).
export const photoShader = String.raw`
uniform sampler2D photoMap;
uniform vec3 photoMean;
uniform float photoReady;
uniform float photoMetres;
vec3 photoDetail(vec2 p) {
  vec3 near = texture2D(photoMap, p / photoMetres).rgb;
  vec3 wide = texture2D(photoMap, p / (photoMetres * 2.71) + vec2(.37, .61)).rgb;
  vec3 ratio = sqrt(near * wide) / max(photoMean, vec3(.02));
  // Mostly brightness: full per-channel ratios over-saturate dark grain into yellow and green.
  float light = dot(ratio, vec3(.2126, .7152, .0722));
  vec3 detail = clamp(mix(vec3(light), ratio, .3), 0.0, 2.5);
  return mix(vec3(1.0), detail, photoReady);
}
`;

/** A standard material with photo detail mapped by world position (top-down), so boxes of any size never stretch it. */
export function photoMaterial(kind: PhotoKind, parameters: MeshStandardMaterialParameters) {
  const material = new MeshStandardMaterial(parameters);
  material.customProgramCacheKey = () => "photo-" + kind + (parameters.vertexColors ? "-vc" : "");
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, photoUniforms(kind));
    shader.vertexShader = "varying vec3 photoPoint;\n" + shader.vertexShader.replace("#include <begin_vertex>", String.raw`#include <begin_vertex>
vec4 photoWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
photoWorld = instanceMatrix * photoWorld;
#endif
photoPoint = (modelMatrix * photoWorld).xyz;`);
    shader.fragmentShader = "varying vec3 photoPoint;\n" + photoShader + shader.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\ndiffuseColor.rgb *= photoDetail(photoPoint.xz);");
  };
  return material;
}
