import {Component,Suspense,useEffect,useMemo,useState,type ReactNode} from "react";
import {Canvas} from "@react-three/fiber";
import {Box,Print} from "./OfficePrimitives";
import {Room,type Seat} from "./OfficeRoom";
import {AtriumDetails,Ambience} from "./AtriumDetails";
import {CityWindow} from "./OfficeFinish";
import {ReviewWalk} from "./ReviewWalk";
import {OfficeWalk} from "./OfficeWalk";
import {planFloor} from "../scene/officeLayout";
import {hasWebGL} from "../scene/palette";
import {activity} from "../officeActivity";
import type {Work} from "./WorkDesk";
class Recovery extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<p role="status">The 3D view is unavailable. Use the directory below.</p>:this.props.children}
}
function Architecture({end}:{end:number}){
 const length=7.6-end,mid=(7.6+end)/2;
 return <>
 <Box p={[0,-.11,mid]} s={[19.1,.2,length]} c="#9b9687"/>
 <Box p={[0,-.005,mid]} s={[2.75,.012,length]} c="#486466"/>
 {[-1,1].map(k=><Box key={k} p={[k*1.40,.004,mid]} s={[.035,.013,length]} c="#d9ba82" metal={.55}/>)}
 <Box p={[0,3.72,mid]} s={[19.1,.18,length]} c="#b4b3a8"/>
 {Array.from({length:Math.ceil(length/3)},(_,i)=><group key={i} position-z={6.7-i*3}>
 <Box p={[0,3.53,0]} s={[6.8,.22,.18]} c="#5d5349"/><Box p={[0,3.39,0]} s={[2.4,.035,.08]} c="#fff2d2" glow/>
 {[-1,1].map(k=><Box key={k} p={[k*3.11,1.76,0]} s={[.12,3.52,.15]} c="#716855"/>)}
 </group>)}
 {[end,7.6].map(z=><group key={z} position-z={z}><Box p={[0,.41,0]} s={[19,.82,.16]} c="#48565a"/><Box p={[0,2.2,-.13]} s={[19,2.8,.07]} c="#9fbaca" glow/>
 {Array.from({length:13},(_,i)=><Box key={i} p={[(i-6)*1.6,2.15,0]} s={[.07,2.85,.11]} c="#455459"/>)}</group>)}
 </>
}
function Station({review,z,lines,onOpen}:{review?:boolean;z:number;lines:string[];onOpen:()=>void}){
 return <group position-z={z} rotation-y={review?0:Math.PI} onClick={e=>{e.stopPropagation();onOpen()}}>
 <Box p={[0,.53,0]} s={[3.7,1.06,.58]} c="#635343"/><Box p={[0,1.09,0]} s={[3.9,.08,.77]} c="#d0c0a1"/>
 <Box p={[0,1.77,-.26]} s={[3.35,1.19,.09]} c="#424b4e"/><Print lines={lines} w={3.22} h={1.08} y={1.77} z={-.20}/></group>
}
type Props={employees:Seat[];departments:{id:string;name:string}[];dept:string;board:Work[];onDept:(id:string)=>void;onSelect:(id:string)=>void;desk:ReactNode};
export default function WorkforceHall({employees,departments,dept,board,onDept,onSelect,desk}:Props){
 const [lost,lose]=useState(false),[wide,expand]=useState(false),[spot,setSpot]=useState(""),[reset,setReset]=useState(0),[person,inspect]=useState(""),[panel,show]=useState(false);
 const [sound,setSound]=useState<AudioContext|null>(null);useEffect(()=>()=>{if(sound&&sound.state!=="closed")void sound.close()},[sound]);
 const roster=useMemo(()=>employees.filter(e=>e.status!=="retired"),[employees]);
 const signature=JSON.stringify(departments.map(d=>[d.id,d.name,roster.filter(e=>e.departmentId===d.id).length]));
 const floor=useMemo(()=>{const data=JSON.parse(signature) as [string,string,number][];return planFloor(data.map(([id,name])=>({id,name})),new Map(data.map(([id,,n])=>[id,n])))},[signature]);
 const chosen=roster.find(e=>e.id===person),seats=roster.filter(e=>e.departmentId===dept);
 const pending=board.filter(w=>w.state==="review"),latest=board.flatMap(w=>w.deliveries.map(d=>({...d,title:w.title,workId:w.id}))).sort((a,b)=>b.created.localeCompare(a.created));
 function travel(id:string){inspect("");show(false);setSpot("");onDept(id);setReset(v=>v+1)}
 function visit(place:string){inspect("");onDept("");setSpot(place);show(true);setReset(v=>v+1)}
 const reviewers=roster.flatMap(person=>{const work=pending.find(w=>w.owner===person.id),room=floor.rooms.find(r=>r.id===person.departmentId);return work&&room&&activity(person.id,person.status,board).label==="Awaiting review"?[{person,room,work}]:[]});
 const destination=dept||spot;
 return <section className={"pal-hall"+(wide?" office-expanded":"")} aria-label="Workforce hall" onKeyDown={e=>{if(e.key==="Escape"){expand(false);inspect("");show(false)}}}>
 <div className="pw-actions"><button onClick={()=>travel("")}>Reception</button><button onClick={()=>visit("director")}>Director’s desk</button><button onClick={()=>visit("review")}>Review room · {pending.length} waiting</button><button aria-pressed={!!sound} onClick={()=>{if(sound)setSound(null);else {const ctx=new AudioContext();void ctx.resume();setSound(ctx)}}}>{sound?"Mute office":"Office sound"}</button><button aria-pressed={wide} onClick={()=>expand(v=>!v)}>{wide?"Exit expanded view":"Expand office"}</button></div>
 {!lost&&hasWebGL()?<Recovery><div className="pal-viewport">
 <Canvas shadows="basic" dpr={1} camera={{position:[0,1.62,5.4],fov:72,near:.08,far:250}} gl={{antialias:true,alpha:false}} onCreated={({gl})=>{gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;gl.domElement.addEventListener("webglcontextlost",()=>lose(true),{once:true})}}>
 <color attach="background" args={["#bcced5"]}/><fog attach="fog" args={["#bac7c8",30,95]}/><hemisphereLight args={["#fff2dd","#b4aaa0",1.65]}/>
 <directionalLight position={[-6,9,5]} intensity={2} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={17} shadow-camera-bottom={-17} shadow-normalBias={.025}/>
 <pointLight position={[0,2.98,1]} color="#ffdbac" intensity={16} distance={13}/>
 <Architecture end={floor.end}/><CityWindow end={floor.end}/><Suspense fallback={null}><AtriumDetails rooms={floor.rooms} end={floor.end} enter={travel}/></Suspense>{sound&&<Ambience key={floor.end} sound={sound} end={floor.end}/>}
 <Station z={6.98} lines={["Director’s desk","Company reception","Assign work to a department"]} onOpen={()=>visit("director")}/>
 <Station review z={floor.end+.42} lines={["Delivery & review",pending.length+" waiting for review",latest[0]?.title??"No deliveries yet"]} onOpen={()=>visit("review")}/>
 {floor.rooms.map(room=><Room key={room.id} room={room} people={roster.filter(p=>p.departmentId===room.id)} board={board} onEnter={()=>travel(room.id)} onPerson={id=>inspect(id)}/>)}
 {reviewers.map((r,index)=><ReviewWalk key={r.person.id+r.work.id} {...r} end={floor.end} index={index} open={()=>visit("review")}/>)}<OfficeWalk rooms={floor.rooms} end={floor.end} destination={destination} reset={reset}/>
 </Canvas></div></Recovery>:<p role="status">3D is unavailable. The office directory is available below.</p>}
 <small>Click the office to walk. Use W A S D or the arrow keys. Drag to look around, or choose a destination below.</small>
 {chosen&&<aside className="pw-inspector"><h4>{chosen.name}</h4><p>{chosen.role} · {activity(chosen.id,chosen.status,board).label}</p><p>{activity(chosen.id,chosen.status,board).task}</p><button onClick={()=>onSelect(chosen.id)}>Open employee profile</button> <button onClick={()=>inspect("")}>Close employee card</button></aside>}
 {panel&&!dept&&<aside className="pw-inspector"><button onClick={()=>show(false)}>Close desk</button>{spot==="review"&&<><h4>Delivery history</h4>{latest.length?latest.map(d=><details key={d.workId+d.version}><summary>{d.title} · v{d.version}</summary><pre style={{whiteSpace:"pre-wrap"}}>{d.content}</pre></details>):<p>No deliveries yet.</p>}</>}{desk}</aside>}
 {dept?<><button onClick={()=>travel("")}>Back to company hall</button>{!seats.length&&<p>This room is empty. Hire employees into this department in People.</p>}<div className="pw-actions" role="group" aria-label="Employee stations">{seats.map(e=><button key={e.id} onClick={()=>onSelect(e.id)}>{e.name} · {e.role} · {activity(e.id,e.status,board).label}</button>)}</div></>:<div className="pw-actions" role="group" aria-label="Department rooms">{departments.map(d=><button key={d.id} onClick={()=>travel(d.id)}>Enter {d.name} · {roster.filter(e=>e.departmentId===d.id).length} employees</button>)}</div>}
 </section>
}
