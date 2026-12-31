import {AssignmentContract,checkedContract,ContractFields} from "./AssignmentContract.tsx";
import {autoRuns,startUnblocked} from "../autoWork";
import {blockers,type AssignmentDetails} from "./assignmentContract";
import { ExecutionDesk } from './ExecutionDesk';
import {StagePlanner} from "./StagePlanner";
import {GeminiHandoff} from "./GeminiHandoff";
import {Button,Field} from "./CompanyControls";
import {AssignmentRuns,type CrossLinks} from "./WorkNavigation";
import { Activity, useState, useRef, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import {DirectorBrief} from "./DirectorBrief";
import type { Employee } from "./Workforce";
import {incompleteArtifact} from "./runHistory";
import {RunChanges} from "../studio/RunChanges";
import {studio} from "../studio/open";

export interface Work {details?:AssignmentDetails|null;blockedBy?:string[];id:string;project:string;title:string;criteria:string;owner:string;contributor:string|null;state:string;revision:number;reason:string;
  reviewEvidence?:{reviewRevision:number;deliveryVersion:number;criterion:string;outcome:string;evidence:string}[];
  stages?:{departmentId:string;owner:string;title:string;position:number;state:string}[];
  runs:{state:string;reason:string;created:string}[];
  deliveries:{version:number;content:string;created:string;author:string;adapter:string;model:string}[];events:{state:string;reason:string;created:string}[]}
export type DeskAction=(cmd:string,args:Record<string,unknown>,message:string,done?:()=>void)=>Promise<void>;
// Owner review: accept the latest version, or send it back with a note and the employee starts again.
function QuickReview({work,owner,busy,decide,restart,changes}:{changes?:ReactNode;work:Work;owner:string;busy:boolean;decide:(kind:"accept"|"revise",note:string,after?:()=>void)=>unknown;restart:(note:string)=>void}){
  const [note,setNote]=useState("");
  return <section className="quick-review" aria-label={"Review "+work.title}><h5>{owner} finished version {work.deliveries[0].version}. What do you think?</h5>
    {changes}
    <div className="quick-review-actions"><button className="primary-btn" disabled={busy} onClick={()=>void decide("accept","The owner accepted this version.")}>Accept</button>
    <label>Or tell {owner} what to change<textarea rows={2} maxLength={1500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <button disabled={busy||!note.trim()} onClick={()=>{const text=note.trim();void decide("revise",text,()=>restart(text))}}>Send back to {owner}</button></div>
    </section>;
}
/** One-press approval of the latest result, used by the work desk and the approvals list. */
export function ReviewCard({worldId,work:w,employees,busy,act,onFile,onRestored}:{onFile?:(path:string)=>void;onRestored?:()=>void;worldId:string;work:Work;employees:Employee[];busy:boolean;act:DeskAction}){
  const adapter=w.deliveries[0].adapter,execution=adapter.startsWith("cli-run:")?adapter.slice(8):"";
  return <QuickReview key={"q"+w.id+w.revision} work={w} changes={execution&&<RunChanges worldId={worldId} executionId={execution} onOpen={onFile??(path=>studio.open({project:w.project,execution,path}))} onRestored={onRestored}/>} busy={busy} owner={employees.find(e=>e.id===w.owner)?.name??"The employee"}
    decide={(kind,note,after)=>act("palace_work_action",{id:w.id,action:{kind,revision:w.revision,note,deliveryVersion:w.deliveries[0].version,
      criterionEvidence:w.criteria.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(()=>({outcome:kind==="accept"?"met":"unmet",evidence:note}))}},kind==="accept"?"Accepted. Nice work.":"Sent back.",kind==="accept"?()=>void startUnblocked(worldId,w.id,employees).catch(()=>{}):after)}
    restart={note=>{const who=employees.find(e=>e.id===w.owner);if(who)void autoRuns.start(worldId,{id:w.id,title:w.title,project:w.project},who,note)}}/>;
}
export function WorkDesk({worldId,projects,employees,board,archived,busy,act,departments=[],departmentId,links,focusedId}:{links?:CrossLinks;focusedId?:string;worldId:string;departmentId?:string;departments?:{id:string;name:string}[];projects:{id:string;name:string;folder?:string|null}[];employees:Employee[];board:Work[];archived:boolean;busy:boolean;act:DeskAction}){
  const runs=useSyncExternalStore(autoRuns.subscribe,autoRuns.list);
  const [proposal,propose]=useState<{project:string;brief:string}>();
  const brief=useRef<HTMLFormElement>(null);
  const intake=useRef<HTMLDivElement>(null);
  const execution=useRef<HTMLDivElement>(null);
  const request=useRef(crypto.randomUUID());
  const eligible=employees.filter(e=>e.status==="active"&&(!departmentId||e.departmentId===departmentId));
  const options=eligible.map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>);
  const name=(id:string)=>employees.find(e=>e.id===id)?.name??id;
  function data(e:FormEvent<HTMLFormElement>){e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>}
  function action(w:Work,kind:string,extra:Record<string,unknown>={}){return act("palace_work_action",{id:w.id,action:{kind,revision:w.revision,...extra}},"Work updated.")}
  const visible=departmentId?board.filter(w=>
    w.stages?.some(stage=>stage.departmentId===departmentId)||employees.some(e=>e.departmentId===departmentId&&(e.id===w.owner||e.id===w.contributor))):board;
  const teamName=(id:string)=>departments.find(d=>d.id===id)?.name??"Archived department";
  const tools=<Activity mode={focusedId?"hidden":"visible"}>
    <div className="desk-intake" ref={intake} tabIndex={-1}><h4>Department intake</h4>
    {!archived&&!departmentId&&<StagePlanner key={worldId} {...{worldId,proposal,board,projects,departments,employees,busy,act}}/>}
    <p>Delegate a project status brief. The local report reads the project's saved status and task counts. You review each version against your criteria.</p>
    {!archived&&(!projects.length||!eligible.length?<p>Assign a project to this world and activate an employee to delegate a brief.</p>:
    <><DirectorBrief plan={departmentId?undefined:(project,brief)=>propose({project,brief})} key={JSON.stringify([worldId,departmentId])} {...{worldId,employees,departments,projects,board,departmentId}} apply={(title,objective,owner,project)=>{
      const form=brief.current;
      if(!form)return;
      for(const [key,value] of Object.entries({title,brief:objective,owner,project})){
        const field=form.elements.namedItem(key);
        if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement||field instanceof HTMLSelectElement){
          field.value=value;
          field.setCustomValidity("");
        }
      }
    }}/>
    <form ref={brief} className="assignment-editor" aria-label="New brief" onSubmit={e=>{
      const f=data(e),form=e.currentTarget;
      const content=checkedContract(form);
      if(!content)return;
      const contributor=form.elements.namedItem("contributor") as HTMLSelectElement;
      contributor.setCustomValidity(f.contributor===f.owner?"Choose a different contributor or select None.":"");
      if(!contributor.reportValidity())return;
      void act("palace_delegate",{id:request.current,contract:{project:f.project,owner:f.owner,contributor:f.contributor||null,...content}},
        "Brief delegated.",()=>{request.current=crypto.randomUUID();form.reset()});
    }} onChange={e=>{
      const form=e.currentTarget;
      (form.elements.namedItem("contributor") as HTMLSelectElement).setCustomValidity("");
    }}>
      <fieldset disabled={busy}><legend>New brief</legend>
        <Field label="Project"><select name="project" required>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Accountable owner"><select name="owner" required>{options}</select></Field>
        <Field label="Contributor"><select name="contributor"><option value="">None</option>{options}</select></Field>
        <ContractFields key={request.current} board={board}/>
        <div className="company-actions"><Button variant="primary" type="submit">Delegate brief</Button></div>
      </fieldset>
    </form></>)}
    </div>
    {!departmentId&&<div ref={execution} tabIndex={-1} className="desk-execute">
      <ExecutionDesk links={links} key={worldId} {...{worldId,employees,board,archived,projects}}/>
    </div>}
    </Activity>;
  function jump(target:HTMLElement|null){
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"start"});
  }
  return <section className="pw-desk" aria-label={focusedId?"Assignment details":undefined}>
    {!focusedId&&<div className="desk-heading">
      <div><h4>{departmentId?teamName(departmentId)+" assignments":"Assignments"}</h4>
      {visible.length>0&&<small>{visible.length} total · {visible.filter(w=>w.state==="review").length} in review · {visible.filter(w=>blockers(w,board).length).length} blocked</small>}</div>
      {!archived&&<div className="desk-shortcuts">
        {!departmentId&&<Button onClick={()=>jump(execution.current)}>Go to execution</Button>}
        <Button variant="primary" onClick={()=>jump(intake.current)}>New assignment</Button>
      </div>}
    </div>}
    {focusedId&&!visible.some(w=>w.id===focusedId)&&<p role="alert">This assignment is unavailable in this company.</p>}
    {!focusedId&&!visible.length&&<p>No briefs delegated yet.</p>}
    {visible.map(w=>{
      const stages=w.stages??[],current=stages.find(s=>s.state==="current");
      const assignedHere=!departmentId||(current?current.departmentId===departmentId:employees.some(e=>e.departmentId===departmentId&&e.id===w.owner));
      const canAct=!archived&&assignedHere;
      const blocked=blockers(w,board).length>0;
      const canExecute=canAct&&!blocked;
      return <Activity key={w.id} mode={focusedId&&focusedId!==w.id?"hidden":"visible"}><article className="pw-assignment"><header className="desk-title"><h5>{w.title}</h5><span data-phase={blocked?"blocked":w.state}>{blocked?"Blocked":w.state}</span></header>
      {blocked&&<small>Assignment state: {w.state}. Execution is blocked until all prerequisites are accepted.</small>}
      <p>{name(w.owner)}{w.contributor?" with "+name(w.contributor):""} · {projects.find(p=>p.id===w.project)?.name??"Project unassigned"}</p>
      {links&&!focusedId&&<Button aria-label={"Open assignment: "+w.title} onClick={()=>links.work(w.id)}>Open assignment</Button>}
      <AssignmentContract work={w} board={board} act={act} busy={busy} canEdit={canAct&&w.state==="ready"}/>
      {links&&focusedId===w.id&&<AssignmentRuns work={w} {...{worldId,board,employees,links}}/>}
      {stages.length>0&&<ol aria-label="Department handoffs">{stages.map(s=><li key={s.position} aria-current={s.state==="current"?"step":undefined}><strong>{s.title}</strong> · {teamName(s.departmentId)} · {name(s.owner)} · {s.state==="done"?"Approved":s.state==="current"?"Current stage":"Waiting"}</li>)}</ol>}
      {w.reason&&<small>{w.reason}</small>}
      {canExecute && ["ready", "review"].includes(w.state) && <GeminiHandoff work={w} stage={current?.title}/>}
      {canExecute&&w.state==="ready"&&<button className="primary-btn" disabled={busy||runs.some(r=>r.workId===w.id&&r.state==="working")} onClick={()=>{const who=employees.find(e=>e.id===w.owner);if(who)void autoRuns.start(worldId,{id:w.id,title:w.title,project:w.project},who,w.deliveries.length?w.reason:"")}}>Start with AI</button>}
      {canExecute&&w.state==="ready"&&<button className="secondary-btn" disabled={busy} onClick={()=>void action(w,"run")}>Generate project brief</button>}
      {w.deliveries.map(d=><details key={d.version} open={d.version===w.deliveries[0]?.version}><summary>Artifact v{d.version} · {d.model||"Project snapshot"} · {d.created} UTC</summary>{d.adapter?.startsWith("cli-run:")&&<><p>Submitted run <code>{d.adapter.slice(8)}</code>. Review this output against the acceptance criteria.</p>{incompleteArtifact(d.adapter,d.content)&&<p role="alert">This artifact ends with a truncation marker. Its completeness cannot be established from the artifact alone. Check the associated run.</p>}</>}<pre>{d.content}</pre></details>)}
      {canExecute&&w.state==="review"&&<button className="secondary-btn" disabled={busy} onClick={()=>void act("palace_local_draft",{id:w.id,revision:w.revision},"Local model draft ready for review.")}>Draft with owner's local model</button>}
      {canExecute&&w.state==="review"&&<details><summary>Use an external AI provider</summary><p>Send the project snapshot, assignment details including input references, acceptance criteria and employee instructions to the provider configured for the owner. The provider may charge your API account.</p><button disabled={busy} onClick={()=>void act("palace_local_draft",{id:w.id,revision:w.revision,allowCloud:true},"Provider draft ready for review.")}>Send brief to configured provider</button></details>}
      {canAct&&w.state==="review"&&!!w.deliveries.length&&<ReviewCard work={w} {...{worldId,employees,busy,act}}/>}
      {canAct&&w.state==="review"&&<details className="detailed-review"><summary>Review each check separately</summary><form key={`${w.id}-${w.revision}`} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);const criteria=w.criteria.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);void action(w,String(form.get("decision")),{note:String(form.get("note")??""),deliveryVersion:Number(form.get("deliveryVersion")),criterionEvidence:criteria.map((_,i)=>({outcome:String(form.get(`outcome-${i}`)??""),evidence:String(form.get(`evidence-${i}`)??"")}))})}}><fieldset disabled={busy||!w.deliveries.length}><legend>Review artifact</legend>
        <label>Artifact version<select name="deliveryVersion" required>{w.deliveries.slice(0,1).map(d=><option key={d.version} value={d.version}>Artifact v{d.version}</option>)}</select></label>
        <p>Record your assessment for each criterion. One line in the assignment is treated as one criterion.</p>
        {w.criteria.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map((criterion,i)=><fieldset key={i}><legend>{criterion}</legend><label>Assessment<select name={`outcome-${i}`} defaultValue="" required><option value="" disabled>Choose an assessment</option><option value="met">Met</option><option value="unmet">Not met</option></select></label><label>Evidence<textarea name={`evidence-${i}`} maxLength={1500} required/></label></fieldset>)}
        <label>Review against criteria<textarea name="note" maxLength={1500} required/></label>
        <label>Decision<select name="decision"><option value="accept">{current&&stages.some(s=>s.state==="waiting")?"Approve and send to next department":"Accept delivery"}</option><option value="revise">Request revision</option></select></label>
        <button>Submit review</button></fieldset></form></details>}
      {canAct&&["held","ready"].includes(w.state)&&<details><summary>Hand off assignment</summary>
        <form onSubmit={e=>{const f=data(e);void action(w,"handoff",{owner:f.owner,contributor:f.contributor||null})}}><fieldset disabled={busy||!eligible.length}>
          <label>New owner<select name="owner">{options}</select></label><label>New contributor<select name="contributor"><option value="">None</option>{options}</select></label><button>Confirm handoff</button>
        </fieldset></form></details>}
      {!!w.runs.length&&<details><summary>Local model runs ({w.runs.length})</summary>{w.runs.map((r,i)=><p key={i}>{r.created} UTC · {r.state} · {r.reason}</p>)}</details>}
      <details><summary>Work history</summary>{w.events.map((e,i)=><p key={i}>{e.created} UTC · {e.state} · {e.reason}</p>)}</details>
      {!!w.reviewEvidence?.length&&<details><summary>Criterion review history</summary>{w.reviewEvidence.map((e,i)=><article key={`${e.reviewRevision}-${i}`}><strong>Artifact v{e.deliveryVersion} · {e.outcome === "met" ? "Met" : "Not met"}</strong><p>{e.criterion}</p><p>{e.evidence}</p></article>)}</details>}
    </article></Activity>})}
    {tools}
  </section>
}
