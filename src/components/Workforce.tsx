import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Building2, UsersRound, Landmark, ClipboardList } from "lucide-react";
import { errorMessage } from "../api";
import { WorkDesk, type Work } from "./WorkDesk";
import "./Workforce.css";
import {HiringGuide} from "./HiringGuide";
import {roleCoverage} from "../hiringGuide";
import { EmployeeSkills } from "./EmployeeSkills";
import {Connections} from "./Connections";
import {CompanyAreas} from "./CompanyAreas";
import { EmployeePolicy } from "./EmployeePolicy";
const Hall = lazy(()=>import("./WorkforceHall"));
export interface Department {id:string;name:string;revision:number;archived:boolean}
export interface Employee {id:string;name:string;role:string;departmentId:string;mission:string;instructions:string;capacity:number;status:string;revision:number}
interface Roster {departments:Department[];employees:Employee[]}
interface History extends Employee {reason:string;recordedAt:string}
type Section="AI connections"|"People"|"Departments"|"Work desk"|"3D hall";
export function values(e:FormEvent<HTMLFormElement>) {e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>}
export default function Workforce({worldId,archived,projects}:{worldId:string;archived:boolean;accent:string;projects:{id:string;name:string}[]}) {
  const [section,sectionTo]=useState<Section>("3D hall");
  const [roster,setRoster]=useState<Roster|null>(null),[board,setBoard]=useState<Work[]>([]);
  const [tab,choose]=useState<string|null>(null),[edit,editing]=useState(false),[transition,changeState]=useState("");
  const [serial,refresh]=useState(0),[busy,setBusy]=useState(false),[error,fail]=useState("");
  const [history,setHistory]=useState<History[]|null>(null);
  const [filter,setFilter]=useState("");
  const [hallDept,setHallDept]=useState("");
  const [notice,setNotice]=useState("");
  const pending=useRef(false), hireId=useRef(crypto.randomUUID()),deptId=useRef(crypto.randomUUID());
  const employee=roster?.employees.find(e=>e.id===tab);
  useEffect(()=>{
    let live=true;
    Promise.all([invoke<Roster>("palace_roster",{worldId}),invoke<Work[]>("palace_board",{worldId})]).then(([r,b])=>{
      if(live){setRoster(r);setBoard(b)}
    }).catch(e=>{if(live)fail(errorMessage(e))});return ()=>{live=false}
  },[worldId,serial]);
  useEffect(()=>{
    let live=true;setHistory(null);
    if(employee) invoke<History[]>("palace_employee_history",{worldId,id:employee.id}).then(rows=>{if(live)setHistory(rows)}).catch(e=>{if(live)fail(errorMessage(e))});
    return ()=>{live=false}
  },[worldId,employee?.id,employee?.revision]);
  useEffect(()=>{if(section!=="3D hall")return;let live=true,pending=false;const id=setInterval(async()=>{if(document.hidden||pending)return;pending=true;try{const data=await invoke<Work[]>("palace_board",{worldId});if(live)setBoard(data)}catch(e){if(live)fail(errorMessage(e))}finally{pending=false}},3000);return()=>{live=false;clearInterval(id)}},[worldId,section]);
  async function act(cmd:string,args:Record<string,unknown>,message:string,onSaved?:()=>void){
    if(pending.current || archived)return;
    pending.current=true;setBusy(true);fail("");setNotice(cmd==="palace_local_draft"?"Generating the draft…":"");
    try{await invoke(cmd,{worldId,...args});onSaved?.();setNotice(message);refresh(n=>n+1)}
    catch(e){setNotice("");fail(errorMessage(e));refresh(n=>n+1)}
    finally{pending.current=false;setBusy(false)}
  }
  function select(id:string|null){choose(id);editing(false);changeState("");fail("");setNotice("")}
  const [proposal,setProposal]=useState({role:"",departmentId:"",mission:"",instructions:""});
  function newHire(){setProposal({role:"",departmentId:activeDepts[0]?.id??"",mission:"",instructions:""});select(null); hireId.current=crypto.randomUUID();editing(true)}
  function save(e:FormEvent<HTMLFormElement>){
    const f=values(e); const id=employee?.id??hireId.current;
    void act("palace_save_employee",{id,revision:employee?.revision??0,profile:{...f,capacity:Number(f.capacity)}},
      employee?"Profile saved.":"Employee hired on probation.",()=>{choose(id);editing(false)})
  }
  const departments=roster?.departments??[], employees=roster?.employees??[];
  const activeDepts=departments.filter(d=>!d.archived);
  const openCount=(id:string)=>board.filter(w=>(w.owner===id||w.contributor===id)&&["ready","review"].includes(w.state)).length;
  const coverage=edit&&!employee?roleCoverage(employees,proposal.departmentId,proposal.role,openCount):[];
  const location=(e:Employee)=>departments.find(d=>d.id===e.departmentId)?.name;
  return <section className="pal-workforce" aria-label="Organisation">
    <header className="pw-heading"><h3>Organisation</h3><small>{activeDepts.length} departments · {employees.filter(e=>e.status!=="retired").length} employees</small></header>
    <nav className="pw-nav" aria-label="Organisation views">{([["People",UsersRound],["Departments",Building2],["Work desk",ClipboardList],["3D hall",Landmark],["AI connections",UsersRound]] as const).map(([name,Icon])=>
      <button key={name} aria-pressed={section===name} onClick={()=>{sectionTo(name);select(null)}}><Icon size={16}/>{name}</button>)}</nav>
    {error && <div role="alert">{error} <button onClick={()=>{fail("");refresh(n=>n+1)}}>Refresh</button></div>}
    {notice && <p role="status">{notice}</p>}
    {!roster&&!error&&<p role="status">Opening organisation…</p>}
    {roster&&section==="3D hall"&&<><div className="pw-bar"><label>View department<select aria-label="View department" value={hallDept} onChange={e=>setHallDept(e.target.value)}><option value="">Whole company</option>{activeDepts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label></div><Suspense fallback={<p>Loading hall…</p>}><Hall desk={<WorkDesk departments={activeDepts} {...{projects,employees,board,archived,busy,act}}/>} employees={employees} departments={activeDepts} dept={hallDept} board={board} onDept={setHallDept} onSelect={id=>{select(id);sectionTo("People")}}/></Suspense></>}
    {section==="AI connections"&&<Connections worldId={worldId}/>}
    {roster&&section==="Departments"&&<>
      <CompanyAreas {...{worldId,projects,departments,employees,archived}} onSaved={()=>refresh(n=>n+1)}/>
      {!archived&&<form className="pw-inline" onSubmit={e=>{const name=values(e).name; const form=e.currentTarget;
        void act("palace_create_department",{id:deptId.current,name},"Department created.",()=>{deptId.current=crypto.randomUUID();form.reset()})}}>
        <label>Department name<input required maxLength={100} name="name"/></label><button className="primary-btn" disabled={busy}>Create department</button></form>}
      {departments.map(d=><details key={d.id}><summary>{d.name} · {employees.filter(e=>e.departmentId===d.id&&e.status!=="retired").length} employees{d.archived?" · Archived":""}</summary>
        {!archived&&<form key={d.revision} className="pw-inline" onSubmit={e=>{const f=values(e);void act("palace_configure_department",{id:d.id,revision:d.revision,name:f.name,archived:f.state==="archived"},"Department updated.")}}>
          <label>Department title<input name="name" defaultValue={d.name} required maxLength={100}/></label>
          <label>Department state<select name="state" defaultValue={d.archived?"archived":"active"}><option>active</option><option>archived</option></select></label>
          <button disabled={busy}>Save department</button></form>}</details>)}
    </>}
    {roster&&section==="People"&&<>
      {!edit&&!employee&&<><div className="pw-bar"><label>Find an employee<input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Name or role"/></label>
        {!archived&&<button className="primary-btn" disabled={busy} onClick={activeDepts.length?newHire:()=>sectionTo("Departments")}>{activeDepts.length?"Hire employee":"Create a department"}</button>}</div>
        {!employees.length&&<p>Your first hire starts on probation. Activate them after reviewing their role.</p>}
        <div className="pw-directory">{employees.filter(e=>(e.name+" "+e.role).toLowerCase().includes(filter.trim().toLowerCase())).map(e=><button key={e.id} className="pw-person" onClick={()=>select(e.id)}>
          <strong>{e.name}</strong><span>{e.role} · {location(e)}</span><small>{e.status} · {openCount(e.id)} / {e.capacity} assignments</small></button>)}</div></>}
      {(employee||edit)&&<button className="text-btn" disabled={busy} onClick={()=>select(null)}>← Employee directory</button>}
      {edit&&!archived&&<form onSubmit={save} key={employee?.id??"new"}><fieldset disabled={busy} className="pw-form">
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
      {employee&&!edit&&<div className="pw-inspector"><h4>{employee.name}</h4><p>{employee.role} · {location(employee)} · {employee.status}</p>
        <p>{employee.mission}</p>{employee.instructions&&<p>{employee.instructions}</p>}
        <small>Profile v{employee.revision} · {openCount(employee.id)} of {employee.capacity} assignment slots occupied</small>
        {!archived&&!transition&&<div className="pw-actions">
          {employee.status!=="retired"&&<button onClick={()=>editing(true)}>Edit profile</button>}
          {(["active","suspended","retired","probation"] as const).filter(s=>s!==employee.status&&(employee.status==="retired"?s==="probation":s!=="probation")).map(s=><button key={s} onClick={()=>changeState(s)}>{{active:"Activate employee",suspended:"Suspend employee",retired:"Retire employee",probation:"Rehire on probation"}[s]}</button>)}
        </div>}
        {!archived&&transition&&<form onSubmit={e=>{const reason=values(e).reason;void act("palace_transition_employee",{id:employee.id,revision:employee.revision,status:transition,reason},"Employment status updated.",()=>changeState(""))}}>
          <fieldset disabled={busy}><legend>{employee.name} → {transition}</legend>
            {["retired","suspended"].includes(transition)&&<p>{openCount(employee.id)} open assignments will be held for handoff. Their work history stays available.</p>}
            <label>{transition==="active"?"Activation evidence":"Decision reason"}<textarea name="reason" required maxLength={500}/></label>
            <div className="pw-actions"><button className="primary-btn">Confirm {transition}</button><button type="button" onClick={()=>changeState("")}>Cancel</button></div>
          </fieldset></form>}
        <EmployeeSkills key={worldId+employee.id} {...{worldId,employee,archived}}/>
        <EmployeePolicy key={employee.id} {...{worldId,employee,employees,archived}}/>
        <details><summary>Employee history</summary>{history?.map(row=><p key={row.revision}>v{row.revision} · {row.status} · {row.reason} · {row.recordedAt} UTC</p>)}</details>
      </div>}
    </>}
    {roster&&section==="Work desk"&&<WorkDesk departments={activeDepts} {...{projects,employees,board,archived,busy,act}}/>}
  </section>;
}
