import {Avatar,directorAvatar} from "./PeopleKit";
import {useEffect, useState} from "react";
import {useFrame, useThree} from "@react-three/fiber";
import {CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {headquarters, type DepartmentPlan, roomAddress} from "../scene/officeLayout";
import {Print} from "./OfficePrimitives";
import {loadFinish,tiled,Plant} from "./finishes";

// UVs in the Blender source are metric. The finish repeats once per metre.
function finish(wood:boolean) {
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=512;
 const ctx=canvas.getContext("2d")!;
 const image=ctx.createImageData(512,512);
 let seed=32;
 function noise(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const offset=(y*512+x)*4;
   const grain=x+.9*Math.sin(y*.012272+Math.sin(x*.09))+.7*Math.cos(y*.036816+x*.07);
   const mottling=3*Math.sin(x*.02454+y*.03682)+4*Math.sin(y*.0859-x*.07363);
   const joint=x<2||y<2;
   const level=wood?218+14*Math.sin(grain*.51542)+7*Math.sin(grain*1.8532)+noise()*13:
     joint?150:233+mottling+(noise()-.5)*17;
   image.data[offset]=image.data[offset+1]=image.data[offset+2]=level;
   image.data[offset+3]=255;
 }
 ctx.putImageData(image,0,0);
 const texture=new CanvasTexture(canvas);
 texture.colorSpace=SRGBColorSpace;
 texture.wrapS=texture.wrapT=RepeatWrapping;
 texture.anisotropy=4;
 return texture;
}

function release(model:Group) {
 const materials=new Set<MeshStandardMaterial>();
 model.traverse(object=>{
   if(!(object instanceof Mesh))return;
   object.geometry.dispose();
   materials.add(object.material);
 });
 materials.forEach(material=>{material.map?.dispose();material.dispose();});
}

type Props={
 name:string; accent:string; floors:{rooms:DepartmentPlan[]}[];
 onDirector:()=>void; onDirectory:()=>void; onPlanner?:()=>void; onReception?:()=>void;
 onLoad:(state:"ready"|"failed")=>void;
};

export function Headquarters({name,accent,floors,onDirector,onDirectory,onLoad,onPlanner,onReception}:Props){
 const [model,setModel]=useState<Group>();
 const {gl}=useThree();

 useEffect(()=>{
   let mounted=true;
   let owned:Group|undefined;
   new GLTFLoader().load("/palace/headquarters.glb",({scene})=>{
     if(!mounted){release(scene);return;}
     if(!scene.getObjectByName("AtriumBronze")||!scene.getObjectByName("WestGlazing")||!scene.getObjectByName("EastGlazing")){
       release(scene);onLoad("failed");return;
     }
     const stone=finish(false),wood=finish(true);
     scene.name="Headquarters";
     scene.traverse(object=>{
       if(!(object instanceof Mesh))return;
       const material=object.material as MeshStandardMaterial;
       if(material.name==="Glazing"){
         material.transparent=true;
         material.opacity=.21;
         material.depthWrite=false;
       }
       if(material.name==="Oak"||material.name==="Limestone"){
         material.map=material.name==="Oak"?wood:stone;
         material.bumpMap=material.map;
         material.bumpScale=material.name==="Oak"?.001:.003;
       }
       object.castShadow=object.name.startsWith("Atrium")&&!material.transparent;
       object.receiveShadow=true;
     });
     for(const side of ["West","East"]) {
       const leaf=new Group();
       leaf.name=side+"Door";
       for(const part of ["Glazing","Bronze","Rib"])leaf.add(scene.getObjectByName(side+part)!);
       scene.add(leaf);
     }
     // Photographed oak replaces the drawn grain once it has loaded (the UVs are metric; a tile spans 2 m).
     void loadFinish("wood").then(maps=>{
       if(!maps||!mounted)return;
       scene.traverse(object=>{
         const material=object instanceof Mesh?object.material as MeshStandardMaterial:undefined;
         if(material?.name!=="Oak"||material.normalMap)return;
         Object.assign(material,tiled(maps,.5,.5));
         material.bumpMap=null;material.color.set("#ecdcc6");material.needsUpdate=true;
       });
     });
     owned=scene;
     setModel(scene);
     onLoad("ready");
     gl.shadowMap.needsUpdate=true;
   },undefined,()=>{if(mounted)onLoad("failed");});
   return ()=>{mounted=false;if(owned)release(owned);};
 },[gl,onLoad]);

 useFrame(({camera})=>{
   if(!model)return;
   const {x,z}=camera.position;
   // Proximity rather than a time delay keeps faster guided visitors clear of the leaves.
   const proximity=Math.max(0,Math.min(1,(3.5-Math.max(Math.abs(z-headquarters.entrance),Math.abs(x)-.9))/2.4));
   const shift=1.55*proximity*proximity*(3-2*proximity);
   model.getObjectByName("WestDoor")!.position.x=-shift;
   model.getObjectByName("EastDoor")!.position.x=shift;
 });

 if(!model)return null;
 const entries=floors.flatMap(({rooms},i)=>rooms.map(r=>(i?"L"+i:"G")+"   "+roomAddress(r,rooms)+"   "+r.name));
 const directory=entries.slice(0,4);
 if(entries.length>4)directory.push("Open directory for all "+entries.length+" departments");
 return <group>
   <primitive object={model}/>
   {[-1,1].map(side=><Plant key={side} kind="tall" p={[side*7.7,0,5.7]} scale={1.6} turn={side}/>)}

   <Print lines={[name,"H E A D Q U A R T E R S"]} w={8.29} h={1.43} y={4.21} z={10.744} bg="#192728"/>
   <mesh position={[0,3.44,12.253]}><planeGeometry args={[7.92,.062]}/><meshBasicMaterial color={accent}/></mesh>
   <Print lines={["↑   Department gallery"]} w={5.56} h={.49} y={3.32} z={3.41}/>
   <group onClick={e=>{e.stopPropagation();onDirector();}}>
     <Print lines={["Director’s desk",name,"Open work desk  ↗"]} x={-4.9} y={1.85} z={5.333} w={3.34} h={1.46}/>
   </group>
   <group position={[-2.85,0,5.75]} rotation-y={-.7} onClick={e=>{e.stopPropagation();onDirector();}}>
     <Avatar index={directorAvatar} pose="standing"/>
     <mesh rotation-x={-Math.PI/2} position-y={.012}><ringGeometry args={[.42,.5,48]}/><meshBasicMaterial color={accent} toneMapped={false}/></mesh>
     <Print lines={["Director","Talk or give work  ↗"]} y={2.08} z={0} w={1.25} h={.34} bg="#254342"/>
   </group>
   {onPlanner&&<group position={[2.85,0,5.75]} rotation-y={.7} onClick={e=>{e.stopPropagation();onPlanner();}}>
     {/* Office planning lectern: the in-world way to add departments. */}
     <mesh position-y={.5} castShadow><boxGeometry args={[.5,1,.36]}/><meshStandardMaterial color="#5b4a3a" roughness={.8}/></mesh>
     <mesh position={[0,1.06,.04]} rotation-x={-.45}><boxGeometry args={[.72,.04,.5]}/><meshStandardMaterial color="#d0c0a1"/></mesh>
     <mesh rotation-x={-Math.PI/2} position-y={.012}><ringGeometry args={[.42,.5,48]}/><meshBasicMaterial color={accent} toneMapped={false}/></mesh>
     <Print lines={["Plan your office","+ Add a department  ↗"]} y={1.62} z={0} w={1.4} h={.38} bg="#254342"/>
   </group>}
   {onReception&&<group position={[-3.6,0,13]} rotation-y={.3} onClick={e=>{e.stopPropagation();onReception();}}>
     {/* Reception stands by the entrance: company setup happens here. */}
     <mesh position-y={.52} castShadow><boxGeometry args={[1.7,1.04,.6]}/><meshStandardMaterial color="#5b4a3a" roughness={.8}/></mesh>
     <mesh position-y={1.07}><boxGeometry args={[1.86,.07,.74]}/><meshStandardMaterial color="#d0c0a1"/></mesh>
     <mesh rotation-x={-Math.PI/2} position-y={.02}><ringGeometry args={[1.05,1.15,48]}/><meshBasicMaterial color={accent} toneMapped={false}/></mesh>
     <Print lines={["Reception","Set up your company  ↗"]} y={1.75} z={0} w={1.9} h={.6} bg="#254342"/>
   </group>}
   <group onClick={e=>{e.stopPropagation();onDirectory();}}>
     <Print lines={[floors.length>1?"Directory   /   Lift":"Directory   /   Ground floor",...(directory.length?directory:["No departments yet"])]} x={4.9} y={1.85} z={5.333} w={3.34} h={1.46}/>
   </group>
   {[-1,1].map(s=><pointLight key={s} position={[s*4.3,4.25,6.45]} intensity={27} distance={9} color="#ffdea9"/>)}
 </group>;
}
