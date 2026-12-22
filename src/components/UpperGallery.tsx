import {useEffect,useMemo} from "react";
import {BoxGeometry,Color,Group,InstancedMesh,Matrix4,MeshStandardMaterial} from "three";
import {floorElevation,floorName,type DepartmentPlan} from "../scene/officeLayout";
import {Print} from "./OfficePrimitives";

type Part=[number,number,number,number,number,number,string];
// One exterior batch keeps the building silhouette intact as detailed interiors
// are unloaded. Bearing columns use the two pairs of existing ground bollards.
export function GalleryStructure({floors,level}:{floors:{rooms:DepartmentPlan[];end:number}[];level:number}){
 const shell=useMemo(()=>{
   const parts:Part[]=[];
   const steel="#424d4d",stone="#b6ad99",glass="#476369",trim="#ac8a61";
   const height=floorElevation(floors.length-1);
   for(const side of [-1,1]){
     for(const z of [2.25,floors[0].end+6.4]){
       parts.push([side*3.15,height/2,z,.26,height,.26,steel]);
     }
   }
   floors.forEach(({rooms,end},i)=>{
     const y=floorElevation(i),depth=3.12-end-6.5,z=3.12-depth/2;
     if(i>0){
       for(const side of [-1,1])parts.push([side*3.12,y-.36,z,.28,.44,depth,steel]);
       for(const r of rooms)parts.push([r.side*9.1,y-.37,r.z,12.28,.47,.31,steel]);
     }
     if(i===level)return;
     parts.push([0,y+1.64,z,6.25,3.32,depth,glass],[0,y+3.39,z,6.45,.19,depth,stone]);
     // Bronze fins break up the elevation, using the same 1.65 m bay rhythm as the active glazing.
     for(let x=-3;x<=3;x+=1.5)parts.push([x,y+1.65,3.15,.085,3.3,.16,trim]);
     for(const r of rooms){
       parts.push([r.side*6,y+1.62,r.z,5.84,3.27,2.56,glass],
         [r.x,y+1.64,r.z,6.22,3.3,r.width,glass]);
       for(const dy of [-.1,3.32])parts.push([r.x,y+dy,r.z,6.46,.21,r.width+.18,stone]);
       for(const sign of [-1,1])for(let dx=-3;dx<=3;dx+=1.5){
         parts.push([r.x+dx,y+1.6,r.z+sign*r.width/2,.105,3.22,.18,trim]);
       }
     }
   });
   const mesh=new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial({roughness:.42,metalness:.29}),parts.length);
   const matrix=new Matrix4();
   parts.forEach(([x,y,z,w,h,d,color],i)=>{
     mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
     mesh.setColorAt(i,new Color(color));
   });
   mesh.computeBoundingSphere();mesh.receiveShadow=true;
   return mesh;
 },[floors,level]);
 useEffect(()=>()=>{shell.dispose();shell.geometry.dispose();shell.material.dispose();},[shell]);
 return <primitive object={shell}/>;
}
// Build the active level only. Floor bays align with the existing gallery roof
// and glass bridges meet the exact 2.4 m openings of their department suites.
function buildGallery(rooms:DepartmentPlan[],end:number){
 const solid:Part[]=[],glass:Part[]=[],metal:Part[]=[];
 const oak="#ae825d",bronze="#796044",frame="#313d40",stone="#cabca8",pane="#abcacc";
 const front=3.12,back=end+6.5;
 const slab=(x:number,z:number,w:number,d:number)=>{
   solid.push([x,-.155,z,w,.27,d,"#82796e"],[x,-.011,z,w,.022,d,stone]);
 };
 slab(0,(front+back)/2,6.32,front-back);
 for(let z=front-1.15;z>back;z-=1.15)metal.push([0,.001,z,6.27,.002,.009,bronze]);
 for(const x of [-1.8,1.8])metal.push([x,.001,(front+back)/2,.018,.002,front-back,bronze]);
 function wall(x:number,a:number,b:number){
   if(b-a<.01)return;
   const z=(a+b)/2;
   glass.push([x,1.71,z,.032,3.28,b-a,pane]);
   metal.push([x,.11,z,.12,.22,b-a,frame],[x,1.1,z,.095,.064,b-a,bronze]);
   const bays=Math.ceil((b-a)/1.65);
   for(let i=0;i<=bays;i++)metal.push([x,1.7,a+i*(b-a)/bays,.069,3.4,.063,frame]);
 }
 for(const side of [-1,1]){
   let edge=front;
   for(const r of rooms.filter(r=>r.side===side)){
     wall(side*3.12,r.z+1.34,edge);
     edge=r.z-1.34;
     slab(side*6.02,r.z,5.72,2.68);
     for(const k of [-1,1]){
       const z=r.z+k*1.31;
       glass.push([side*6,1.67,z,5.76,3.22,.03,pane]);
       metal.push([side*6,.1,z,5.76,.2,.11,frame],[side*6,1.1,z,5.76,.065,.09,bronze]);
       for(let i=0;i<4;i++)metal.push([side*(3.15+i*1.45),1.66,z,.055,3.32,.055,frame]);
     }
   }
   wall(side*3.12,back,edge);
 }
 for(const z of [back,front]){
   solid.push([0,1.73,z,6.3,3.46,.16,frame]);
   for(let i=-17;i<=17;i++)solid.push([i*.176,1.71,z+(z===front?-.1:.1),.14,3.42,.042,oak]);
 }
 // Lift doors face the circulation aisle, behind the arrival point.
 metal.push([0,1.31,front-.17,2.38,2.62,.12,frame]);
 for(const s of [-1,1])metal.push([s*.544,1.24,front-.24,1.076,2.48,.048,"#b4a28a"]);
 const group=new Group();
 function batch(parts:Part[],material:MeshStandardMaterial){
   const mesh=new InstancedMesh(new BoxGeometry(),material,parts.length),matrix=new Matrix4();
   parts.forEach(([x,y,z,w,h,d,color],i)=>{
     mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
     mesh.setColorAt(i,new Color(color));
   });
   mesh.receiveShadow=true;
   mesh.computeBoundingSphere();
   group.add(mesh);
 }
 batch(solid,new MeshStandardMaterial({roughness:.62}));
 batch(metal,new MeshStandardMaterial({roughness:.34,metalness:.54}));
 batch(glass,new MeshStandardMaterial({transparent:true,opacity:.23,depthWrite:false,roughness:.17}));
 return group;
}

export function UpperGallery({rooms,end,level,onLift}:{rooms:DepartmentPlan[];end:number;level:number;onLift:()=>void}){
 const shell=useMemo(()=>buildGallery(rooms,end),[rooms,end]);
 useEffect(()=>()=>shell.children.forEach(mesh=>{
   if(mesh instanceof InstancedMesh){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
 }),[shell]);
 return <group name={"Gallery "+level}>
   <primitive object={shell}/>
   <group rotation-y={Math.PI} onClick={event=>{event.stopPropagation();onLift();}}>
     <Print lines={["Lift   /   "+floorName(level),"Return to lobby"]} y={1.62} z={-2.81} w={1.62} h={.53}/>
   </group>
   <Print lines={[floorName(level),"Department gallery"]} y={1.7} z={end+6.65} w={3.43} h={1.13}/>
 </group>;
}
