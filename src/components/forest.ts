import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,InstancedMesh,Mesh,MeshStandardMaterial,Object3D,Vector3} from "three";
import {MeshSurfaceSampler} from "three/addons/math/MeshSurfaceSampler.js";

/** Covers the bare ridge model in clumped tree canopy, meadow clearings and rock, all in world space. */
export function forestMaterial(){
  const material=new MeshStandardMaterial({color:"#ffffff",roughness:1});
  material.customProgramCacheKey=()=>"forest-ridge";
  material.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 hillPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nhillPoint=(modelMatrix*vec4(position,1.)).xyz;");
    shader.fragmentShader=`varying vec3 hillPoint;
float hillHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float hillNoise(vec2 p){vec2 c=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hillHash(c),hillHash(c+vec2(1,0)),f.x),mix(hillHash(c+vec2(0,1)),hillHash(c+1.),f.x),f.y);}
`+shader.fragmentShader.replace("#include <color_fragment>",`
  vec2 ground=hillPoint.xz+hillPoint.y*.6;
  float stand=hillNoise(ground*.075)*.65+hillNoise(ground*.21)*.35;
  float crown=hillNoise(ground*.95),leaf=hillNoise(ground*3.1);
  vec3 wood=mix(vec3(.012,.035,.014),vec3(.075,.135,.040),smoothstep(.25,.8,crown))*(.75+.5*leaf);
  vec3 meadow=mix(vec3(.13,.19,.06),vec3(.24,.23,.09),hillNoise(ground*.4))*(.85+.3*leaf);
  vec3 land=mix(meadow,wood,smoothstep(.34,.52,stand));
  vec3 rock=vec3(.17,.165,.15)*(.6+.8*hillNoise(vec2(ground.x*.5,hillPoint.y*1.7)));
  diffuseColor.rgb=mix(land,rock,smoothstep(19.,30.,hillPoint.y+9.*(stand-.5)+3.*(crown-.5)));
`);
  };
  return material;
}

/** Tufts of grass blades for the lawns near the walking area; one draw call. */
export function grassTufts(sites:[number,number][]){
  const positions:number[]=[],normals:number[]=[],colors:number[]=[];
  for(let blade=0;blade<9;blade++){
    const turn=blade*2.4,reach=.02+blade*.011,x=Math.cos(turn)*reach,z=Math.sin(turn)*reach;
    const height=.07+(blade*7%9)*.009,dx=Math.cos(turn+1.6)*.008,dz=Math.sin(turn+1.6)*.008;
    positions.push(x-dx,0,z-dz, x+dx,0,z+dz, x*1.7,height,z*1.7);
    for(const shade of [.6,.6,1.05]){normals.push(0,1,0);colors.push(shade,shade,shade)}
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
  geometry.setAttribute("normal",new Float32BufferAttribute(normals,3));
  geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
  const mesh=new InstancedMesh(geometry,new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:1}),sites.length);
  const pose=new Object3D(),tint=new Color();
  sites.forEach(([x,z],i)=>{
    pose.position.set(x,-.085,z);pose.rotation.set(0,i*2.399,0);pose.scale.setScalar(.7+((i*37)%19)/22);pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
    mesh.setColorAt(i,tint.set(["#566f34","#667a3c","#486331","#767c44"][(i*13+(i>>3))%4]));
  });
  mesh.receiveShadow=true;mesh.computeBoundingSphere();
  return mesh;
}

/** Lawn positions clear of the arrival walk, the paths, the building and the water. */
export function grassSites(end:number,bank:(z:number)=>number){
  const sites:[number,number][]=[];
  let seed=977;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<60000&&sites.length<30000;i++){
    const x=-32+random()*58,z=end-6+random()*(46-end);
    const open=z>6?Math.abs(x)>4.2:Math.abs(x)>19.6;
    const path=Math.abs(Math.abs(x)-18)<1.3||Math.abs(z-4)<1.3||Math.abs(z-end-3)<1.3;
    if(open&&!path&&x<bank(z)-.6)sites.push([x,z]);
  }
  return sites;
}

export const reforest=(ridges:Object3D,material:MeshStandardMaterial)=>ridges.traverse(object=>{if(object instanceof Mesh)object.material=material});

export type TreeSite=[x:number,z:number,height:number,fir:boolean,y?:number];

/** Trees standing on the slopes, in clumps, so the hill outlines are ragged rather than smooth. */
export function slopeSites(ridges:Object3D,count=4200){
  const sites:TreeSite[]=[];
  let seed=311;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const point=new Vector3();
  ridges.updateMatrixWorld(true);
  ridges.traverse(object=>{
    if(!(object instanceof Mesh))return;
    const sampler=new MeshSurfaceSampler(object);
    // Present in three.js, missing from its type definitions.
    (sampler as unknown as {setRandomGenerator(next:()=>number):void}).setRandomGenerator(random);sampler.build();
    for(let i=0;i<count*6&&sites.length<count;i++){
      sampler.sample(point);point.applyMatrix4(object.matrixWorld);
      // Below the rocky tops, and only inside stands so clearings stay open.
      if(point.y<.5||point.y>21||Math.sin(point.x*.16)+Math.sin(point.z*.13+point.x*.07)<.15)continue;
      // Sunk by most of a trunk: seen from far off, a bare stem reads as a floating crown.
      const height=1.7+random()*2;
      sites.push([point.x,point.z,height,random()<.72,point.y-height*.42]);
    }
  });
  return sites;
}
