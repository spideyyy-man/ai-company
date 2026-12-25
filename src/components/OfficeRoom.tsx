import {useState} from "react";
import {departmentWork,isEngineeringDepartment} from "./departmentWork";
import {EngineeringBoard} from "./EngineeringBoard";
import {EmployeeUpperBody,employeeLook,Oval} from "./EmployeeCharacter";
import {Avatar,avatarFor} from "./PeopleKit";
import type {Work} from "./WorkDesk";
import {Box,Print} from "./OfficePrimitives";
import {RoomFinish} from "./OfficeFinish";
import {Finished,Plant} from "./finishes";
import {Color} from "three";
import {useStationKit} from "./StationKit";
import {StudioEquipment} from "./StudioEquipment";
import {activity} from "../officeActivity";
import type {DepartmentPlan} from "../scene/officeLayout";
export type Seat={id:string;name:string;role:string;status:string;departmentId:string};
function Figure({person,working}:{person:Seat;working:boolean}){
 const look=employeeLook(person.id);
 return <group rotation-y={Math.PI}>
 <Box p={[0,.46,-.14]} s={[.48,.08,.49]} c="#343c40"/><Box p={[0,.68,-.35]} s={[.46,.47,.08]} c="#4e575b"/><Box p={[0,.22,-.16]} s={[.09,.43,.09]} c="#303739"/>
 <group position={[0,.16,-.14]}>{[0,1,2,3,4].map(i=><group key={i} rotation-y={i*Math.PI*.4}><Box p={[0,-.06,.12]} s={[.039,.045,.27]} c="#555e61" metal={.6}/><Oval p={[0,-.098,.23]} s={[.044,.044,.029]} c="#343a3c"/></group>)}</group><group position-z={-.13}><Avatar index={avatarFor(person.id)} seed={look.seed} working={working} pose="seated" fallback={<>
 <group position-y={.565}><EmployeeUpperBody look={look} seated working={working}/></group>
 {[-1,1].map(k=><group key={k}><Oval p={[k*.12,.44,.185]} s={[.10,.105,.235]} c={look.trousers}/><Oval p={[k*.12,.255,.36]} s={[.078,.193,.086]} c={look.trousers}/><Oval p={[k*.12,.076,.41]} s={[.089,.064,.14]} c="#393635"/></group>)}</>}/></group>
 </group>
}
export function Room({room,people,board,onEnter,onPerson,onOpenBoard,onHire,headId}:{headId?:string;onHire?:()=>void;onOpenBoard?:()=>void;room:DepartmentPlan;people:Seat[];board:Work[];onEnter:()=>void;onPerson:(id:string)=>void}){
 const {width,name}=room;
 const [hovered,hover]=useState<string|null>(null);
 const [boardFocused,focusBoard]=useState(false);
 const theme=isEngineeringDepartment(name)?["#344f65","SYSTEMS"]:/testing|qa/i.test(name)?["#53475b","QUALITY"]:/ux|research/i.test(name)?["#80654a","RESEARCH"]:/ui|design/i.test(name)?["#34655d","DESIGN"]:["#505e68","TEAM"];
 const kit=useStationKit(theme[0]);
 // Painted plaster in a pale tint of the department colour.
 const wall="#"+new Color(theme[0]).lerp(new Color("#efe9dc"),.62).getHexString();
 const {related:jobs,open}=departmentWork(room.id,people,board);
 const n=Math.max(2,people.length),sideCount=Math.ceil(n/2);
 return <group position={[room.x,0,room.z]} rotation-y={-room.side*Math.PI/2}>
 <pointLight position={[0,2.2,-.28]} intensity={4.2} distance={6.4} color={theme[1]==="QUALITY"?"#d7e6ff":theme[1]==="RESEARCH"?"#ffe0b8":"#f6e9d6"}/><Box p={[0,-.065,0]} s={[width,.13,6.25]} c="#908779"/><mesh position={[0,1.65,-3.12]} receiveShadow><boxGeometry args={[width,3.3,.12]}/><Finished kind="plaster" across={width/2} up={1.65} color={wall}/></mesh>
 <Plant kind="tall" p={[width/2-.62,0,-2.5]} scale={1.5} turn={room.x}/>
 {[-1,1].map(k=><group key={k}><Box p={[k*(width/4+.6),.45,3.02]} s={[width/2-1.2,.9,.11]} c={theme[0]}/><Box p={[k*(width/4+.6),2.91,3.02]} s={[width/2-1.2,.1,.11]} c="#806e55"/><Box p={[k*1.19,1.5,3.02]} s={[.08,3,.13]} c="#7b6a52"/></group>)}
 {[-1,1].map(side=><group key={side} position-x={side*(width/4+.6)}>
   <mesh position={[0,1.91,3.035]} renderOrder={2}>
     <planeGeometry args={[width/2-1.27,1.94]}/>
     <meshPhysicalMaterial color="#8bacb3" roughness={.21} metalness={.22} transparent opacity={.16} depthWrite={false} side={2}/>
   </mesh>
   {[-.49,0,.49].map(offset=><Box key={offset} p={[offset*(width/2-1.19),1.90,3.065]} s={[.046,2.15,.091]} c="#3d4543" metal={.5}/>)}
   <Box p={[0,.96,3.07]} s={[width/2-1.20,.06,.19]} c="#635f52" metal={.25}/>
 </group>)}
 <group onClick={e=>{e.stopPropagation();onEnter()}}><Print lines={[name]} w={3.2} h={.44} y={2.86} z={3.11}/></group>
 <RoomFinish width={width} accent={theme[0]}/><StudioEquipment kind={theme[1]} width={width} jobs={open} names={new Map(people.map(p=>[p.id,p.name]))}/>
 {theme[1]==="SYSTEMS"?<EngineeringBoard name={name} count={people.length} open={open} enter={onOpenBoard}/>
  :<group onPointerOver={e=>{e.stopPropagation();focusBoard(true)}} onPointerOut={()=>focusBoard(false)}
     onClick={e=>{if(onOpenBoard){e.stopPropagation();onOpenBoard()}}}>
     <Print lines={[theme[1]+"   /   "+name,...(jobs.length?jobs.slice(0,3).map(w=>w.title+"   ·   "+w.state):["No assignments yet"]),
       ...(onOpenBoard?["Open department desk  ↗"]:[])]} w={3.7} h={1.02} y={1.98} z={-3.04} bg={boardFocused?"#325452":"#172c32"}/>
   </group>}
 {Array.from({length:n},(_,i)=>{const k=i%2===0?-1:1,p=people[i],a=p?activity(p.id,p.status,board):null;
 const job=p?jobs.find(w=>(w.owner===p.id||w.contributor===p.id)&&w.title===a?.task):undefined;const x=k*(.92+(Math.floor(i/2)+.5)*((width/2-1.06)/sideCount));
 return <group key={p?.id??"empty"+i} position={[x,0,-.86]} rotation-y={k*1.82}
   onPointerOver={e=>{if(p){e.stopPropagation();hover(p.id)}}}
   onPointerOut={()=>hover(id=>id===p?.id?null:id)} onClick={e=>{e.stopPropagation();if(p)onPerson(p.id);else (onHire??onEnter)()}}>
 {p&&p.id===hovered&&<group rotation-y={-k*1.82}>
   <Print lines={[p.name,p.role,"View employee  ↗"]} w={1.62} h={.48} y={1.77} z={.27} bg="#254342"/>
 </group>}
 <mesh {...kit} dispose={null} castShadow receiveShadow/><Plant kind="bushy" p={[-.62,.74,-.4]} turn={i}/>
 <Print lines={p?[p.name+(p.id===headId?"  ★ Head":""),p.role,a!.label,a!.task||"",job?.deliveries[0]?.content.split("\n").find(t=>t.trim())?.slice(0,64)??""]:[onHire?"Station available · click to hire":"Station available"]} w={.70} h={.37} y={1.05} z={-.46}/>
 {p&&!(a?.label==="Awaiting review"&&jobs.some(w=>w.owner===p.id&&w.state==="review"))&&<group position-z={.19}><Figure person={p} working={!!a?.working}/></group>}</group>})}
 <mesh position={[0,3.32,0]}><boxGeometry args={[width,.13,6.25]}/><Finished kind="plaster" across={width/2} up={3} color="#e6e2d8"/></mesh><Box p={[0,3.22,-.5]} s={[width*.65,.04,.13]} c="#fff2cf" glow/>
 </group>
}
