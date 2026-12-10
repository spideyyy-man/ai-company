import { useRef, type FormEvent } from "react";
import {DirectorBrief} from "./DirectorBrief";
import type { Employee } from "./Workforce";

export interface Work {id:string;project:string;title:string;criteria:string;owner:string;contributor:string|null;state:string;revision:number;reason:string;
  runs:{state:string;reason:string;created:string}[];
  deliveries:{version:number;content:string;created:string;author:string;adapter:string;model:string}[];events:{state:string;reason:string;created:string}[]}
type Act=(cmd:string,args:Record<string,unknown>,message:string,done?:()=>void)=>Promise<void>;
export function WorkDesk({projects,employees,board,archived,busy,act,departments=[]}:{departments?:{id:string;name:string}[];projects:{id:string;name:string}[];employees:Employee[];board:Work[];archived:boolean;busy:boolean;act:Act}){
  const brief=useRef<HTMLFormElement>(null);
  const request=useRef(crypto.randomUUID());
  const eligible=employees.filter(e=>e.status==="active");
  const options=eligible.map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>);
  const name=(id:string)=>employees.find(e=>e.id===id)?.name??id;
  function data(e:FormEvent<HTMLFormElement>){e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>}
  function action(w:Work,kind:string,extra:Record<string,unknown>={}){return act("palace_work_action",{id:w.id,action:{kind,revision:w.revision,...extra}},"Work updated.")}
  return <section className="pw-desk"><h4>Department intake</h4>
    <p>Delegate a project status brief. The local report reads the project's saved status and task counts. You review each version against your criteria.</p>
    {!archived&&(!projects.length||!eligible.length?<p>Assign a project to this world and activate an employee to delegate a brief.</p>:
    <><DirectorBrief {...{employees,departments,projects,board}} apply={(title,criteria,owner,project)=>{const form=brief.current;if(!form)return;for(const [key,value] of Object.entries({title,criteria,owner,project})){const field=form.elements.namedItem(key);if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement||field instanceof HTMLSelectElement)field.value=value}}}/><form ref={brief} onSubmit={e=>{const f=data(e),form=e.currentTarget;void act("palace_delegate",{id:request.current,contract:{...f,contributor:f.contributor||null}},
      "Brief delegated.",()=>{request.current=crypto.randomUUID();form.reset()})}}><fieldset disabled={busy} className="pw-form"><legend>New brief</legend>
      <label>Project<select name="project">{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Brief title<input name="title" maxLength={200} required/></label>
      <label>Accountable owner<select name="owner" required>{options}</select></label><label>Contributor<select name="contributor"><option value="">None</option>{options}</select></label>
      <label>Acceptance criteria<textarea name="criteria" maxLength={1500} required/></label>
      <button className="primary-btn">Delegate brief</button></fieldset></form></>)}
    <h4>Assignments</h4>{!board.length&&<p>No briefs delegated yet.</p>}
    {board.map(w=><article className="pw-assignment" key={w.id}><header><h5>{w.title}</h5><span>{w.state}</span></header>
      <p>{name(w.owner)}{w.contributor?" with "+name(w.contributor):""} · {projects.find(p=>p.id===w.project)?.name??"Project unassigned"}</p>
      <p><strong>Acceptance criteria</strong> · {w.criteria}</p>{w.reason&&<small>{w.reason}</small>}
      {!archived&&w.state==="ready"&&<button className="primary-btn" disabled={busy} onClick={()=>void action(w,"run")}>Generate project brief</button>}
      {w.deliveries.map(d=><details key={d.version} open={d.version===w.deliveries[0]?.version}><summary>Artifact v{d.version} · {d.model||"Project snapshot"} · {d.created} UTC</summary><pre>{d.content}</pre></details>)}
      {!archived&&w.state==="review"&&<button className="secondary-btn" disabled={busy} onClick={()=>void act("palace_local_draft",{id:w.id,revision:w.revision},"Local model draft ready for review.")}>Draft with owner's local model</button>}
      {!archived&&w.state==="review"&&<details><summary>Use an external AI provider</summary><p>Send the project snapshot, brief, acceptance criteria and employee instructions to the provider configured for the owner. The provider may charge your API account.</p><button disabled={busy} onClick={()=>void act("palace_local_draft",{id:w.id,revision:w.revision,allowCloud:true},"Provider draft ready for review.")}>Send brief to configured provider</button></details>}
      {!archived&&w.state==="review"&&<form onSubmit={e=>{const f=data(e);void action(w,f.decision,{note:f.note})}}><fieldset disabled={busy}><legend>Review artifact</legend>
        <label>Review against criteria<textarea name="note" maxLength={1500} required/></label>
        <label>Decision<select name="decision"><option value="accept">Accept delivery</option><option value="revise">Request revision</option></select></label>
        <button>Submit review</button></fieldset></form>}
      {!archived&&["held","ready"].includes(w.state)&&<details><summary>Hand off assignment</summary>
        <form onSubmit={e=>{const f=data(e);void action(w,"handoff",{owner:f.owner,contributor:f.contributor||null})}}><fieldset disabled={busy||!eligible.length}>
          <label>New owner<select name="owner">{options}</select></label><label>New contributor<select name="contributor"><option value="">None</option>{options}</select></label><button>Confirm handoff</button>
        </fieldset></form></details>}
      {!!w.runs.length&&<details><summary>Local model runs ({w.runs.length})</summary>{w.runs.map((r,i)=><p key={i}>{r.created} UTC · {r.state} · {r.reason}</p>)}</details>}
      <details><summary>Work history</summary>{w.events.map((e,i)=><p key={i}>{e.created} UTC · {e.state} · {e.reason}</p>)}</details>
    </article>)}
  </section>
}
