import {countLabel} from "./countLabel";
import {Realism,viewDpr} from "./Realism";
import { CompanyNavigationContext } from "./CompanySwitcher";
import {Component,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Canvas} from "@react-three/fiber";
import {NeutralToneMapping} from "three";
import {Box,Print} from "./OfficePrimitives";
import {Room,type Seat} from "./OfficeRoom";
import {Ambience} from "./AtriumDetails";
import {CampusMap} from "./CampusMap";
import {CampusGardens} from "./CampusGardens";
import {sunPosition} from "./Valley";
import {CampusLandscape} from "./CampusLandscape";
import {ReviewWalk} from "./ReviewWalk";
import {OfficeWalk,type ViewMode} from "./OfficeWalk";
import {CoveredGallery} from "./CoveredGallery";
import {Headquarters} from "./Headquarters";
import {LobbyDirectory} from "./LobbyDirectory";
import {floorElevation,floorName,planHeadquarters,type locate} from "../scene/officeLayout";
import {GalleryStructure,UpperGallery} from "./UpperGallery";
import {StationRoster} from "./StationRoster";
import {departmentWork} from "./departmentWork";
import {departmentHead} from "./assignWork";
import {awaitingSetup} from "./companyDraft";
import {hasWebGL} from "../scene/palette";
import {activity} from "../officeActivity";
import type {Work} from "./WorkDesk";
class Recovery extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<p role="status">The 3D view is unavailable. Use the directory below.</p>:this.props.children}
}
function Station({review,z,lines,onOpen}:{review?:boolean;z:number;lines:string[];onOpen:()=>void}){
 return <group position-z={z} rotation-y={review?0:Math.PI} onClick={e=>{e.stopPropagation();onOpen()}}>
 <Box p={[0,.53,0]} s={[3.7,1.06,.58]} c="#635343"/><Box p={[0,1.09,0]} s={[3.9,.08,.77]} c="#d0c0a1"/>
 <Box p={[0,1.77,-.26]} s={[3.35,1.19,.09]} c="#424b4e"/><Print lines={lines} w={3.22} h={1.08} y={1.77} z={-.20}/></group>
}
type Props={projectCount?:number;employees:Seat[];departments:{id:string;name:string}[];dept:string;board:Work[];onDept:(id:string)=>void;onSelect:(id:string)=>void;desk:ReactNode;renderDepartmentDesk?:(departmentId:string)=>ReactNode;heads?:[string,string][];archived?:boolean;giveWork?:(to:string)=>ReactNode;quickHire?:(departmentId?:string)=>ReactNode;setupRoom?:(departmentId?:string)=>ReactNode;connectAI?:ReactNode;approvals?:ReactNode;covered?:boolean};
export default function WorkforceHall({projectCount,employees,departments,dept,board,onDept,onSelect,desk,renderDepartmentDesk,archived,giveWork,quickHire,setupRoom,connectAI,approvals,covered,heads=[]}:Props){
 const [assign,setAssign]=useState(""),[hiring,setHiring]=useState<string|null>(null);
 const [inbox,setInbox]=useState(false);
 const assignTo=(to:string)=>{setInbox(false);if(document.pointerLockElement)document.exitPointerLock();setReception("");setHiring(null);setSetup(null);setAssign(to)};
 const hireInto=(id:string)=>{setInbox(false);if(document.pointerLockElement)document.exitPointerLock();setReception("");setAssign("");setSetup(null);setHiring(id)};
 const [setup,setSetup]=useState<string|null>(null);
 const configure=(id:string)=>{setInbox(false);if(document.pointerLockElement)document.exitPointerLock();setReception("");setAssign("");setHiring(null);setSetup(id)};
 const [lost,lose]=useState(false),[spot,setSpot]=useState(""),[reset,setReset]=useState(0),[person,inspect]=useState(""),[panel,show]=useState(false);
 const navigation=useContext(CompanyNavigationContext);
 const company=navigation?.current;
 const [reception,setReception]=useState<""|"ai"|"teams"|"people">(()=>company&&awaitingSetup.has(company.id)?"ai":"");
 useEffect(()=>{if(company)awaitingSetup.delete(company.id)},[company?.id]);
 const openReception=connectAI&&!archived?()=>{if(document.pointerLockElement)document.exitPointerLock();setAssign("");setHiring(null);setSetup(null);setInbox(false);setReception("ai")}:undefined;
 function openInbox(){if(document.pointerLockElement)document.exitPointerLock();setAssign("");setHiring(null);setSetup(null);setReception("");show(false);setInbox(true)}
 const [building,setBuilding]=useState<"loading"|"ready"|"failed">("loading");
 const [position,setPosition]=useState<ReturnType<typeof locate>>({zone:"property"});
 const [directory,openDirectory]=useState(false);
 const [liftLevel,setLiftLevel]=useState(0);
 const viewport=useRef<HTMLDivElement>(null);
 // A panel floats over the 3D view: bring it on screen, focus it, and give focus back on close.
 const openPanel=reception?"reception":inbox?"inbox":assign?"assign":hiring!==null?"hiring":setup!==null?"setup":"";
 useEffect(()=>{
   const before=document.activeElement as HTMLElement|null;
   // A sheet open over the world keeps the keyboard.
   if(!openPanel||before?.closest(".world-sheet"))return;
   const stage=viewport.current?.closest(".hq-stage")??document.querySelector(".hq-stage");
   stage?.scrollIntoView({block:"nearest"});
   stage?.querySelector<HTMLElement>(".drawer button, .reception button")?.focus({preventScroll:true});
   return ()=>{if(before?.isConnected)before.focus({preventScroll:true})};
 },[openPanel]);
 const workDesk=useRef<HTMLElement>(null);
 function boardFor(id:string){
   if(document.pointerLockElement)document.exitPointerLock();
   if(position.roomId!==id||dept!==id)travel(id);
   show(true);
   requestAnimationFrame(()=>workDesk.current?.focus());
 }
 function reached(place:ReturnType<typeof locate>){
   setPosition(place);
   openDirectory((place.zone==="lobby"&&spot!=="director")||(place.zone==="gallery"&&spot==="lift"&&!dept));
 }
 function openLobby(){
   if(document.pointerLockElement)document.exitPointerLock();
   if(position.zone==="lobby")openDirectory(true);
   else visit("lobby");
 }
 const mapMarker=useRef<HTMLSpanElement>(null);
 const [mode,setMode]=useState<ViewMode>("walk");
 const [viewReset,resetView]=useState(0);
 const [mouseLocked,setMouseLocked]=useState(false);
 const [mouseFeedback,setMouseFeedback]=useState("");
 useEffect(()=>{
   const update=()=>setMouseLocked(!!viewport.current?.contains(document.pointerLockElement));
   document.addEventListener("pointerlockchange",update);
   return ()=>document.removeEventListener("pointerlockchange",update);
 },[]);
 async function captureMouse(){
   const canvas=viewport.current?.querySelector("canvas");
   if(!canvas)return;
   if(document.pointerLockElement===canvas){document.exitPointerLock();return;}
   canvas.focus({preventScroll:true});
   try{await canvas.requestPointerLock();setMouseFeedback("");}
   catch{setMouseFeedback("Mouse capture is unavailable. Drag on the view to look around.");}
 }
 function resetCamera(){
   if(mode==="walk")travel("");
   else resetView(version=>version+1);
 }
 const [sound,setSound]=useState<AudioContext|null>(null);useEffect(()=>()=>{if(sound&&sound.state!=="closed")void sound.close()},[sound]);
 const roster=useMemo(()=>employees.filter(e=>e.status!=="retired"),[employees]);
 const signature=JSON.stringify(departments.map(d=>[d.id,d.name,roster.filter(e=>e.departmentId===d.id).length]));
 const {floors,levels}=useMemo(()=>{const data=JSON.parse(signature) as [string,string,number][];return planHeadquarters(data.map(([id,name])=>({id,name})),new Map(data.map(([id,,n])=>[id,n])))},[signature]);
 const level=dept?(levels.get(dept)??0):(floors[liftLevel]?liftLevel:0);
 const floor=floors[level];
 const elevation=floorElevation(level);
 useEffect(()=>{if(dept&&!levels.has(dept))onDept("")},[dept,levels,onDept]);
 const seats=roster.filter(e=>e.departmentId===dept),chosen=seats.find(e=>e.id===person);
 const pending=board.filter(w=>w.state==="review"),latest=board.flatMap(w=>w.deliveries.map(d=>({...d,title:w.title,workId:w.id}))).sort((a,b)=>b.created.localeCompare(a.created));
 function travel(id:string){setLiftLevel(0);openDirectory(false);setMode("walk");inspect("");show(false);setSpot(id?"":"arrival");onDept(id);setReset(v=>v+1)}
 function visit(place:string){setLiftLevel(0);openDirectory(place==="lobby");setMode("walk");inspect("");onDept("");setSpot(place);show(place==="director"||place==="review");setReset(v=>v+1)}
 function takeLift(index:number){
   if(document.pointerLockElement)document.exitPointerLock();
   if(!index){visit("lobby");return;}
   setLiftLevel(index);setMode("walk");inspect("");show(false);onDept("");setSpot("lift");
   openDirectory(true);setPosition({zone:"gallery"});setReset(v=>v+1);
 }
 const reviewers=roster.flatMap(person=>{const work=pending.find(w=>w.owner===person.id),room=floor.rooms.find(r=>r.id===person.departmentId);return work&&room&&activity(person.id,person.status,board).label==="Awaiting review"?[{person,room,work}]:[]});
 const destination=dept||spot;
 const department=departments.find(d=>d.id===dept);
 const inside=floor.rooms.find(d=>d.id===position.roomId);
 const location=inside?.name??(position.entrance?"Headquarters entrance":position.zone==="lobby"&&spot!=="director"?"Headquarters lobby":position.zone==="gallery"&&spot!=="review"?"Department gallery":department?.name??({lobby:"Headquarters lobby",director:"Director’s desk",review:"Review observatory",lake:"Valley terrace"}[spot]??"Arrival overlook"));
 const currentJobs=dept?departmentWork(dept,seats,board).open:board.filter(job=>job.state!=="accepted"&&job.state!=="cancelled");

 return <section className="pal-hall" aria-label="Workforce hall" onKeyDown={e=>{if(e.key==="Escape"){inspect("");show(false)}}}>
 <nav className="hq-path" aria-label="World location">
   {navigation&&<button type="button" onClick={()=>navigation.showDirectory()}>World</button>}
   {company&&<button type="button" title={company.name} onClick={()=>travel("")}>{company.name}</button>}
   <button type="button" aria-expanded={directory} onClick={()=>visit("lobby")}>Headquarters lobby</button>
   {(level>0||inside||department||position.zone==="gallery")&&<button type="button" onClick={()=>takeLift(level)}>{floorName(level)}</button>}
   {(inside||department)&&<span>{(inside??department)?.name}</span>}
   {chosen&&<span>{chosen.name}</span>}
 </nav>
 {mouseFeedback&&<p role="status">{mouseFeedback}</p>}
 <div className="pw-actions campus-toolbar">{openReception&&<button className="primary-btn" onClick={openReception}>Reception</button>}<button onClick={openInbox}>Approvals · {pending.length}</button><CampusMap level={level} rooms={floor.rooms} end={floor.end} dept={dept} spot={spot} marker={mapMarker} travel={travel} visit={visit}/>{giveWork&&!archived&&<button className="primary-btn" onClick={()=>assignTo(dept?"dept:"+dept:"director")}>Give work</button>}{quickHire&&!archived&&<button onClick={()=>hireInto(dept)}>Hire</button>}{setupRoom&&!archived&&<button onClick={()=>configure(dept)}>{dept?"Set up this room":"Add department"}</button>}</div>
 <div className="hq-stage" onKeyDown={e=>{if(e.key==="Escape"&&(assign||inbox||hiring!==null||setup!==null)){e.stopPropagation();setAssign("");setHiring(null);setSetup(null);setInbox(false)}}}>
 {/* A sheet over the world replaces the world's own panels. */}
 {!covered&&<>{chosen&&<aside className="pw-inspector drawer"><h4>{chosen.name}</h4><p>{chosen.role} · {activity(chosen.id,chosen.status,board).label}</p><p>{activity(chosen.id,chosen.status,board).task}</p>{giveWork&&!archived&&<button className="primary-btn" onClick={()=>assignTo("emp:"+chosen.id)}>Give work to {chosen.name}</button>} <button onClick={()=>{inspect("");onSelect(chosen.id)}}>Open employee profile</button> <button onClick={()=>inspect("")}>Close employee card</button></aside>}
 {assign&&giveWork&&<aside className="pw-inspector drawer"><button onClick={()=>setAssign("")}>Close</button>{giveWork(assign)}</aside>}
 {setup!==null&&setupRoom&&<aside className="pw-inspector drawer"><button onClick={()=>setSetup(null)}>Close</button>{setupRoom(setup||undefined)}</aside>}
 {hiring!==null&&quickHire&&<aside className="pw-inspector drawer"><button onClick={()=>setHiring(null)}>Close</button>{quickHire(hiring||undefined)}</aside>}
 {panel&&!dept&&<aside className="pw-inspector drawer"><button onClick={()=>show(false)}>Close desk</button>{spot==="director"&&giveWork&&!archived&&giveWork("director")}{spot==="review"&&<><h4>Delivery history</h4>{latest.length?latest.map(d=><details key={d.workId+d.version}><summary>{d.title} · v{d.version}</summary><pre style={{whiteSpace:"pre-wrap"}}>{d.content}</pre></details>):<p>No deliveries yet.</p>}</>}{desk}</aside>}
 {inbox&&<aside className="pw-inspector drawer" aria-label="Approvals"><button onClick={()=>setInbox(false)}>Close</button><h4>Waiting for your approval</h4>{approvals}</aside>}
 {reception&&openReception&&<aside className="reception" aria-label="Reception" onKeyDown={e=>{if(e.key==="Escape")setReception("")}}>
   <header><h4>Reception · {company?.name}</h4><button type="button" onClick={()=>setReception("")}>Close</button></header>
   <nav aria-label="Setup steps">{([["ai","1 · Your AI"],["teams","2 · Departments"],["people","3 · People"]] as const).map(([step,label])=><button key={step} type="button" aria-pressed={reception===step} onClick={()=>setReception(step)}>{label}</button>)}</nav>
   {reception==="ai"?connectAI:reception==="teams"?setupRoom?.():quickHire?.()}
 </aside>}
 {directory&&<LobbyDirectory floors={floors} level={level} roster={roster} board={board} projectCount={projectCount} travel={travel}
   close={()=>{openDirectory(false);viewport.current?.querySelector("canvas")?.focus({preventScroll:true});}}/>}</>}
 {!lost&&hasWebGL()&&building!=="failed"?<Recovery><div ref={viewport} className="pal-viewport">
 <Canvas frameloop={covered?"never":"always"} shadows="percentage" dpr={viewDpr()} camera={{position:[0,6.42,32],fov:65,near:.08,far:700}} gl={{antialias:true,alpha:false,toneMapping:NeutralToneMapping}} onCreated={({gl})=>{gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;gl.domElement.addEventListener("webglcontextlost",()=>lose(true),{once:true})}}>
 <color attach="background" args={["#b8d5d8"]}/><fog attach="fog" args={["#c2cfd6",70,260]}/><hemisphereLight args={["#d5e7fc","#a09c94",.8]}/>
 <directionalLight position={sunPosition} color="#ffe0b2" intensity={2.35} castShadow shadow-mapSize={[3072,3072]} shadow-camera-left={-36} shadow-camera-right={36} shadow-camera-top={40} shadow-camera-bottom={-40} shadow-normalBias={.025}/>
 <Realism/>
 <CampusGardens end={floors[0].end} onLake={()=>visit("lake")}/><CampusLandscape rooms={floors[0].rooms} end={floors[0].end}/>{sound&&<Ambience key={floor.end} sound={sound} end={floor.end}/>}
 <Headquarters name={company?.name??"Headquarters"} accent={company?.accent??"#cfac73"} floors={floors} onDirector={()=>visit("director")} onDirectory={openLobby} onLoad={setBuilding} onPlanner={setupRoom&&!archived?()=>configure(""):undefined} onReception={openReception}/>
 {floors.length>1&&<GalleryStructure floors={floors} level={level}/>}
 <group position-y={elevation}>
 <pointLight position={[0,2.98,1]} color="#ffdbac" intensity={16} distance={13}/>
 <CoveredGallery upper={level>0} rooms={floor.rooms} end={floor.end} onEnter={travel}/>
 {level>0?<UpperGallery rooms={floor.rooms} end={floor.end} level={level} onLift={()=>visit("lobby")}/>:<Station review z={floor.end+.42} lines={["Delivery & review",pending.length+" waiting for review",latest[0]?.title??"No deliveries yet"]} onOpen={()=>visit("review")}/>}
 {floor.rooms.map(room=><Room key={room.id} room={room} people={roster.filter(p=>p.departmentId===room.id)} board={board} onEnter={()=>travel(room.id)} onOpenBoard={()=>boardFor(room.id)} onPerson={id=>{if(dept!==room.id)travel(room.id);setReception("");inspect(id)}} onHire={quickHire&&!archived?()=>hireInto(room.id):undefined} headId={departmentHead(roster,room.id,heads)?.id}/>)}
 {reviewers.map((r,index)=><ReviewWalk key={r.person.id+r.work.id} {...r} end={floor.end+(level?6.45:0)} index={index} open={()=>visit("review")}/>)}
 </group>
 <OfficeWalk level={level} rooms={floor.rooms} end={floor.end} destination={destination} reset={reset} mode={mode} viewReset={viewReset} mapMarker={mapMarker} onLocation={reached}/>
 </Canvas>{building==="loading"&&<small className="hq-loading" role="status">Loading headquarters…</small>}<div className="campus-location" data-room={inside || department ? "true" : undefined} aria-label="Selected destination"><strong>{location}</strong><span>{department?countLabel(seats.length,"employee"):countLabel(departments.length,"department")+" · "+countLabel(roster.length,"employee")+(projectCount==null?"":" · "+countLabel(projectCount,"project"))} · {countLabel(currentJobs.length,"open assignment")}</span></div></div></Recovery>:<p role="status">3D is unavailable. The office directory is available below.</p>}
 </div>
 <div className="pw-actions" aria-label="Camera controls">
   {floors.length>1&&<label className="hq-lift">Lift <select aria-label="Headquarters floor" value={level} onChange={event=>takeLift(Number(event.target.value))}>
     {floors.map((_,index)=><option key={index} value={index}>{floorName(index)}</option>)}
   </select></label>}
   <label>Camera <select aria-label="Camera" value={mode} onChange={event=>setMode(event.target.value as ViewMode)}>
     <option value="walk">Walk</option><option value="inspect">Inspect location</option><option value="overview">Campus overview</option>
   </select></label>
   <button type="button" onClick={resetCamera}>Reset camera</button>
   <button aria-pressed={!!sound} onClick={()=>{if(sound)setSound(null);else {const ctx=new AudioContext();void ctx.resume();setSound(ctx)}}}>{sound?"Mute office":"Office sound"}</button>
   {mode==="walk"&&!lost&&hasWebGL()&&<button type="button" aria-pressed={mouseLocked} onClick={()=>void captureMouse()}>{mouseLocked?"Release mouse":"Capture mouse"}</button>}
 </div>
 <small className="hud-hint">{mode==="walk"?"WASD or scroll to walk, Shift to move faster, drag to look, and Page Up or Page Down to tilt. Escape releases the mouse.":"Drag to rotate, scroll to zoom, and right-drag to pan. Choose Walk to return to your previous position."}</small>
 <div className="hud-rail"><div className="pw-actions" role="group" aria-label="Places"><button onClick={()=>travel("")}>Arrival overlook</button><button onClick={()=>visit("director")}>Talk to the director</button><button onClick={()=>visit("review")}>Review room · {pending.length} waiting</button><button onClick={()=>visit("lake")}>Valley terrace</button></div>
 {dept?<div className="hud-room">{renderDepartmentDesk&&<><button aria-expanded={panel} onClick={()=>show(!panel)}>{panel?"Close department desk":"Open department desk"}</button>{panel&&!covered&&<section ref={workDesk} tabIndex={-1} className="department-desk" aria-label="Department desk">{renderDepartmentDesk(dept)}</section>}</>}<button onClick={()=>travel("")}>Back to overlook</button>{!seats.length&&<p>This room is empty.{quickHire&&!archived&&<> <button onClick={()=>hireInto(dept)}>Hire someone here</button></>}</p>}<StationRoster key={dept} seats={seats} board={board} onSelect={onSelect}/></div>:<div className="pw-actions" role="group" aria-label="Department rooms">{departments.map(d=><button key={d.id} onClick={()=>travel(d.id)}>Enter {d.name} · {countLabel(roster.filter(e=>e.departmentId===d.id).length,"employee")}</button>)}</div>}</div>
 </section>
}
