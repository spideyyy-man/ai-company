import {invoke} from '@tauri-apps/api/core';
import {useEffect,useState} from "react";
import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";
export function DirectorBrief({worldId,employees,departments,projects,board,apply,departmentId,plan}:{plan?:(project:string,brief:string)=>void;worldId:string;employees:Employee[];departments:{id:string;name:string}[];projects:{id:string;name:string}[];board:Work[];departmentId?:string;apply:(title:string,criteria:string,owner:string,project:string)=>void}){
 const [text,write]=useState(""),[team,setTeam]=useState(""),[chosenProject,setProject]=useState(""),[message,report]=useState("");
 function prepare(){
  const instruction=text.trim(),words=instruction.toLocaleLowerCase();
  const mentioned=departments.filter(d=>words.includes(d.name.toLocaleLowerCase()));
  if(!departmentId&&!team&&mentioned.length>1){report("Multiple departments match. Select the responsible department.");return}
  const department=departmentId||team||(mentioned.length===1?mentioned[0].id:"");
  const candidates=employees.filter(e=>e.status==="active"&&(!department||e.departmentId===department)).map(e=>{
   const occupied=board.filter(w=>["ready","review","held"].includes(w.state)&&(w.owner===e.id||w.contributor===e.id)).length;
   const score=Number(words.includes(e.name.toLocaleLowerCase()))*10+Number(words.includes(e.role.toLocaleLowerCase()))*5;
   return {e,occupied,score};
  }).filter(c=>c.occupied<c.e.capacity).sort((a,b)=>b.score-a.score||a.occupied-b.occupied||a.e.name.localeCompare(b.e.name));
  if(!instruction||!candidates.length){report(instruction?"No active employee has a free slot in this team.":"Enter an instruction first.");return}
  const matches=projects.filter(p=>words.includes(p.name.toLocaleLowerCase()));
  const project=chosenProject?projects.find(p=>p.id===chosenProject):matches.length===1?matches[0]:projects.length===1?projects[0]:undefined;
  if(!project){report(matches.length>1?"Multiple project names match. Select the project.":"Select a project or mention its name in your instruction.");return}
  apply(instruction.split(/[\n.!?]/)[0].trim().slice(0,200)||"Project brief",instruction,candidates[0].e.id,project.id);
  report("Prepared for "+candidates[0].e.name+" on "+project.name+". Review the fields and delegate when ready.");
 }
 return <details><summary>Give the director an instruction</summary><p>Prepare an editable assignment using local matching. This does not start an agent.</p><label>Instruction<textarea maxLength={1500} value={text} onChange={e=>write(e.target.value)} placeholder="Update the frontend of First launch."/></label><label>Project<select value={chosenProject} onChange={e=>setProject(e.target.value)}><option value="">Match project name in instruction</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{!departmentId&&<label>Responsible department<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Suggest from instruction and availability</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}<button type="button" onClick={prepare}>Prepare project brief</button>{message&&<p role="status">{message}</p>}  {chosenProject?<Conversation key={JSON.stringify([chosenProject,departmentId||team])} worldId={worldId} project={chosenProject} department={departmentId||team} plan={plan} edit={value=>{write(value);report("Review the instruction, then prepare the project brief.")}}/>:<p>Select a project to discuss it with a local model.</p>}
 </details>
}



type Exchange={id:number;model:string;message:string;reply:string};
export function Conversation({worldId,project,department,edit,plan,speaker="Director"}:{speaker?:string;plan?:(project:string,brief:string)=>void;worldId:string;project:string;department:string;edit:(value:string)=>void}){
 const [history,setHistory]=useState<Exchange[]>([]),[models,setModels]=useState<string[]>([]),[model,select]=useState("");
 const [draft,write]=useState(""),[error,report]=useState(""),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 useEffect(()=>{
  let active=true;
  invoke<Exchange[]>("director_history",{worldId,project,department}).then(rows=>{
   if(active){setHistory(rows);setReady(true)}
  }).catch(e=>{if(active)report(String(e))});
  return ()=>{active=false};
 },[worldId,project,department]);
 async function run(){
  setBusy(true);report("");
  try{
   if(!model){
    const names=await invoke<string[]>("palace_local_models");
    setModels(names);select("");
    if(!names.length)report("No local text models found. Check Ollama.");
   }else{
    const rows=await invoke<Exchange[]>("director_turn",{worldId,project,department,message:draft,model,revision:history.at(-1)?.id??0});
    setHistory(rows);write("");
   }
  }catch(e){report(String(e))}
  finally{setBusy(false)}
 }
 return <section aria-label="Project conversation">
  <h4>Discuss the plan</h4>
  <p>Ollama receives your message, recent conversation, company and department instructions, and project name and status on this device. Replies are saved locally until unlinking. No files are read or work started.</p>
  <div role="log" style={{maxHeight:"22rem",overflowY:"auto",overflowWrap:"anywhere"}}>
   {history.map(turn=><article key={turn.id}><strong>You</strong><p>{turn.message}</p><strong>{speaker} · {turn.model}</strong>
    <p style={{whiteSpace:"pre-wrap"}}>{turn.reply}</p>
    <button type="button" onClick={()=>edit(turn.reply.slice(0,1500))}>{turn.reply.length>1500?"Edit first 1,500 characters":"Edit as instruction"}</button>
   {plan&&<button type="button" onClick={()=>plan(project,turn.reply)}>Use in project plan</button>}
   </article>)}
  </div>
  {models.length>0&&<label>On-device model<select disabled={busy} value={model} onChange={e=>select(e.target.value)}><option value="">Select a model</option>{models.map(n=><option key={n}>{n}</option>)}</select></label>}
  <label>Message to {speaker==="Director"?"director":speaker}<textarea disabled={busy} maxLength={1500} value={draft} onChange={e=>write(e.target.value)}/></label>
  <button type="button" disabled={busy||!ready||Boolean(models.length&&(!model||!draft.trim()))} onClick={run}>{busy?"Waiting for Ollama…":models.length?"Send to "+(speaker==="Director"?"local director":speaker):"Find local models"}</button>
  {error&&<p role="alert">{error}</p>}
 </section>
}
