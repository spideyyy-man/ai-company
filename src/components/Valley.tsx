import {useEffect,useMemo,useState} from "react";
import {useThree} from "@react-three/fiber";
import {DataTexture,DataUtils,EquirectangularReflectionMapping,PMREMGenerator,SRGBColorSpace,Texture,TextureLoader} from "three";
import {GroundedSkybox} from "three/addons/objects/GroundedSkybox.js";
import {HDRLoader} from "three/addons/loaders/HDRLoader.js";
import {CampusDaylight} from "./CampusDaylight";
import {CampusSurface} from "./CampusSurface";
import {photoShader,photoUniforms} from "./photoDetail";

// The surroundings are a photograph: "Alps Field" by Andreas Mischok, Poly Haven, CC0 (see docs/campus/ASSET_SOURCES.md).
// Its lower half is laid flat as the meadow, the rest stands as mountains and sky. The turn puts the photographed
// sun (42.8 degrees up) on the bearing of the scene's directional light, so real and drawn shadows agree.
const turn=-102.4*Math.PI/180;
/** Where the scene's directional light stands; it plays the photographed sun. */
export const sunPosition:[number,number,number]=[-24,30.2,22];
/** The photographed sun: how far across the picture it is (0 to 1) and its height in degrees. */
export const photoSun={across:.5975,up:42.8};
/** The compass bearing (degrees, from +x towards +z) at which a point that far across the turned picture stands. */
export const bearing=(across:number)=>((across*360+180-turn*180/Math.PI)%360+360)%360;
// Ground level, the height the photo is projected from (higher keeps the meadow sharp further out) and how far the mountains stand.
const ground=-.08,eye=5,reach=600;
const origin=[0,0] as const;

function meadow(view:Texture,wide:boolean){
  const world=new GroundedSkybox(view,eye,reach,96);
  world.position.y=eye+ground;world.rotation.y=turn;world.frustumCulled=false;
  world.material.customProgramCacheKey=()=>"valley"+wide;
  world.material.fog=false;
  // Too far away for contact shadows: their depth precision runs out and blackens it.
  world.userData.unshaded=true;
  // (From high up, the meadow's average colour in the photo stands in for its local colour.)
  // Up close a photo taken from one spot smears: near the walker draw sharp grass in the photo's local colour instead.
  world.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,photoUniforms("grass"));
    shader.vertexShader="varying vec3 valleyPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvalleyPoint=(modelMatrix*vec4(transformed,1.)).xyz;");
    shader.fragmentShader="varying vec3 valleyPoint;\n"+photoShader+shader.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
// From high up, the rim where the flat meadow bends up into the mountains is stretched too, so grass runs up to the horizon.
if(valleyPoint.y<${(ground+(wide?eye:.02)).toFixed(3)}){
  float far=${wide?`smoothstep(${(ground+eye*.6).toFixed(2)},${(ground+eye).toFixed(2)},valleyPoint.y)`:"smoothstep(16.,58.,distance(valleyPoint,cameraPosition))"};
  vec3 tone=${wide?"vec3(.202,.238,.076)":"texture2D(map,vMapUv,4.5).rgb"};
  // Far-off grain would only show as a repeating grid.
  vec3 grain=mix(photoDetail(valleyPoint.xz),vec3(1.),smoothstep(50.,200.,distance(valleyPoint,cameraPosition)));
  diffuseColor.rgb=mix(tone*grain,diffuseColor.rgb,far);
}`);
  };
  return world;
}

/** The photographed valley: ground, mountains, sky and the daylight they give. A painted sky and plain lawn stand in if the photo is missing.
 *  `wide` is for views from high up (the company map): the whole meadow is drawn as sharp grass, not only the part near the walker. */
export function Valley({centre=origin,wide=false}:{centre?:readonly [number,number];wide?:boolean}){
  const {scene,invalidate,gl}=useThree();
  const [view,setView]=useState<Texture|null>(null);
  const [light,setLight]=useState<DataTexture|null>(null);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let live=true;const loaded:Texture[]=[];
    new TextureLoader().load("/palace/valley-alps-6k.webp",texture=>{
      if(!live){texture.dispose();return}
      texture.colorSpace=SRGBColorSpace;texture.anisotropy=8;
      loaded.push(texture);setView(texture);
    },undefined,()=>{gl.domElement.dataset.sky="painted";if(live)fail(true)});
    new HDRLoader().load("/palace/valley-alps-1k.hdr",texture=>{
      if(!live){texture.dispose();return}
      texture.mapping=EquirectangularReflectionMapping;
      loaded.push(texture);setLight(texture);
    },undefined,()=>{/* The lamps and the sun still light the scene. */});
    return ()=>{live=false;loaded.forEach(texture=>texture.dispose())};
  },[gl]);
  const world=useMemo(()=>view&&meadow(view,wide),[view,wide]);
  const [x,z]=centre;
  useEffect(()=>{world?.position.set(x,eye+ground,z);invalidate()},[world,x,z,invalidate]);
  useEffect(()=>{
    if(!world)return;
    gl.domElement.dataset.sky="photo";invalidate();
    return ()=>{world.geometry.dispose();world.material.dispose()};
  },[world,gl,invalidate]);
  useEffect(()=>{
    if(!light)return;
    // The directional light already plays the sun, so the copy that lights the scene has it capped.
    const capped=light.clone();
    // Half floats of positive numbers sort like the numbers themselves.
    const limit=DataUtils.toHalfFloat(3);
    capped.image={...light.image,data:(light.image.data as Uint16Array).map(v=>Math.min(v,limit))};
    capped.needsUpdate=true;
    const generator=new PMREMGenerator(gl),lighting=generator.fromEquirectangular(capped);
    generator.dispose();capped.dispose();
    scene.environment=lighting.texture;
    scene.environmentRotation.set(0,turn,0);
    scene.environmentIntensity=.6;
    invalidate();
    return ()=>{scene.environment=null;lighting.dispose();invalidate()};
  },[light,scene,invalidate,gl]);
  if(failed)return <><CampusDaylight/><CampusSurface kind={0} x={x} y={ground} z={z} w={480} h={480} color="#748a5a"/></>;
  if(!world)return null;
  return <><primitive object={world}/>
    {/* The photo cannot take shadows, so a clear sheet just above it shows those of the buildings and trees. */}
    <mesh rotation-x={-Math.PI/2} position={[x,ground+.012,z]} receiveShadow><planeGeometry args={wide?[420,420]:[120,120]}/><shadowMaterial transparent opacity={.46} color="#0d1822"/></mesh>
  </>;
}
