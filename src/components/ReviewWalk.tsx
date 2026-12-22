import {ContactShadow,EmployeeUpperBody,employeeLook} from "./EmployeeCharacter";
import {useEffect,useMemo,useRef} from "react";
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
 const points=useMemo(()=>[[room.side*10.45,room.z],[room.side*1.85,room.z],[room.side*1.85,stopZ],[stopX,stopZ]].map(([x,z])=>new Vector3(x,0,z)),[room.side,room.z,stopX,stopZ]);
 const lengths=useMemo(()=>points.slice(1).map((p,i)=>p.distanceTo(points[i])),[points]);
 const reduced=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
 useFrame((_,dt)=>{if(!body.current)return;const total=lengths.reduce((a,b)=>a+b,0);
 distance.current=reduced.matches?total:Math.min(total,distance.current+Math.min(dt,.1)*1.6);
 let at=distance.current,i=0;while(i<lengths.length-1&&at>lengths[i])at-=lengths[i++];
 body.current.position.lerpVectors(points[i],points[i+1],Math.min(1,at/Math.max(.001,lengths[i])));
 const walking=distance.current<total;body.current.rotation.y=walking?Math.atan2(points[i+1].x-points[i].x,points[i+1].z-points[i].z):Math.PI*.8;
 const swing=walking?Math.sin(distance.current*6)*.38:0;if(left.current)left.current.rotation.x=swing;if(right.current)right.current.rotation.x=-swing;
 });
 // A moving figure would leave its shadow behind in the static shadow map; the contact shadow follows it instead.
 useEffect(()=>{body.current?.traverse(o=>{o.castShadow=false})},[]);
 const look=employeeLook(person.id);
 return <group ref={body} onClick={e=>{e.stopPropagation();open()}}>
 <ContactShadow/>
 <group position-y={.86}><EmployeeUpperBody look={look} seated={false}/></group>
 {[-1,1].map(k=><group key={k}><group ref={k<0?left:right} position={[k*.11,.79,0]}><mesh position-y={-.36} castShadow><capsuleGeometry args={[.087,.54,4,12]}/><meshStandardMaterial color={look.trousers}/></mesh><Box p={[0,-.72,.046]} s={[.16,.095,.25]} c="#352e2a"/></group>
 </group>)}
 <Box p={[.22,.86,.13]} s={[.044,.27,.19]} c="#ba9e6b"/><Print lines={[person.name,work.title]} w={.85} h={.21} y={1.84} z={.03}/>
 </group>
}
