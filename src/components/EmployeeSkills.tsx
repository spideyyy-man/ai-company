import {useEffect,useRef,useState,type FormEvent} from "react";
import { ipc as invoke } from "../connectIpc";
import {errorMessage} from "../api";
import type {Employee} from "./Workforce";
interface Check {id:string; title:string; rubric:string; threshold:number; required:boolean; withdrawn:string; attempts:{id:number;revision:number;score:number;evidence:string;created:string}[]}
export function EmployeeSkills({worldId,employee,archived}:{worldId:string;employee:Employee;archived:boolean}){
 const [rows,setRows]=useState<Check[]>([]),[loaded,ready]=useState(false),[serial,reload]=useState(0),[error,fail]=useState(""),[msg,say]=useState(""),[busy,wait]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let live=true;ready(false);invoke<Check[]>("palace_skill_checks",{worldId,id:employee.id}).then(v=>{if(live){setRows(v);ready(true)}}).catch(e=>{if(live)fail(errorMessage(e))});return ()=>{live=false}},[worldId,employee.id,employee.revision,serial]);
 const editable=!archived&&["probation","suspended"].includes(employee.status);
 const incomplete=rows.filter(k=>k.required&&!k.withdrawn&&((k.attempts.find(a=>a.revision===employee.revision)?.score??-1)<k.threshold)).length;
 async function change(ev:FormEvent<HTMLFormElement>,kind:string,k?:Check){
  ev.preventDefault();if(lock.current)return;const form=ev.currentTarget,f=new FormData(form);
  lock.current=true;wait(true);fail("");say("");
  try{await invoke("palace_change_skill",{worldId,id:employee.id,input:{kind,checkId:k?.id??crypto.randomUUID(),revision:employee.revision,lastAttempt:k?.attempts[0]?.id??0,
  ...(kind==="create"?{title:f.get("title"),rubric:f.get("rubric"),threshold:Number(f.get("threshold")),required:f.has("required")}:kind==="assess"?{score:Number(f.get("score")),evidence:f.get("evidence")}:{evidence:f.get("evidence")})}});
  form.reset();say(kind==="assess"?"Assessment recorded.":kind==="create"?"Skill check added.":"Check withdrawn; its evidence was retained.")}
  catch(e){fail(errorMessage(e))}finally{lock.current=false;wait(false);reload(n=>n+1)}
 }
 return <details><summary>Skills and probation checks</summary>
 <p>Define what a good work sample must show. Record what you observed before activating this employee.</p>
 {error&&<p role="alert">{error} <button type="button" onClick={()=>{fail("");reload(n=>n+1)}}>Reload checks</button></p>}{msg&&<p role="status">{msg}</p>}
 {loaded&&<>{editable&&<p>{incomplete?incomplete+" required checks still need a passing score for this profile.":rows.some(k=>k.required&&!k.withdrawn)?"Required checks passed for this profile.":"No required checks configured. Activation requires your written review."}</p>}
 {rows.map(k=><details key={k.id}><summary>{k.title} · {k.withdrawn?"withdrawn":k.required?"required":"optional"}</summary><p>{k.rubric} · Pass at {k.threshold}/100</p>
 {k.withdrawn&&<p>Withdrawn: {k.withdrawn}</p>}
 {k.attempts.length>0&&<ol aria-label="Recent assessments">{k.attempts.map(a=><li key={a.id}>{a.score}/100 · {a.score>=k.threshold?"Passed":"Below pass mark"} · Profile v{a.revision} · {a.created} UTC<p>{a.evidence}</p></li>)}</ol>}
 {editable&&!k.withdrawn&&<><form onSubmit={e=>void change(e,"assess",k)}><fieldset disabled={busy}><legend>Assess work sample</legend><label>Observed score<input name="score" type="number" min={0} max={100} required/></label><label>Work sample evidence<textarea name="evidence" required maxLength={1600}/></label><button>Record assessment</button></fieldset></form>
 <details><summary>Withdraw this check</summary><form onSubmit={e=>void change(e,"withdraw",k)}><fieldset disabled={busy}><label>Reason for withdrawal<textarea name="evidence" maxLength={1600} required/></label><button>Confirm withdrawal</button></fieldset></form></details></>}</details>)}
 {editable&&<form onSubmit={e=>void change(e,"create")}><fieldset disabled={busy} className="pw-form"><legend>Add probation check</legend><label>Skill name<input name="title" required maxLength={100}/></label><label>What the sample must demonstrate<textarea name="rubric" required maxLength={1200}/></label><label>Pass mark out of 100<input name="threshold" type="number" min={1} max={100} defaultValue={80} required/></label><label><input type="checkbox" name="required" defaultChecked/>Required for activation</label><button>Add skill check</button></fieldset></form>}
 </>}</details>
}
