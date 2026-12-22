import {useEffect, useMemo} from "react";
import {BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial} from "three";
import {pierZ, roomAddress, type DepartmentPlan} from "../scene/officeLayout";
import {Print} from "./OfficePrimitives";

type Beam=[x:number,y:number,z:number,w:number,h:number,d:number,colour:string];
type Props={rooms:DepartmentPlan[];end:number;onEnter:(id:string)=>void;upper?:boolean};

// A glazed central roof on continuous steel edge girders, with a timber-lined
// connecting canopy from the gallery to each occupied or vacant department.
function gallery(rooms:DepartmentPlan[],end:number,signOffset:number){
 const group=new Group();
 if(!rooms.length)return group;
 const steel="#373e3c",oak="#ae825d",brass="#cca472";
 const solid:Beam[]=[],panes:Beam[]=[],light:Beam[]=[];
 const front=3.16,back=end+6.4,depth=front-back,z=(front+back)/2;
 for(const side of [-1,1]){
   solid.push([side*3.15,3.32,z,.22,.46,depth,steel],
     [side*1.94,3.53,z,2.28,.1,depth,oak],
     [side*.79,3.41,z,.09,.29,depth,steel]);
   light.push([side*2.78,3.46,z,.045,.06,depth,"#ffe2a7"]);
   // End posts share the existing bollard plinths and their collision volumes.
   for(const at of [back,2.25])solid.push([side*3.15,2.04,at,.155,2.13,.155,steel]);
 }
 const bays=Math.ceil(depth/2.3);
 for(let i=0;i<=bays;i++){
   const at=front-depth*i/bays;
   solid.push([0,3.34,at,6.14,.14,.094,steel]);
   if(i<bays)panes.push([0,3.485,at-depth/bays/2,1.54,.033,depth/bays-.05,"#bce2dd"]);
 }
 for(const r of rooms){
   const {side}=r;
   solid.push([side*3.15,1.56,pierZ(r),.185,3.12,.185,steel],
     [side*3.15,.17,pierZ(r),.29,.34,.29,brass],
     [side*6,3.39,r.z,5.74,.17,2.72,oak],
     [side*6,3.49,r.z,5.78,.06,2.79,steel]);
   for(const k of [-1,1])solid.push([side*6,3.24,r.z+k*1.34,5.74,.24,.124,steel]);
   // Suspended two-sided support and nameplate aligned with the doorway.
   solid.push([side*1.83,2.98,r.z+signOffset,2.25,.62,.069,steel]);
   for(const x of [1.02,2.62])solid.push([side*x,3.39,r.z+signOffset,.026,.29,.026,brass]);
   light.push([side*6,3.29,r.z,4.97,.04,.058,"#ffe1ad"]);
 }
 function batch(items:Beam[],material:MeshStandardMaterial){
   const mesh=new InstancedMesh(new BoxGeometry(),material,items.length);
   const matrix=new Matrix4();
   items.forEach(([x,y,z,w,h,d,colour],index)=>{
     mesh.setMatrixAt(index,matrix.makeScale(w,h,d).setPosition(x,y,z));
     mesh.setColorAt(index,new Color(colour));
   });
   mesh.castShadow=items===solid;
   mesh.receiveShadow=items===solid;
   mesh.computeBoundingSphere();
   group.add(mesh);
 }
 batch(solid,new MeshStandardMaterial({roughness:.56,metalness:.15}));
 batch(panes,new MeshStandardMaterial({roughness:.23,transparent:true,opacity:.29,depthWrite:false}));
 batch(light,new MeshStandardMaterial({emissive:"#ffddb0",emissiveIntensity:1.5}));
 return group;
}

export function CoveredGallery({rooms,end,onEnter,upper}:Props){
 // The lift exits closer to the first pair of signs than the ground lobby.
 // Centre those signs over their bays, keeping mounts and lettering aligned.
 const signOffset=upper?0:1.38;
 const model=useMemo(()=>gallery(rooms,end,signOffset),[rooms,end,signOffset]);
 useEffect(()=>()=>{
   model.children.forEach(item=>{
     if(item instanceof InstancedMesh){
       item.dispose();item.geometry.dispose();item.material.dispose();
     }
   });
 },[model]);
 return <group>
   <primitive object={model}/>
   {rooms.map(r=><group key={r.id} onClick={event=>{event.stopPropagation();onEnter(r.id);}}>
     <Print lines={[r.side<0?"←   "+roomAddress(r,rooms):roomAddress(r,rooms)+"   →",r.name]}
        w={2.20} h={.58} x={r.side*1.83} y={2.98} z={r.z+signOffset+.04}/>
   </group>)}
 </group>;
}
