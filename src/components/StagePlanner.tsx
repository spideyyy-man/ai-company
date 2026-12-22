import {ContractFields,checkedContract} from "./AssignmentContract.tsx";
import {invoke} from "@tauri-apps/api/core";
import type {AssignmentDetails} from "./assignmentContract";
import {Button,Field,useCompanyGuard} from "./CompanyControls";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {Employee} from "./Workforce";
import type {DeskAction,Work} from "./WorkDesk";

interface StageInput {departmentId:string;owner:string;title:string}
function newStage():StageInput{return {departmentId:"",owner:"",title:""}}

interface Plan {
 id:string;revision:number;
 contract:{project:string;title:string;criteria:string;details:AssignmentDetails};
 stages:StageInput[];
}

export function StagePlanner({worldId,proposal,board,departments,employees,projects,busy,act}:{
 worldId:string;
 proposal?:{project:string;brief:string};
 board:Work[];
 departments:{id:string;name:string}[];
 employees:Employee[];
 projects:{id:string;name:string}[];
 busy:boolean;
 act:DeskAction;
}){
 const [stages,update]=useState<StageInput[]>(()=>[newStage(),newStage()]);
 const request=useRef(crypto.randomUUID());
 const panel=useRef<HTMLDetailsElement>(null);
 const [chosen,choose]=useState("");
 const project=projects.some(p=>p.id===chosen)?chosen:projects[0]?.id??"";
 const [saved,setSaved]=useState<Plan|null>(null);
 const [pending,setPending]=useState(false);
 const [loaded,setLoaded]=useState("");
 const [refresh,reload]=useState(0);
 const [dirty,change]=useState(false);
 const [error,report]=useState("");
 const [suggestion,suggest]=useState("");
 const [version,reset]=useState(0);
 const delegated=board.find(w=>w.id===saved?.id);
 useCompanyGuard(dirty,pending);
 useEffect(()=>{
  if(!proposal||!panel.current)return;
  panel.current.open=true;
  panel.current.scrollIntoView({block:"start"});
  if(dirty&&proposal.project!==project){report("Save or discard the current plan before switching projects.");return}
  choose(proposal.project);
  suggest(proposal.brief);
 },[proposal]);
 useEffect(()=>{
  if(!project)return;
  let current=true;
  setLoaded("");report("");setSaved(null);change(false);
  invoke<Plan|null>("project_plan",{worldId,project}).then(plan=>{
   if(!current)return;
   setSaved(plan);update(plan?.stages??[newStage(),newStage()]);
   request.current=crypto.randomUUID();reset(v=>v+1);setLoaded(project);
  }).catch(e=>{if(current)report(String(e))});
  return ()=>{current=false};
 },[worldId,project,refresh]);
 const active=employees.filter(e=>e.status==="active");
 const staffed=departments.filter(d=>active.some(e=>e.departmentId===d.id));
 function edit(index:number,patch:Partial<StageInput>){
  update(rows=>rows.map((s,i)=>i===index?{...s,...patch}:s));
 }
 async function delegate(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget,data=new FormData(form);
  const content=checkedContract(form);
  if(!content)return;
  const contract={project:data.get("project"),...content,owner:stages[0].owner,contributor:null};
  const submitter=(event.nativeEvent as SubmitEvent).submitter;
  if(submitter?.getAttribute("value")==="save"){
   setPending(true);report("");
   try{
    const plan=await invoke<Plan>("save_project_plan",{worldId,revision:saved?.revision??0,contract,stages});
    setSaved(plan);change(false);reset(v=>v+1);
   }catch(e){report(String(e))}finally{setPending(false)}
   return;
  }
  if(saved){
   if(!dirty&&!delegated)void act("delegate_project_plan",{project,revision:saved.revision},"Route delegated.");
   return;
  }
  void act("company_delegate_route",{id:request.current,contract,stages},"Route delegated.",()=>{
   request.current=crypto.randomUUID();change(false);reset(v=>v+1);form.reset();update([newStage(),newStage()]);
  });
 }
 return <details ref={panel}><summary>Plan a multi-department brief</summary>
 {staffed.length<2||!projects.length?<p>Assign a project and activate an employee in each of two departments to plan a route.</p>:
 <form onChange={e=>{if(!e.target.matches('[name="project"],[type="search"]'))change(true)}} className="assignment-editor" aria-label="Department handoffs" onSubmit={delegate}><fieldset disabled={busy||pending}>
 <legend>Department handoffs</legend>
 <Field label="Route project"><select name="project" required value={project} onChange={e=>{
   if(dirty&&!window.confirm("Discard changes to this project plan?"))return;
   choose(e.target.value);suggest("");
 }}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
 {error&&<p role="alert">{error}</p>}
 <Button onClick={()=>{if(!dirty||window.confirm("Discard edits and reload the saved plan?")){suggest("");reload(v=>v+1)}}}>Reload saved plan</Button>
 {loaded===project&&<>
 <p role="status">{saved?"Saved project plan · Revision "+saved.revision:"No saved plan for this project."}{dirty?" · Unsaved edits":""}</p>
 <p>Saving replaces this company’s plan for the project. Unlinking removes the plan. Delegating creates an assignment for review. Each approval forwards the artifact to the next owner.</p>
 {delegated&&<p>Delegated · {delegated.title} · {delegated.state}. Saving changes creates a new plan revision. The assignment stays unchanged.</p>}
 {suggestion&&<div><p>Director proposal</p><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{suggestion}</p>
 <Button onClick={e=>{
   const field=e.currentTarget.form?.elements.namedItem("brief");
   if(field instanceof HTMLTextAreaElement){
    field.value=suggestion;field.setCustomValidity("");change(true);suggest("");field.focus();
   }
 }}>Replace route objective</Button>
 <Button onClick={()=>suggest("")}>Dismiss proposal</Button></div>}
 <ContractFields route key={version} base={saved?{...saved.contract,id:""}:undefined} board={board}/>
 {stages.map((stage,index)=>{
  const number=index+1;
  return <fieldset key={index}><legend>Stage {number}</legend>
   <label>Stage {number} department<select value={stage.departmentId} required onChange={e=>edit(index,{departmentId:e.target.value,owner:""})}>
   <option value="">Choose department</option>{staffed.filter(d=>!stages.some((s,i)=>i!==index&&s.departmentId===d.id)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
   <label>Stage {number} owner<select value={stage.owner} required onChange={e=>edit(index,{owner:e.target.value})}><option value="">Choose employee</option>{active.filter(e=>e.departmentId===stage.departmentId).map(e=><option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}</select></label>
   <label>Stage {number} task<input value={stage.title} onChange={e=>edit(index,{title:e.target.value})} required maxLength={160}/></label>
   {stages.length>2&&<button type="button" onClick={()=>{change(true);update(rows=>rows.filter((_,i)=>i!==index))}}>Remove stage {number}</button>}
  </fieldset>;
 })}
 {stages.length<Math.min(8,staffed.length)&&<button type="button" onClick={()=>{change(true);update(rows=>[...rows,newStage()])}}>Add department stage</button>}
 <div className="company-actions"><Button value="save" type="submit" disabled={!!saved&&!dirty}>Save project plan</Button>
 <Button variant="primary" type="submit" disabled={!!saved&&(dirty||!!delegated)}>Delegate route</Button></div>
 </>}
 </fieldset></form>}
 </details>
}
