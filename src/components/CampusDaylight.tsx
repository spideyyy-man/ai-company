import {useEffect,useMemo,useState} from "react";
import {useThree} from "@react-three/fiber";
import {BackSide, DataTexture, DataUtils, EquirectangularReflectionMapping, PMREMGenerator, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from "three";
import {HDRLoader} from "three/addons/loaders/HDRLoader.js";

// One periodic cloud-density field. Generate the octaves once on the CPU, not per pixel per frame.
const size=512;
let density: Uint8Array | undefined;
export function bakeClouds(){
  if(density)return density;
  const field=new Float32Array(size*size);
  let seed=1831;
  const smooth=(v:number)=>v*v*(3-2*v);
  for(let n=8,weight=.47;n<=size;n*=2,weight*=.55){
    const grid=new Float32Array(n*n);
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      grid[i]=seed/4294967296;
    }
    for(let y=0;y<size;y++){
      const v=y*n/size, a=Math.floor(v), fy=smooth(v-a);
      const row=a*n,next=((a+1)%n)*n;
      for(let x=0;x<size;x++){
        const u=x*n/size, b=Math.floor(u), fx=smooth(u-b), c=(b+1)%n;
        const top=grid[row+b]*(1-fx)+grid[row+c]*fx;
        const bottom=grid[next+b]*(1-fx)+grid[next+c]*fx;
        field[y*size+x]+=(top*(1-fy)+bottom*fy)*weight;
      }
    }
  }
  density=new Uint8Array(size*size*4);
  for(let i=0;i<field.length;i++){
    const row=i-i%size;
    density[i*4]=Math.min(255,Math.round(field[i]*245));
    // Approximate directional shading using a sample towards the light.
    density[i*4+1]=Math.min(255,Math.round(field[(row+size*4)%field.length+(i+size-4)%size]*245));
    density[i*4+3]=255;
  }
  return density;
}

export function useCloudField(){
  const texture=useMemo(()=>{
    const map=new DataTexture(bakeClouds(),size,size);
    map.wrapS=map.wrapT=RepeatWrapping;
    map.magFilter=LinearFilter;
    map.minFilter=LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    return map;
  },[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return texture;
}

export const daylightShader=String.raw`
uniform sampler2D cloudField;
const vec3 sunVector = vec3(-24.,35.,22.);
vec3 daylight(vec3 ray){
  float height=max(ray.y,0.);
  float alignment=max(0.,dot(ray,normalize(sunVector)));
  vec3 haze=vec3(.83,.81,.73)+vec3(.22,.14,.06)*pow(alignment,5.);
  vec3 air=mix(haze,vec3(.065,.245,.51),1.-exp(-3.6*height));
  air+=vec3(.5,.4,.23)*pow(alignment,15.);
  // Project onto two horizontal strata with a finite distance near the horizon.
  vec2 uv=ray.xz/(height+.085);
  vec2 cumulus=texture2D(cloudField,uv*.145+vec2(.24,.56)).rg;
  float cirrus=texture2D(cloudField,uv*vec2(.07,.31)+vec2(.64,.12)).r;
  float veil=smoothstep(.46,.83,cirrus)*.45;
  air=mix(air,vec3(.96,.95,.91),veil*smoothstep(.025,.24,height));
  float cover=smoothstep(.48,.70,cumulus.r)*smoothstep(.015,.155,height);
  float shade=smoothstep(.45,.82,cumulus.g);
  vec3 vapor=mix(vec3(1.03,.998,.933),vec3(.53,.63,.73),shade*.78);
  vapor+=vec3(.8,.66,.4)*pow(alignment,7.)*(1.-shade);
  float disc=smoothstep(.99994,.99999,alignment);
  return mix(air,vapor,cover)+vec3(1.,.9,.69)*(disc+pow(alignment,320.)*.85)*(1.-cover);
}
`;
const vertex=String.raw`
varying vec3 direction;
void main(){
  direction=position;
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=clip.xyww;
}
`;
const fragment=daylightShader+String.raw`
varying vec3 direction;
void main(){
  gl_FragColor=vec4(daylight(normalize(direction)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function CampusDaylight(){
  const field=useCloudField();
  const uniforms=useMemo(()=>({cloudField:{value:field}}),[field]);
  return <mesh frustumCulled={false} renderOrder={900}>
    <boxGeometry args={[2,2,2]}/>
    <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms}
      side={BackSide} depthWrite={false}/>
  </mesh>;
}
// Photographed sky: "Kloofendal 48d Partly Cloudy (Pure Sky)" by Greg Zaal and Jarod Guest, Poly Haven, CC0.
// Its sun is 47.8 degrees up, like the scene's directional light; the rotation turns it to the light's bearing.
// It also lights the scene, from a copy with the sun capped: the directional light already plays the sun.
const skyFile="/palace/sky-kloofendal-48d-2k.hdr", skyTurn=-103.4*Math.PI/180;
export function CampusSky(){
  const {scene,invalidate,gl}=useThree();
  const [sky,setSky]=useState<DataTexture|null>(null);
  useEffect(()=>{
    let live=true,loaded:DataTexture|undefined;
    new HDRLoader().load(skyFile,texture=>{
      if(!live){texture.dispose();return}
      texture.mapping=EquirectangularReflectionMapping;
      loaded=texture;setSky(texture);
    },undefined,()=>{gl.domElement.dataset.sky="painted"/* The painted sky stays if the photograph is unavailable. */});
    return ()=>{live=false;loaded?.dispose()};
  },[gl]);
  useEffect(()=>{
    if(!sky)return;
    gl.domElement.dataset.sky="photo";
    const before=scene.background;
    scene.background=sky;
    scene.backgroundRotation.set(0,skyTurn,0);
    const capped=sky.clone();
    // Half floats of positive numbers sort like the numbers themselves.
    const limit=DataUtils.toHalfFloat(3);
    capped.image={...sky.image,data:(sky.image.data as Uint16Array).map(v=>Math.min(v,limit))};
    capped.needsUpdate=true;
    const generator=new PMREMGenerator(gl),lighting=generator.fromEquirectangular(capped);
    generator.dispose();capped.dispose();
    scene.environment=lighting.texture;
    scene.environmentRotation.set(0,skyTurn,0);
    scene.environmentIntensity=.5;
    invalidate();
    return ()=>{scene.background=before;scene.environment=null;lighting.dispose();invalidate()};
  },[sky,scene,invalidate,gl]);
  return sky?null:<CampusDaylight/>;
}
