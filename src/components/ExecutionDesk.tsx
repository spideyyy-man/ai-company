import {blockers} from "./assignmentContract";
import type {CrossLinks} from "./WorkNavigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { connectivity } from "../connectIpc";
import { errorMessage } from "../api";
import type { Work } from "./WorkDesk";
import type { Employee } from "./Workforce";
import { connectedCliGrants, readyAssignments } from "./executionOptions";
import { modeLabel, runtimeLabel, type AccountGrant, type PermissionMode } from "../connectivityTypes";
import { executionSessions } from "../executionSession";
import { Feedback, EmptyState } from "./ConnectivityFeedback";
import { ExecutionOutput } from "./ExecutionHistory";

interface Props { links?:CrossLinks; worldId: string; employees: Employee[]; board: Work[]; archived: boolean; projects?:{id:string;name:string;folder?:string|null}[] }

export function ExecutionDesk({links,worldId,employees,board,archived,projects=[]}:Props) {
  const session=useSyncExternalStore(executionSessions.subscribe,()=>executionSessions.get(worldId));
  const draft=session.draft;
  const {employeeId,workId,accountId}=draft;
  const [grants,setGrants]=useState<AccountGrant[]>([]);
  const [loading,setLoading]=useState(false);
  const [checks,recheck]=useState(0);
  const [error,setError]=useState("");
  const active=employees.filter(e=>e.status==="active");
  const eligible=active.some(e=>e.id===employeeId);
  const assigned=readyAssignments(board,employeeId);
  const blocked=eligible?board.filter(w=>(w.owner===employeeId||w.contributor===employeeId)&&blockers(w,board).length):[];
  const account=grants.find(a=>a.account_id===accountId);
  const employee=active.find(e=>e.id===employeeId);
  const work=assigned.find(w=>w.id===workId);
  const projectFolder=projects.find(p=>p.id===work?.project)?.folder;
  const update=(patch:Partial<typeof draft>)=>executionSessions.update(worldId,patch);
  useEffect(()=>{
    let live=true;
    setGrants([]);setError("");setLoading(eligible);
    if(eligible) connectivity("connectivity_employee_accounts",{worldId,employeeId})
      .then(items=>{
        if(!live)return;
        const available=connectedCliGrants(items);setGrants(available);
        // Keep an explicit choice even if revoked. Never silently substitute another account.
        if(!executionSessions.get(worldId).draft.accountId){
          executionSessions.update(worldId,{accountId:available.find(a=>a.is_default)?.account_id||""});
        }
      }).catch(e=>{if(live)setError(errorMessage(e));}).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[worldId,employeeId,eligible,checks]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(session.pending||loading||archived||!employee||!account||!work)return;
    await executionSessions.start(worldId,{employee:employee.name,work:work.title,account:account.label,runtime:account.runtime||""},work.revision);
  }
  return <section className="connect-surface" aria-label="Employee execution">
    <header><h4>Employee execution</h4><p>Run ready work using an explicitly authorised Claude Code or Codex account.</p></header>
    {!archived&&<form onSubmit={submit}><fieldset disabled={session.pending} className="connect-form-grid"><legend>Run assigned work</legend>
      <label>Employee<select aria-label="Employee" value={eligible?employeeId:""} required onChange={e=>{
        update({employeeId:e.target.value,workId:"",accountId:""});setGrants([]);
      }}><option value="">Select an active employee</option>{active.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
      <label>Assigned work<select aria-label="Assigned work" value={work?workId:""} required onChange={e=>update({workId:e.target.value})}>
        <option value="">Select ready work</option>{assigned.map(w=><option key={w.id} value={w.id}>{w.title}</option>)}</select></label>
      {blocked.length>0&&<p className="connect-span assignment-blocked">Blocked by dependencies · {blocked.map(w=>w.title).join(", ")}. Accept the prerequisite deliveries first.</p>}
      {work?.details&&<p className="connect-span">The worker will receive the saved objective, acceptance criteria, input references and expected deliverable from revision {work.revision} along with the instructions below.</p>}
      {eligible&&!assigned.length&&!blocked.length&&<p className="connect-span">Assign ready work to this employee in Work.</p>}
      <label>Approved CLI account<select aria-label="Approved CLI account" value={account?accountId:""} required disabled={loading} onChange={e=>update({accountId:e.target.value})}>
        <option value="">{loading?"Checking permissions...":"Select an account"}</option>{grants.map(a=><option key={a.account_id} value={a.account_id}>{a.label} / {runtimeLabel(a.runtime)}{a.is_default?" / default":""}</option>)}</select></label>
      <label>Permission mode<select aria-label="Permission mode" value={draft.permissionMode} onChange={e=>update({permissionMode:e.target.value as PermissionMode})}>
        <option value="read_only">Read only</option><option value="workspace_write">Workspace write</option></select></label>
      {eligible&&<button type="button" disabled={loading} onClick={()=>recheck(n=>n+1)}>Refresh approved accounts</button>}
      {eligible&&!loading&&!grants.length&&<p className="connect-span">Connect a CLI account and grant it to this employee in People.</p>}
      {eligible&&!loading&&accountId&&!account&&<p className="connect-span">The previously selected account is no longer available. Choose an approved account.</p>}
      <label className="connect-span">Working directory<input name="directory" required value={draft.workingDirectory} placeholder="D:\Projects\My project" onChange={e=>update({workingDirectory:e.target.value})}/></label>
      {projectFolder&&<button type="button" onClick={()=>update({workingDirectory:projectFolder})}>Use connected project folder</button>}
      {draft.permissionMode==="workspace_write"&&<p className="connect-span">The selected employee can change files in the working directory and run commands, such as tests, builds and skill scripts, without asking. Commands run as you on this computer.</p>}
      <label className="connect-span">Task instructions<textarea name="prompt" maxLength={100000} required value={draft.prompt} onChange={e=>update({prompt:e.target.value})}/></label>
      {account&&<p className="connect-span">Selected account: <strong>{account.label}</strong>. Runtime: {runtimeLabel(account.runtime)}. Permission: {modeLabel(draft.permissionMode)}.</p>}
      <button disabled={loading||!employee||!account||!work}>{session.pending?"Running task...":"Run assigned task"}</button>
    </fieldset></form>}
    {!active.length&&!archived&&<EmptyState>Hire and activate an employee in People before running assigned work.</EmptyState>}
    <Feedback error={error||session.error} busy={session.pending?"Execution is active. Open Runs to follow output or cancel this run.":""}/>
    {session.identity&&(session.pending||session.result||session.error)&&<dl className="connect-metadata">
      <div><dt>Submitted employee</dt><dd>{session.identity.employee}</dd></div>
      <div><dt>Submitted work</dt><dd>{session.identity.work}</dd></div>
      <div><dt>Pinned account</dt><dd>{session.identity.account}</dd></div>
      <div><dt>Runtime</dt><dd>{runtimeLabel(session.identity.runtime)}</dd></div>
    </dl>}
    {session.result&&<details open><summary>Execution {session.result.id}</summary>
      <p>{modeLabel(session.result.permission_mode)} / <code>{session.result.working_directory}</code></p>
      <ExecutionOutput run={session.result}/></details>}
    <div className="connect-toolbar">
      {links&&work&&<button type="button" onClick={()=>links.work(work.id)}>View selected assignment</button>}
      {links&&session.result&&<button type="button" onClick={()=>links.run(session.result!.id)}>View submitted run</button>}
      {links&&session.pending&&<button type="button" onClick={()=>links.attempts(workId)}>Monitor assignment runs</button>}
      <p>Open Runs for saved history. Keep the app open while a task is running.</p>
    </div>
  </section>;
}
