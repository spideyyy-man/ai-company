import {useState} from "react";
import {ipc as invoke} from "../connectIpc";
import {roles} from "../hiringGuide";
import type {Employee} from "./Workforce";
import type {Run} from "./GiveWork";

const names=["Asha","Ben","Cara","Dev","Elena","Farid","Grace","Hiro","Isla","Jonah","Kavya","Leo","Maya","Noah","Omar","Priya","Quinn","Ravi","Sara","Tomas"];
export function suggestName(taken:string[]){
  const used=new Set(taken.map(n=>n.trim().toLocaleLowerCase()));
  return names.find(n=>!used.has(n.toLocaleLowerCase()))??"Employee "+(taken.length+1);
}
export function profileFor(role:string,department:string){
  const template=roles.find(r=>r.title.toLocaleLowerCase()===role.trim().toLocaleLowerCase());
  return {mission:template?.mission??"Do "+role.trim()+" work for the "+department+" department.",
    instructions:template?.instructions??"Work only on assigned briefs. Separate facts from assumptions and say what you could not check."};
}

// Name, job and team are enough; the full form in People stays available for everything else.
export function QuickHire({worldId,departments,employees,departmentId,busy,run}:{worldId:string;departments:{id:string;name:string}[];employees:Employee[];departmentId?:string;busy:boolean;run:Run}){
  const [dept,setDept]=useState(departmentId??departments[0]?.id??"");
  const [name,setName]=useState(()=>suggestName(employees.map(e=>e.name)));
  const [role,setRole]=useState("Specialist"),[start,setStart]=useState(true);
  if(!departments.length)return <p>Create a department in Departments before hiring.</p>;
  const team=departments.find(d=>d.id===dept)?.name??departments[0].name;
  function hire(e:React.FormEvent){
    e.preventDefault();
    const id=crypto.randomUUID(),hired=name.trim();
    void run(async()=>{
      const person=await invoke<Employee>("palace_save_employee",{worldId,id,revision:0,profile:{name:hired,role:role.trim(),departmentId:dept,capacity:2,...profileFor(role,team)}});
      if(start)await invoke("palace_transition_employee",{worldId,id,revision:person.revision,status:"active",reason:"Started working at hiring."});
    },hired+(start?" joined "+team+" and can take work now.":" joined "+team+" on probation."),()=>setName(suggestName([...employees.map(e=>e.name),hired])));
  }
  return <form className="quick-hire" aria-label="Quick hire" onSubmit={hire}><fieldset disabled={busy}><legend>Hire someone</legend>
    <label>Name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Job<input required maxLength={100} list="quick-hire-roles" value={role} onChange={e=>setRole(e.target.value)}/></label>
    <datalist id="quick-hire-roles">{roles.map(r=><option key={r.title} value={r.title}/>)}</datalist>
    {!departmentId&&<label>Department<select value={dept} onChange={e=>setDept(e.target.value)}>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
    <label className="quick-hire-start"><input type="checkbox" checked={start} onChange={e=>setStart(e.target.checked)}/> Start working now (skip probation)</label>
    <button className="primary-btn">Hire {name.trim()||"this person"}{departmentId?" into "+team:""}</button>
  </fieldset></form>;
}
