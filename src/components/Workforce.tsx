import {countLabel} from "./countLabel";
import {useWorkNavigation,EmployeeWork} from "./WorkNavigation";
import { Activity, lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ipc as invoke } from "../connectIpc";
import { Building2, UsersRound, Landmark, ClipboardList, History as HistoryIcon, Cable, CodeXml } from "lucide-react";
import { ExecutionHistory } from "./ExecutionHistory";
import { executionSessions } from "../executionSession";
import { errorMessage } from "../api";
import { ReviewCard, WorkDesk, type Work } from "./WorkDesk";
import "./Workforce.css";
import "./PeopleDirectory.css";
import "./Connectivity.css";
import "./World3D.css";
import {HiringGuide} from "./HiringGuide";
import {GiveWork} from "./GiveWork";
import {RoomSetup} from "./RoomSetup";
import {autoRuns} from "../autoWork";
import {QuickHire} from "./QuickHire";
import {roleCoverage} from "../hiringGuide";
import { EmployeeSkills } from "./EmployeeSkills";
import {Connections} from "./Connections";
import {QuickConnect} from "./QuickConnect";
import {CompanyAreas} from "./CompanyAreas";
import { EmployeePolicy } from "./EmployeePolicy";
import { EmployeeAccess } from "./EmployeeAccess";
import { EmployeeMemory } from "./EmployeeMemory";
import { OperatingInstructions } from "./OperatingInstructions";
const Hall = lazy(()=>import("./WorkforceHall"));
const Studio = lazy(()=>import("../studio/Studio"));
import {studio} from "../studio/open";
export interface Department {id:string;name:string;revision:number;archived:boolean}
export interface Employee {id:string;name:string;role:string;departmentId:string;mission:string;instructions:string;capacity:number;status:string;revision:number}
interface Roster {departments:Department[];employees:Employee[];heads?:[string,string][]}
interface History extends Employee {reason:string;recordedAt:string}
function EmployeeInitials({person}:{person:Employee}){
  const initials=person.name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join("").toUpperCase();
  return <span className="person-initials" aria-hidden="true">{initials}</span>
}
type Home="3D world"|"Studio";
type Section=Home|"AI connections"|"People"|"Departments"|"Work"|"Runs";
const homeKey="ai-company.home";
const lastHome=():Home=>{try{return localStorage.getItem(homeKey)==="Studio"?"Studio":"3D world"}catch{return "3D world"}};
export function values(e:FormEvent<HTMLFormElement>) {e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>}
const elapsed=(since=Date.now())=>{const s=Math.floor((Date.now()-since)/1000);return s<60?s+"s":Math.floor(s/60)+"m "+s%60+"s"};
export default function Workforce({worldId,archived,projects,projectCount,onProjectsChanged}:{onProjectsChanged?:()=>void;projectCount?:number;worldId:string;archived:boolean;accent:string;projects:{id:string;name:string;folder?:string|null}[]}) {
  const [home,setHome]=useState<Home>(lastHome),[section,sectionTo]=useState<Section>(home);
  // Each of the two main views loads when it is first opened and then stays as it was left.
  const [opened,open]=useState<Home[]>([home]);
  useEffect(()=>{
    if(section!=="3D world"&&section!=="Studio")return;
    setHome(section);open(list=>list.includes(section)?list:[...list,section]);
    try{localStorage.setItem(homeKey,section)}catch{/* the world opens next time */}
  },[section]);
  const asked=useSyncExternalStore(studio.subscribe,studio.current);
  useEffect(()=>{if(asked)navigate("Studio")},[asked]);
  const execution=useSyncExternalStore(executionSessions.subscribe,()=>executionSessions.get(worldId));
  const [roster,setRoster]=useState<Roster|null>(null),[board,setBoard]=useState<Work[]>([]);
  const [tab,choose]=useState<string|null>(null),[edit,editing]=useState(false),[transition,changeState]=useState("");
  const [serial,refresh]=useState(0),[busy,setBusy]=useState(false),[error,fail]=useState("");
  const [history,setHistory]=useState<History[]|null>(null);
  const [filter,setFilter]=useState("");
  const [hallDept,setHallDept]=useState("");
  const [fromHall,markHall]=useState(false);
  const [notice,setNotice]=useState("");
  const pending=useRef(false), hireId=useRef(crypto.randomUUID()),deptId=useRef(crypto.randomUUID());
  const employee=roster?.employees.find(e=>e.id===tab);
  const [finished,announce]=useState<{id:string;text:string}[]>([]);
  const working=useSyncExternalStore(autoRuns.subscribe,autoRuns.list).filter(r=>r.worldId===worldId&&r.state!=="ready");
  // The world shows who is really working right now, not only what was last saved.
  const live=working.filter(r=>r.state==="working").map(r=>r.workId).join();
  const liveBoard=useMemo(()=>live?board.map(w=>live.split(",").includes(w.id)?{...w,runs:[{state:"running",reason:"",created:""},...w.runs]}:w):board,[board,live]);
  const seen=useRef<Map<string,number>|null>(null);
  useEffect(()=>{
    const versions=new Map(board.map(w=>[w.id,w.deliveries.length]));
    const previous=seen.current;seen.current=versions;
    if(!previous||!roster)return;
    const fresh=board.filter(w=>w.state==="review"&&w.deliveries.length>(previous.get(w.id)??0));
    if(fresh.length)announce(list=>[...fresh.map(w=>({id:w.id,text:(roster.employees.find(e=>e.id===w.owner)?.name??"An employee")+" finished “"+w.title+"”. It's ready for your review."})),...list.filter(n=>!fresh.some(w=>w.id===n.id))].slice(0,3));
  },[board,roster]);
  useEffect(()=>{seen.current=null;announce([])},[worldId]);
  useEffect(()=>{
    let live=true;
    let pending=false;
    let previous:string|null=null;
    async function refreshCampus(){
      if(pending)return;
      pending=true;
      try{
        const snapshot=await invoke<{token:string;roster:Roster;board:Work[]}|null>("campus_snapshot",{worldId,previous});
        if(live&&snapshot){previous=snapshot.token;setRoster(snapshot.roster);setBoard(snapshot.board)}
      }catch(e){if(live)fail(errorMessage(e))}
      finally{pending=false}
    }
    void refreshCampus();
    // Keep watching in every view so finished work is announced wherever the user is.
    const timer=setInterval(()=>{if(!document.hidden)void refreshCampus()},3000);
    return ()=>{live=false;clearInterval(timer)}
  },[worldId,serial]);
  useEffect(()=>{
    let live=true;setHistory(null);
    if(employee) invoke<History[]>("palace_employee_history",{worldId,id:employee.id}).then(rows=>{if(live)setHistory(rows)}).catch(e=>{if(live)fail(errorMessage(e))});
    return ()=>{live=false}
  },[worldId,employee?.id,employee?.revision]);
  // The Studio has no room for old notices.
  useEffect(()=>{
    if(section!=="Studio"||!notice||busy)return;
    const timer=setTimeout(()=>setNotice(""),6000);
    return ()=>clearTimeout(timer);
  },[section,notice,busy]);
  function act(cmd:string,args:Record<string,unknown>,message:string,onSaved?:()=>void){
    return run(()=>invoke(cmd,{worldId,...args}),message,onSaved,cmd==="palace_local_draft"?"Generating the draft…":"");
  }
  async function run(task:()=>Promise<unknown>,message:string,onSaved?:()=>void,progress=""){
    if(pending.current || archived)return;
    pending.current=true;setBusy(true);fail("");setNotice(progress);
    try{await task();onSaved?.();setNotice(message);refresh(n=>n+1)}
    catch(e){setNotice("");fail(errorMessage(e));refresh(n=>n+1)}
    finally{pending.current=false;setBusy(false)}
  }
  const giveWork=(to?:string)=><GiveWork key={to} worldId={worldId} departments={activeDepts} {...{projects,employees,board,busy,run,to}} heads={roster?.heads} onProject={onProjectsChanged}/>;
  const roomSetup=(departmentId?:string)=><RoomSetup key={departmentId??"new"} worldId={worldId} departments={departments} heads={roster?.heads??[]} {...{employees,busy,run,departmentId}}/>;
  const quickHire=(departmentId?:string)=><QuickHire key={departmentId} worldId={worldId} departments={activeDepts} {...{employees,busy,run,departmentId}}/>;
  function select(id:string|null, viaHall=false){markHall(viaHall);choose(id);editing(false);changeState("");fail("");setNotice("")}
  const anchor=useRef<HTMLDivElement>(null);
  const navigation=useWorkNavigation(route=>{
    select(route.kind==="employee"?route.employeeId:null,route.kind==="employee"&&route.fromHall);
    sectionTo(route.kind==="work"?"Work":route.kind==="runs"?"Runs":"People");
    requestAnimationFrame(()=>{
      anchor.current?.focus({preventScroll:true});
      anchor.current?.scrollIntoView({block:"start"});
    });
  });
  const route=navigation.current;
  const runs=route?.kind==="runs"?route:undefined;
  const work=route?.kind==="work"?route:undefined;
  const runLinks=navigation.linksFor(runs??{kind:"runs"});
  const workLinks=navigation.linksFor(work??{kind:"work"});
  function navigate(next:Section){navigation.reset();select(null);sectionTo(next)}
  const [proposal,setProposal]=useState({role:"",departmentId:"",mission:"",instructions:""});
  function newHire(){setProposal({role:"",departmentId:activeDepts[0]?.id??"",mission:"",instructions:""});select(null); hireId.current=crypto.randomUUID();editing(true)}
  function save(e:FormEvent<HTMLFormElement>){
    const f=values(e); const id=employee?.id??hireId.current;
    void act("palace_save_employee",{id,revision:employee?.revision??0,profile:{...f,capacity:Number(f.capacity)}},
      employee?"Profile saved.":"Employee hired on probation.",()=>{choose(id);editing(false)})
  }
  const departments=roster?.departments??[], employees=roster?.employees??[];
  const toReview=board.filter(w=>w.state==="review"&&w.deliveries.length>0).length;
  const activeDepts=departments.filter(d=>!d.archived);
  const origin=activeDepts.find(d=>d.id===hallDept);
  function returnToHall(){
    setHallDept(origin?.id??"");
    navigate("3D world");
  }
  const openCount=(id:string)=>board.filter(w=>(w.owner===id||w.contributor===id)&&["ready","review"].includes(w.state)).length;
  const coverage=edit&&!employee?roleCoverage(employees,proposal.departmentId,proposal.role,openCount):[];
  const location=(e:Employee)=>departments.find(d=>d.id===e.departmentId)?.name;
  const headOf=(e:Employee)=>roster?.heads?.some(([d,id])=>d===e.departmentId&&id===e.id);
  const visiblePeople=section==="People"&&!employee&&!edit
    ?employees.filter(e=>[e.name,e.role,location(e)].join(" ").toLowerCase().includes(filter.trim().toLowerCase())):[];
  return <section className="pal-workforce" aria-label="Organisation" data-sheet={section==="3D world"?undefined:section}>
    <header className="pw-heading"><h3>Organisation</h3><small>{countLabel(activeDepts.length,"department")} · {countLabel(employees.filter(e=>e.status!=="retired").length,"employee")}</small></header>
    <nav className="pw-nav" aria-label="Organisation views">{([["Studio",CodeXml],["3D world",Landmark],["People",UsersRound],["Departments",Building2],["Work",ClipboardList],["Runs",HistoryIcon],["AI connections",Cable]] as const).map(([name,Icon])=>
      <button key={name} aria-pressed={section===name} onClick={()=>navigate(name)}><Icon size={16}/>{name}{name==="Work"&&toReview>0&&<span className="work-badge" aria-hidden="true" title={toReview+" ready for review"}>{toReview}</span>}</button>)}</nav>
    <div className="world-toasts">
    {error && <div role="alert">{error} <button onClick={()=>{fail("");refresh(n=>n+1)}}>Refresh</button></div>}
    {notice && <p role="status">{notice}</p>}
    {working.map(r=><div key={r.workId} className="connect-message work-live" data-state={r.state} role="status">
      {r.state==="queued"?<>{r.employee} will start “{r.title}” when the current job on this project finishes. <button type="button" onClick={()=>void autoRuns.stop(r.workId)}>Remove from queue</button></>
        :r.state==="working"?<><span className="work-spinner" aria-hidden="true"/>{r.employee} is working on “{r.title}”…
          <span className="work-elapsed" aria-hidden="true">{elapsed(r.since)}</span>{r.step&&<span className="work-step">{r.step}</span>}
          <button type="button" disabled={r.stopping} onClick={()=>void autoRuns.stop(r.workId)}>{r.stopping?"Stopping…":"Stop"}</button></>
        :<>{r.employee} couldn’t finish “{r.title}”. {r.error} {/Connect an AI/.test(r.error??"")
          ?<button type="button" onClick={()=>{autoRuns.dismiss(r.workId);navigate("AI connections")}}>Connect an AI</button>
          :<button type="button" onClick={()=>void autoRuns.start(worldId,{id:r.workId,title:r.title,project:r.project},{id:r.employeeId,name:r.employee},r.note)}>Try again</button>}
          {" "}<button type="button" aria-label="Dismiss" onClick={()=>autoRuns.dismiss(r.workId)}>×</button></>}</div>)}
    {finished.map(n=><div key={n.id} className="connect-message work-finished" role="status">{n.text} <button type="button" onClick={()=>{announce(list=>list.filter(x=>x.id!==n.id));workLinks.work(n.id)}}>Review now</button> <button type="button" aria-label="Dismiss" onClick={()=>announce(list=>list.filter(x=>x.id!==n.id))}>×</button></div>)}
    {execution.pending&&section!=="Work"&&<div className="connect-message" role="status">Task submitted for {execution.identity?.employee} using {execution.identity?.account}. <button type="button" onClick={()=>navigate("Work")}>View running task</button></div>}
    {!roster&&!error&&<p role="status">Opening organisation…</p>}
    </div>
    {roster&&opened.includes("Studio")&&<Suspense fallback={<p role="status">Opening the Studio…</p>}><Studio shown={section==="Studio"} heads={roster.heads??[]} departments={activeDepts} {...{worldId,archived,projects,employees,board,busy,run,act}} onProjectsChanged={()=>onProjectsChanged?.()} onConnect={()=>navigate("AI connections")}
      actions={[{name:"Go to the 3D world",run:()=>navigate("3D world")},{name:"Hire someone",run:()=>navigate("People")},{name:"AI connections",run:()=>navigate("AI connections")},{name:"All work",run:()=>navigate("Work")}]}/></Suspense>}
    {roster&&opened.includes("3D world")&&<><div className="pw-bar"><label>View department<select aria-label="View department" value={origin?.id??""} onChange={e=>setHallDept(e.target.value)}><option value="">Whole company</option>{activeDepts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div><Suspense fallback={<p>Loading hall…</p>}><Hall covered={section!=="3D world"} approvals={<section className="approvals" aria-label="Waiting for your approval">{board.filter(w=>w.state==="review"&&w.deliveries.length).map(w=><article key={w.id}><h5>{w.title}</h5>
      <details><summary>Read the result (version {w.deliveries[0].version})</summary><pre>{w.deliveries[0].content}</pre></details>
      {!archived&&<ReviewCard work={w} {...{worldId,employees,busy,act}}/>}</article>)}
      {!board.some(w=>w.state==="review"&&w.deliveries.length)&&<p>Nothing is waiting. Finished work appears here for you to accept or send back.</p>}</section>} connectAI={<QuickConnect worldId={worldId}/>} setupRoom={roomSetup} heads={roster.heads??[]} projectCount={projectCount} archived={archived} giveWork={giveWork} quickHire={quickHire} renderDepartmentDesk={departmentId=><WorkDesk worldId={worldId} departmentId={departmentId} departments={activeDepts} {...{projects,employees,board,archived,busy,act}}/>} desk={<WorkDesk worldId={worldId} departments={activeDepts} {...{projects,employees,board,archived,busy,act}}/>} employees={employees} departments={activeDepts} dept={origin?.id??""} board={liveBoard} onDept={setHallDept} onSelect={id=>{select(id,true);sectionTo("People")}}/></Suspense></>}
    <div className="world-sheet" hidden={section==="3D world"||section==="Studio"}>
    <header className="sheet-title"><strong>{section}</strong><button type="button" onClick={()=>navigate(home)}>{home==="Studio"?"Back to the Studio":"Back to the world"}</button></header>
    {route&&<div className="work-location" ref={anchor} tabIndex={-1}>
      {navigation.backButton}
      <strong>{route.kind==="employee"?"Employee profile":route.kind==="runs"?"Runs":route.workId?"Assignment details":"Work"}</strong>
    </div>}
    {route?.kind==="employee"&&roster&&!employee&&<p role="alert">This employee is unavailable in this company.</p>}
    {roster&&section==="Runs"&&<ExecutionHistory
      key={JSON.stringify([worldId,runs?.workId,runs?.employeeId,runs?.runId])}
      {...{worldId,employees,board}} workId={runs?.workId} employeeId={runs?.employeeId} runId={runs?.runId}
      onWork={runLinks.work} onEmployee={runLinks.employee} onClearFilter={()=>navigate("Runs")}/>}
    {section==="AI connections"&&<Connections worldId={worldId}/>}
    {roster&&section==="Departments"&&<>
      <div className="people-title"><h4>Departments</h4><span>{activeDepts.length} active</span></div>
      {!archived&&roomSetup()}
      {!archived&&<form className="pw-inline people-create" onSubmit={e=>{const name=values(e).name; const form=e.currentTarget;
        void act("palace_create_department",{id:deptId.current,name},"Department created.",()=>{deptId.current=crypto.randomUUID();form.reset()})}}>
        <label>Department name<input required maxLength={100} name="name"/></label><button className="primary-btn" disabled={busy}>Create department</button></form>}
      <div className="people-depts">
      {!departments.length&&<p>No departments yet.</p>}
      {departments.map(d=><details key={d.id}><summary><strong>{d.name}</strong> <span>{countLabel(employees.filter(e=>e.departmentId===d.id&&e.status!=="retired").length,"employee")}{d.archived?" · Archived":""}</span></summary>
        {!archived&&<form key={d.revision} className="pw-inline" onSubmit={e=>{const f=values(e);void act("palace_configure_department",{id:d.id,revision:d.revision,name:f.name,archived:f.state==="archived"},"Department updated.")}}>
          <label>Department title<input name="name" defaultValue={d.name} required maxLength={100}/></label>
          <label>Department state<select name="state" defaultValue={d.archived?"archived":"active"}><option>active</option><option>archived</option></select></label>
          <button disabled={busy}>Save department</button></form>}{!d.archived&&<OperatingInstructions worldId={worldId} departmentId={d.id} archived={archived}/>}</details>)}</div>
      <CompanyAreas {...{worldId,projects,departments,employees,archived}} onSaved={()=>refresh(n=>n+1)}/>
    </>}
    {roster&&section==="People"&&<>
      {!edit&&!employee&&!archived&&quickHire()}
      {!edit&&!employee&&<section className="people-list"><div className="people-title"><h4>Employee directory</h4><span role="status">{countLabel(visiblePeople.length,"employee")}</span></div>
        <div className="pw-bar"><label>Find an employee<input type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Name, role or department"/></label>
        {!archived&&<button className="primary-btn" disabled={busy} onClick={activeDepts.length?newHire:()=>sectionTo("Departments")}>{activeDepts.length?"Hire employee":"Create a department"}</button>}</div>
        {!employees.length?<p>{archived?"No employees in this company.":"Your first hire starts on probation. Activate them after reviewing their role."}</p>
        :!visiblePeople.length?<div className="pw-actions"><p>No matching employees.</p><button onClick={()=>setFilter("")}>Clear search</button></div>
        :<div className="pw-directory">
          <div className="people-columns" aria-hidden="true"><span>Employee</span><span>Department</span><span>Status</span><span>Assignments</span></div>
          {visiblePeople.map(e=><button key={e.id} className="pw-person" onClick={()=>{navigation.reset();select(e.id)}}>
            <span className="person-identity"><EmployeeInitials person={e}/><span><strong>{e.name}</strong><span>{e.role}</span></span></span>
            <span>{location(e)}</span><span className="people-state" data-status={e.status}>{e.status}</span>
            <span className="people-load"><span>{openCount(e.id)} / {e.capacity}<span> assignments</span></span>
              <meter aria-hidden="true" min={0} max={e.capacity} value={openCount(e.id)}/></span>
          </button>)}</div>}</section>}
      {(employee||edit)&&<button className="text-btn" disabled={busy} onClick={()=>navigate("People")}>← Employee directory</button>}
      {edit&&!archived&&<form className="people-edit" onSubmit={save} key={employee?.id??"new"}><fieldset disabled={busy} className="pw-form">
        <legend>{employee?"Edit employee":"Hire employee"}</legend>
        {!employee&&<HiringGuide apply={p=>setProposal(prev=>({...prev,role:p.title,mission:p.mission,instructions:p.instructions}))}/>}
        {coverage.length>0&&<div aria-live="polite"><strong>Already in this department</strong><ul>{coverage.map(e=><li key={e.id}>{e.name} · {e.status} · {e.slots} open assignment slots</li>)}</ul><p>You can still hire another person for this role.</p></div>}
        <label>Employee name<input name="name" defaultValue={employee?.name} required maxLength={100}/></label>
        <label>Job title<input name="role" {...(employee?{defaultValue:employee.role}:{value:proposal.role,onChange:(e:React.ChangeEvent<HTMLInputElement>)=>{const value=e.currentTarget.value;setProposal(prev=>({...prev,role:value}))}})} required maxLength={100}/></label>
        <label>Department<select name="departmentId" {...(employee?{defaultValue:employee.departmentId}:{value:proposal.departmentId,onChange:(e:React.ChangeEvent<HTMLSelectElement>)=>{const value=e.currentTarget.value;setProposal(prev=>({...prev,departmentId:value}))}})}>{activeDepts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Assignment capacity<input name="capacity" type="number" min={1} max={32} defaultValue={employee?.capacity??1} required/></label>
        <label>Mission<textarea name="mission" maxLength={2000} {...(employee?{defaultValue:employee.mission}:{value:proposal.mission,onChange:(e:React.ChangeEvent<HTMLTextAreaElement>)=>{const value=e.currentTarget.value;setProposal(prev=>({...prev,mission:value}))}})}/></label>
        <label>Operating instructions<textarea name="instructions" maxLength={8000} {...(employee?{defaultValue:employee.instructions}:{value:proposal.instructions,onChange:(e:React.ChangeEvent<HTMLTextAreaElement>)=>{const value=e.currentTarget.value;setProposal(prev=>({...prev,instructions:value}))}})}/></label>
        <button className="primary-btn">{employee?"Save profile":"Hire on probation"}</button></fieldset></form>}
      {employee&&!edit&&<div className="pw-inspector">
        {fromHall&&<div><button type="button" autoFocus disabled={busy} onClick={returnToHall}>Back to {origin?.name??"company overview"}</button></div>}
        <div className="people-profile">
          <div className="person-identity"><EmployeeInitials person={employee}/><div><h4>{employee.name}</h4><p>{employee.role} · {location(employee)}</p></div>
            <span className="people-state" data-status={employee.status}>{employee.status}</span>
          </div>
          {headOf(employee)&&<span className="people-state" data-status="head">Head of {location(employee)}</span>}
          <small>Profile v{employee.revision} · {openCount(employee.id)} of {employee.capacity} assignment slots occupied</small>
          {employee.mission&&<div><strong>Mission</strong><p>{employee.mission}</p></div>}
          {employee.instructions&&<details><summary>Operating instructions</summary><p>{employee.instructions}</p></details>}
        </div>
        {!archived&&!transition&&<div className="pw-actions">
          {employee.status!=="retired"&&<button onClick={()=>editing(true)}>Edit profile</button>}
          {employee.status==="active"&&<button onClick={()=>void act("palace_set_department_head",{departmentId:employee.departmentId,employeeId:headOf(employee)?"":employee.id},headOf(employee)?employee.name+" is no longer head.":employee.name+" is now head of "+location(employee)+".")}>{headOf(employee)?"Remove as head":"Make head of "+location(employee)}</button>}
          {(["active","suspended","retired","probation"] as const).filter(s=>s!==employee.status&&(employee.status==="retired"?s==="probation":s!=="probation")).map(s=><button key={s} onClick={()=>changeState(s)}>{{active:"Activate employee",suspended:"Suspend employee",retired:"Retire employee",probation:"Rehire on probation"}[s]}</button>)}
        </div>}
        {!archived&&transition&&<form onSubmit={e=>{const reason=values(e).reason;void act("palace_transition_employee",{id:employee.id,revision:employee.revision,status:transition,reason},"Employment status updated.",()=>changeState(""))}}>
          <fieldset disabled={busy}><legend>{employee.name} → {transition}</legend>
            {["retired","suspended"].includes(transition)&&<p>{countLabel(openCount(employee.id),"open assignment")} will be held for handoff. Their work history stays available.</p>}
            <label>{transition==="active"?"Activation evidence":"Decision reason"}<textarea name="reason" required maxLength={500}/></label>
            <div className="pw-actions"><button className="primary-btn">Confirm {transition}</button><button type="button" onClick={()=>changeState("")}>Cancel</button></div>
          </fieldset></form>}
        {!transition&&<EmployeeWork key={"work:"+employee.id} {...{worldId,employees,board,employee}}
          links={navigation.linksFor({kind:"employee",employeeId:employee.id,fromHall})}/>}
        <EmployeeAccess key={"accounts"+worldId+employee.id} worldId={worldId} employeeId={employee.id}
          archived={archived} editable={!archived && employee.status==="active"}/>
        <EmployeeMemory key={"memory"+worldId+employee.id} worldId={worldId} employeeId={employee.id}
          employeeName={employee.name} projects={projects} editable={!archived && employee.status==="active"}
          work={board.filter(w=>w.owner===employee.id||w.contributor===employee.id).map(w=>({id:w.id,name:w.title}))}/>
        <EmployeeSkills key={"skills:"+worldId+employee.id} {...{worldId,employee,archived}}/>
        <EmployeePolicy key={"policy:"+employee.id} {...{worldId,employee,employees,archived}}/>
        <details><summary>Employee history</summary>{history?.map(row=><p key={row.revision}>v{row.revision} · {row.status} · {row.reason} · {row.recordedAt} UTC</p>)}</details>
      </div>}
    </>}
    {roster&&(section==="Work"||navigation.keepsWork)&&<Activity mode={section==="Work"?"visible":"hidden"}>
      <WorkDesk worldId={worldId} departments={activeDepts} {...{projects,employees,board,archived,busy,act}}
        links={workLinks} focusedId={work?.workId}/>
    </Activity>}
    </div>
  </section>;
}
