import {useMemo,useRef} from "react";
import {Group} from "three";
import {useFrame} from "@react-three/fiber";
import type {Work} from "./WorkDesk";
import {Box,Print} from "./OfficePrimitives";
import {RoomFinish,DeskTools} from "./OfficeFinish";
import {StudioEquipment} from "./StudioEquipment";
import {activity} from "../officeActivity";
import type {DepartmentPlan} from "../scene/officeLayout";
type Vec=[number,number,number];
export type Seat={id:string;name:string;role:string;status:string;departmentId:string};
function Oval({p,s,c}:{p:Vec;s:Vec;c:string}){return <mesh position={p} scale={s} castShadow><sphereGeometry args={[1,16,12]}/><meshStandardMaterial color={c} roughness={.76}/></mesh>}
function Figure({person,working}:{person:Seat;working:boolean}){
 const seed=[...person.id].reduce((a,b)=>(a*31+b.charCodeAt(0))>>>0,0);
 const skin=["#a76f50","#deb99c","#744a36","#c09170"][seed%4],shirt=["#38665f","#9b6245","#455f81","#796281","#897943"][(seed>>>3)%5],hair=["#292321","#5a4031","#392e28"][(seed>>>6)%3];
 const head=useRef<Group>(null),arms=useRef<Group>(null);
 const reduced=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
 useFrame(({clock})=>{if(reduced.matches)return;const t=clock.elapsedTime+seed%23;if(head.current){head.current.rotation.y=Math.sin(t*.66)*.085;head.current.rotation.x=.08+Math.sin(t*.8)*.028}if(arms.current)arms.current.rotation.x=working?Math.sin(t*8)*.06:0});
 return <group rotation-y={Math.PI}>
 <Box p={[0,.46,-.14]} s={[.48,.08,.49]} c="#343c40"/><Box p={[0,.68,-.35]} s={[.46,.47,.08]} c="#4e575b"/><Box p={[0,.22,-.16]} s={[.09,.43,.09]} c="#303739"/>
 <group position={[0,.16,-.14]}>{[0,1,2,3,4].map(i=><group key={i} rotation-y={i*Math.PI*.4}><Box p={[0,-.06,.12]} s={[.039,.045,.27]} c="#555e61" metal={.6}/><Oval p={[0,-.098,.23]} s={[.044,.044,.029]} c="#343a3c"/></group>)}</group><Oval p={[0,.78,-.14]} s={[.235,.32,.148]} c={shirt}/>
 <Box p={[.096,.87,-.003]} s={[.065,.042,.013]} c="#d1b184"/><group ref={head} position={[0,1.15,-.13]}><Oval p={[0,0,0]} s={[.14,.185,.132]} c={skin}/><Oval p={[0,.095,-.025]} s={[.145,.116,.132]} c={hair}/><Oval p={[0,-.014,.135]} s={[.028,.036,.032]} c={skin}/>{[-1,1].map(k=><Oval key={k} p={[k*.052,.022,.124]} s={[.013,.009,.009]} c={hair}/>)}</group>
 {[-1,1].map(k=><group key={k}><Oval p={[k*.12,.44,.055]} s={[.10,.105,.235]} c="#364557"/><Oval p={[k*.12,.255,.23]} s={[.078,.193,.086]} c="#364557"/><Oval p={[k*.12,.076,.28]} s={[.089,.064,.14]} c="#393635"/></group>)}
 <group ref={arms} position-y={.84}>{[-1,1].map(k=><group key={k}><Oval p={[k*.215,-.03,-.065]} s={[.078,.15,.095]} c={shirt}/><Oval p={[k*.225,-.13,.096]} s={[.058,.06,.15]} c={skin}/><Oval p={[k*.218,-.115,.237]} s={[.056,.037,.083]} c={skin}/></group>)}</group></group>
}
export function Room({room,people,board,onEnter,onPerson}:{room:DepartmentPlan;people:Seat[];board:Work[];onEnter:()=>void;onPerson:(id:string)=>void}){
 const {width,name}=room;
 const theme=/backend/i.test(name)?["#344f65","SYSTEMS"]:/testing|qa/i.test(name)?["#53475b","QUALITY"]:/ux|research/i.test(name)?["#80654a","RESEARCH"]:/ui|design/i.test(name)?["#34655d","DESIGN"]:["#505e68","TEAM"];
 const ids=new Set(people.map(p=>p.id)),jobs=board.filter(w=>ids.has(w.owner)||(w.contributor&&ids.has(w.contributor)));
 const n=Math.max(2,people.length),sideCount=Math.ceil(n/2);
 return <group position={[room.x,0,room.z]} rotation-y={-room.side*Math.PI/2}>
 <pointLight position={[0,2.92,-.28]} intensity={6.8} distance={6.4} color={theme[1]==="QUALITY"?"#d7e6ff":theme[1]==="RESEARCH"?"#ffe0b8":"#f6e9d6"}/><Box p={[0,-.065,0]} s={[width,.13,6.25]} c="#908779"/><Box p={[0,1.65,-3.12]} s={[width,3.3,.12]} c={theme[0]}/>
 {[-1,1].map(k=><group key={k}><Box p={[k*(width/4+.6),.45,3.02]} s={[width/2-1.2,.9,.11]} c={theme[0]}/><Box p={[k*(width/4+.6),2.91,3.02]} s={[width/2-1.2,.1,.11]} c="#806e55"/><Box p={[k*1.19,1.5,3.02]} s={[.08,3,.13]} c="#7b6a52"/></group>)}
 <group onClick={e=>{e.stopPropagation();onEnter()}}><Print lines={[name]} w={3.2} h={.44} y={2.86} z={3.11}/></group>
 <RoomFinish width={width} accent={theme[0]}/><StudioEquipment kind={theme[1]} width={width} jobs={jobs} names={new Map(people.map(p=>[p.id,p.name]))}/><Print lines={[theme[1]+"   /   "+name,...(jobs.length?jobs.slice(0,4).map(w=>w.title+"   ·   "+w.state):["No assignments yet"])]} w={3.7} h={1.02} y={1.98} z={-3.04}/>
 {Array.from({length:n},(_,i)=>{const k=i%2===0?-1:1,p=people[i],a=p?activity(p.id,p.status,board):null;
 const job=p?jobs.find(w=>(w.owner===p.id||w.contributor===p.id)&&w.title===a?.task):undefined;const x=k*(.92+(Math.floor(i/2)+.5)*((width/2-1.06)/sideCount));
 return <group key={p?.id??"empty"+i} position={[x,0,-.86]} rotation-y={k*1.82} onClick={e=>{e.stopPropagation();if(p)onPerson(p.id);else onEnter()}}>
 <Box p={[0,.68,-.30]} s={[1.27,.075,.68]} c="#ae8668"/>{[-.5,.5].map(v=><Box key={v} p={[v,.33,-.30]} s={[.065,.66,.49]} c="#394044" metal={.65}/>)}
 <Box p={[0,.82,-.49]} s={[.075,.26,.07]} c="#393f43"/><Box p={[0,1.05,-.50]} s={[.75,.43,.06]} c="#202a30"/>
 <Print lines={p?[p.name,p.role,a!.label,a!.task||"",job?.deliveries[0]?.content.split("\n").find(t=>t.trim())?.slice(0,64)??""]:["Station available"]} w={.70} h={.37} y={1.05} z={-.46}/>
 <DeskTools accent={theme[0]}/><Box p={[0,.728,-.22]} s={[.45,.021,.14]} c="#454b4c"/><Box p={[.32,.73,-.19]} s={[.07,.03,.10]} c="#343a3d"/>
 {p&&!(a?.label==="Awaiting review"&&jobs.some(w=>w.owner===p.id&&w.state==="review"))&&<group position-z={.19}><Figure person={p} working={!!a?.working}/></group>}</group>})}
 <Box p={[0,3.32,0]} s={[width,.13,6.25]} c="#bcb5a6"/><Box p={[0,3.22,-.5]} s={[width*.65,.04,.13]} c="#fff2cf" glow/>
 </group>
}
