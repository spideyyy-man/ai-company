import {useState,useEffect} from "react";
import { ipc as invoke } from "../connectIpc";
import type {Employee} from "./Workforce";
import {errorMessage} from "../api";
interface Policy {revision:number;managerId:string|null;canReport:boolean;versionBudget:number;model:string}
export function EmployeePolicy({worldId,employee,employees,archived}:{worldId:string;employee:Employee;employees:Employee[];archived:boolean}){
  const [p,set]=useState<Policy|null>(null),[refresh,tick]=useState(0),[err,fail]=useState(""),[busy,wait]=useState(false),[msg,say]=useState("");
  const [models,setModels]=useState<string[]>([]);
  useEffect(()=>{let active=true;set(null);invoke<Policy>("palace_policy",{worldId,id:employee.id}).then(v=>{if(active)set(v)}).catch(e=>{if(active)fail(errorMessage(e))});return ()=>{active=false}},
    [worldId,employee.id,employee.revision,refresh]);
  const [cloud,setCloud]=useState<string[]>([]);
  useEffect(()=>{let live=true;invoke<{provider:string;models:string[]}[]>("provider_accounts",{worldId}).then(a=>{if(live)setCloud(a.flatMap(p=>p.models.map(m=>"api/"+p.provider+"/"+m)))}).catch(e=>{if(live)fail(errorMessage(e))});return()=>{live=false}},[worldId]);
  return <details><summary>Permissions and reporting line</summary>
    {err&&<p role="alert">{err} <button type="button" onClick={()=>{fail("");tick(n=>n+1)}}>Reload policy</button></p>}
    {msg&&<p role="status">{msg}</p>}
    {p&&<form key={p.revision} onSubmit={async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);wait(true);fail("");say("");
      try {await invoke("palace_save_policy",{worldId,id:employee.id,policy:{revision:p.revision,managerId:f.get("manager")||null,
        canReport:f.get("tool")==="on",versionBudget:Number(f.get("budget")),model:f.get("model")??""}});say("Operating policy saved.");tick(n=>n+1)}
      catch(e){fail(errorMessage(e))}finally{wait(false)}
    }}><fieldset disabled={archived||employee.status==="retired"||busy}><legend>Operating policy v{p.revision}</legend>
      <label>Reports to<select name="manager" defaultValue={p.managerId??""}><option value="">Director</option>{employees.filter(e=>e.id!==employee.id&&(e.status==="active"||e.id===p.managerId)).map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
      <label><input type="checkbox" name="tool" defaultChecked={p.canReport}/>Allow local project reports</label>
      <label>Writing model<select name="model" defaultValue={p.model}><option value="">Snapshot only</option>{[...new Set([...models,...cloud,p.model].filter(Boolean))].map(m=><option key={m}>{m}</option>)}</select></label>
      <button type="button" onClick={async()=>{try{const found=await invoke<string[]>("palace_local_models");setModels(found);say(found.length+" installed models found.")}catch(e){fail(errorMessage(e))}}}>Find installed models</button>
      <label>Maximum artifact versions per brief<input name="budget" required type="number" min={1} max={20} defaultValue={p.versionBudget}/></label>
      <button>Save operating policy</button></fieldset></form>}
  </details>
}
