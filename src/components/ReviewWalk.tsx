import {useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import {Group,Vector3} from "three";
import {Box,Print} from "./OfficePrimitives";
import type {Seat} from "./OfficeRoom";
import type {DepartmentPlan} from "../scene/officeLayout";
import type {Work} from "./WorkDesk";
// This trip visualises an existing delivery awaiting a human decision.
export function ReviewWalk({person,room,end,index,work,open}:{person:Seat;room:DepartmentPlan;end:number;index:number;work:Work;open:()=>void}){
 const body=useRef<Group>(null),left=useRef<Group>(null),right=useRef<Group>(null),distance=useRef(0);
 const stopX=(index%4-1.5)*.65,stopZ=end+1.45+Math.floor(index/4)*.65;
 const points=useMemo(()=>[[room.side*5.1,room.z],[room.side*1.85,room.z],[room.side*1.85,stopZ],[stopX,stopZ]].map(([x,z])=>new Vector3(x,0,z)),[room.side,room.z,stopX,stopZ]);
 const lengths=useMemo(()=>points.slice(1).map((p,i)=>p.distanceTo(points[i])),[points]);
 const reduced=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
 useFrame((_,dt)=>{if(!body.current)return;const total=lengths.reduce((a,b)=>a+b,0);
 distance.current=reduced.matches?total:Math.min(total,distance.current+Math.min(dt,.1)*1.6);
 let at=distance.current,i=0;while(i<lengths.length-1&&at>lengths[i])at-=lengths[i++];
 body.current.position.lerpVectors(points[i],points[i+1],Math.min(1,at/Math.max(.001,lengths[i])));
 const walking=distance.current<total;body.current.rotation.y=walking?Math.atan2(points[i+1].x-points[i].x,points[i+1].z-points[i].z):Math.PI*.8;
 const swing=walking?Math.sin(distance.current*6)*.38:0;if(left.current)left.current.rotation.x=swing;if(right.current)right.current.rotation.x=-swing;
 });
 const skin=["#a76f50","#deb99c","#744a36","#c09170"][[...person.id].reduce((a,b)=>(a*31+b.charCodeAt(0))>>>0,0)%4];
 return <group ref={body} onClick={e=>{e.stopPropagation();open()}}>
 <mesh position-y={1.45} castShadow><sphereGeometry args={[.154,16,16]}/><meshStandardMaterial color={skin}/></mesh>
 <mesh position={[0,1.54,-.018]} scale={[1,.6,1]}><sphereGeometry args={[.157,16,12]}/><meshStandardMaterial color="#302a27"/></mesh>
 <mesh position-y={1.07} scale={[1,1,.72]} castShadow><capsuleGeometry args={[.21,.24,6,16]}/><meshStandardMaterial color="#536f73"/></mesh>
 {[-1,1].map(k=><group key={k}><group ref={k<0?left:right} position={[k*.11,.79,0]}><mesh position-y={-.36} castShadow><capsuleGeometry args={[.087,.54,4,12]}/><meshStandardMaterial color="#384956"/></mesh><Box p={[0,-.72,.046]} s={[.16,.095,.25]} c="#352e2a"/></group>
 <mesh position={[k*.215,1.01,.04]} rotation-x={-.26}><capsuleGeometry args={[.062,.24,4,12]}/><meshStandardMaterial color="#536f73"/></mesh></group>)}
 <Box p={[.22,.86,.13]} s={[.044,.27,.19]} c="#ba9e6b"/><Print lines={[person.name,work.title]} w={.85} h={.21} y={1.84} z={.03}/>
 </group>
}
