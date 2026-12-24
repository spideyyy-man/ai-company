import {daylightShader,useCloudField} from "./CampusDaylight";
import {photoShader,photoUniforms} from "./photoDetail";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, MeshStandardMaterial, Vector2 } from "three";

const noiseSource = String.raw`
float hash(vec2 point) {
  return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 point) {
  vec2 cell = floor(point), f = fract(point);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
             mix(hash(cell+vec2(0,1)),hash(cell+1.0),f.x),f.y);
}
`;

const vertexShader = String.raw`
varying vec3 worldPoint;
void main() {
  vec4 point = modelMatrix * vec4(position, 1.);
  worldPoint = point.xyz;
  gl_Position = projectionMatrix * viewMatrix * point;
}
`;
const waterShader = daylightShader + String.raw`
uniform float clockTime;
uniform vec3 baseColor;
uniform vec3 skyColor;
uniform vec3 shoreColor;
uniform vec2 lakeBounds;
varying vec3 worldPoint;
` + noiseSource + String.raw`
void main() {
  vec2 p = worldPoint.xz;
  float along = (p.y-lakeBounds.x)/lakeBounds.y;
  if (abs(along)>=1.0) discard;
  float bowl = sqrt(1.0-along*along);
  float bank = 22.7 + .70*sin(p.y*.29) + .48*sin(p.y*.61+.5) + (1.0-bowl)*8.0;
  float farBank = bank + bowl*(18.4 + 2.0*noise(vec2(p.y*.12,1.0)));
  float shore = min(p.x-bank,farBank-p.x);
  if (shore < 0.0) discard;
  float depth = smoothstep(0.0, 5.2, shore);
  // Mipmapped, crossing capillary ripples. Fade fine detail before it aliases at grazing angles.
  float distanceToEye=length(cameraPosition-worldPoint);
  float detail = noise(p*.58 + clockTime*.028);
  vec2 gust=texture2D(cloudField,p*vec2(.19,.08)+clockTime*vec2(-.022,.013)).rg;
  vec2 ripple=texture2D(cloudField,vec2(p.x+p.y,p.y-p.x)*vec2(.34,.19)+clockTime*vec2(.043,.028)).rg;
  vec2 slope=(gust-.5)*.115+(ripple.yx-.5)*.16*(1.-smoothstep(6.,24.,distanceToEye));
  slope*=1.-.7*smoothstep(13.,48.,distanceToEye);
  vec3 normal = normalize(vec3(slope.x,1.0,slope.y));
  vec3 eye = normalize(cameraPosition-worldPoint);
  float fresnel = .025 + .975*pow(1.0-clamp(dot(eye,normal),0.0,1.0),5.0);
  vec3 reflection = reflect(-eye,normal);
  vec3 sunlight = normalize(sunVector);
  float glint = pow(max(dot(reflection,sunlight),0.0),92.0) * (.34 + .66*detail);
  float shoal = noise(p*1.48) * (1.0-depth);
  vec3 transmitted = mix(shoreColor*(.82+.4*shoal),baseColor,depth);
  // The wooded far shore mirrors as a dark, ragged band below the sky.
  float bearing = atan(reflection.z,reflection.x);
  float skyline = .045 + .06*noise(vec2(bearing*9.0,2.0)) + .025*noise(vec2(bearing*41.0,7.0));
  vec3 above = mix(vec3(.035,.075,.040),daylight(reflection),smoothstep(skyline-.012,skyline+.012,reflection.y));
  vec3 reflected = mix(baseColor*.45,above,.74+.16*detail);
  fresnel = .16 + .84*fresnel;
  vec3 water = mix(transmitted*.55,reflected,fresnel) + vec3(.85,.69,.46)*glint*.36;
  float mist = smoothstep(31.0,135.0,length(cameraPosition-worldPoint));
  gl_FragColor = vec4(mix(water,skyColor,mist*.55),1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

type SurfaceProps = { kind: number; x: number; y: number; z: number; w: number; h: number; color: string };

function Water({ x,y,z,w,h,color }: SurfaceProps) {
  const field=useCloudField();
  const uniforms=useMemo(()=>({
    cloudField:{value:field},
    clockTime:{value:0}, baseColor:{value:new Color(color)}, lakeBounds:{value:new Vector2(z,h*.5)},
    shoreColor:{value:new Color("#6e8460")}, skyColor:{value:new Color("#b4cdda")},
  }),[color,h,z,field]);
  const motion=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
  useFrame(state=>{ if(!motion.matches) uniforms.clockTime.value=state.clock.elapsedTime; });
  return <mesh position={[x,y,z]} rotation-x={-Math.PI/2}><planeGeometry args={[w,h]}/>
    <shaderMaterial vertexShader={vertexShader} fragmentShader={waterShader} uniforms={uniforms}/>
  </mesh>;
}

function Ground({ kind,x,y,z,w,h,color }: SurfaceProps) {
  const material=useMemo(()=>{
    const ground = new MeshStandardMaterial({color, roughness: kind === 2 ? .89 : 1});
    ground.customProgramCacheKey = () => "campus-ground-" + kind;
    ground.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, photoUniforms(kind === 2 ? "paving" : "grass"));
      shader.vertexShader = "varying vec2 yardPoint;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nyardPoint = (modelMatrix * vec4(position,1.)).xz;",
      );
      // Photographed paving or grass for close detail; broad variation stays procedural.
      const pattern = kind === 2 ? String.raw`
        diffuseColor.rgb *= photoDetail(p);
      ` : String.raw`
        float soil = noise(p*.13)*.30 + noise(p*.52)*.16;
        diffuseColor.rgb *= .70 + soil;
        diffuseColor.rgb *= mix(vec3(.94,1.05,.90),vec3(1.12,1.03,.93),noise(p*.27));
        diffuseColor.rgb *= photoDetail(p);
      `;
      shader.fragmentShader = "varying vec2 yardPoint;\n" + noiseSource + photoShader + shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nvec2 p = yardPoint;\n" + pattern,
      );
    };
    return ground;
  },[kind,color]);
  useEffect(()=>()=>material.dispose(),[material]);
  return <mesh receiveShadow position={[x,y,z]} rotation-x={-Math.PI/2} material={material}>
    <planeGeometry args={[w,h]}/>
  </mesh>;
}
export function CampusSurface(props: SurfaceProps) {
  return props.kind === 1 ? <Water {...props}/> : <Ground {...props}/>;
}
