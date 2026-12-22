import {useEffect,useState,type FormEvent} from "react";
import { ipc as invoke } from "../connectIpc";
import type {Employee,Department} from "./Workforce";
import {errorMessage} from "../api";
type Project={id:string;name:string}; type Area={project:string;department:string;mandate:string;skill:string;revision:number};
export function CompanyAreas({worldId,projects,departments,employees,archived,onSaved}:{worldId:string;projects:Project[];departments:Department[];employees:Employee[];archived:boolean;onSaved:()=>void}){
 const [areas,set]=useState<Area[]|null>(null),[serial,refresh]=useState(0),[err,fail]=useState(""),[msg,say]=useState(""),[busy,wait]=useState(false);
 const [connections,connect]=useState<{name:string;role:string;manager:string;adapter:string}[]>([]),[connectionError,reportError]=useState("");
 useEffect(()=>{let active=true;connect([]);reportError("");invoke<{name:string;role:string;manager:string;adapter:string}[]>("company_connections",{worldId}).then(rows=>{if(active)connect(rows)}).catch(e=>{if(active)reportError(errorMessage(e))});return()=>{active=false}},[worldId,employees,serial]);
 useEffect(()=>{let alive=true;set(null);invoke<Area[]>("company_areas",{worldId}).then(a=>{if(alive)set(a)}).catch(e=>{if(alive)fail(errorMessage(e))});return()=>{alive=false}},[worldId,serial]);
 async function save(e:FormEvent<HTMLFormElement>,project:string,revision:number){e.preventDefault();const f=new FormData(e.currentTarget);wait(true);fail("");say("");try{await invoke("company_assign_area",{worldId,area:{project,revision,department:f.get("department"),mandate:f.get("mandate"),skill:f.get("skill")}});say("Responsibility saved. Review any held assignments at the work desk.");refresh(n=>n+1);onSaved()}catch(e){fail(errorMessage(e))}finally{wait(false)}}
 return <section aria-label="Company work areas"><details><summary>Employee connections</summary><p>Reporting lines and configured writing tools. A configured model is checked on the device when work runs.</p>{connectionError&&<p role="alert">{connectionError}</p>}{connections.length>0?<table><thead><tr><th>Employee</th><th>Role</th><th>Reports to</th><th>Writing connection</th></tr></thead><tbody>{connections.map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.role}</td><td>{r.manager}</td><td>{r.adapter}</td></tr>)}</tbody></table>:<p>No current connections to display.</p>}</details><h4>Company work areas</h4><p>Choose the department responsible for each project. Qualified employees from other departments can contribute.</p>
 {err&&<p role="alert">{err} <button type="button" onClick={()=>{fail("");refresh(n=>n+1)}}>Reload areas</button></p>}{msg&&<p role="status">{msg}</p>}
 {!projects.length&&<p>Assign a project to this world first.</p>}
 {areas&&projects.map(p=>{const a=areas.find(a=>a.project===p.id);return <details key={p.id}><summary>{p.name} · {departments.find(d=>d.id===a?.department)?.name??"No accountable department"}</summary>
 {a&&<><p><strong>Responsible for:</strong> {a.mandate}</p><p>Required skill: {a.skill||"None specified"}</p><p>Team: {employees.filter(e=>e.departmentId===a.department&&e.status!=="retired").map(e=>e.name+" ("+e.role+", "+e.status+")").join("; ")||"No employees"}</p></>}
 {!archived&&<form key={a?.revision??0} onSubmit={e=>void save(e,p.id,a?.revision??0)}><fieldset disabled={busy||!departments.some(d=>!d.archived)} className="pw-form"><legend>Project responsibility</legend>
 <label>Accountable department<select aria-label="Accountable department" name="department" required defaultValue={a?.department??""}><option value="" disabled>Choose a department</option>{departments.filter(d=>!d.archived).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
 <label>Department mandate<textarea name="mandate" required maxLength={1200} defaultValue={a?.mandate}/></label><label>Required skill title (optional)<input name="skill" maxLength={100} defaultValue={a?.skill}/></label>
 <p>Use the title of an employee work-sample check. Changing these rules holds open assignments for review.</p><button>Save work area</button></fieldset></form>}</details>})}</section>
}
