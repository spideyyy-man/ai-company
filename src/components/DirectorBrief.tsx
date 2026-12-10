import {useState} from "react";
import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";
export function DirectorBrief({employees,departments,projects,board,apply}:{employees:Employee[];departments:{id:string;name:string}[];projects:{id:string;name:string}[];board:Work[];apply:(title:string,criteria:string,owner:string,project:string)=>void}){
 const [text,write]=useState(""),[team,setTeam]=useState(""),[message,report]=useState("");
 function prepare(){
  const instruction=text.trim(),words=instruction.toLocaleLowerCase();
  const mentioned=departments.filter(d=>words.includes(d.name.toLocaleLowerCase()));
  const department=team||(mentioned.length===1?mentioned[0].id:"");
  const candidates=employees.filter(e=>e.status==="active"&&(!department||e.departmentId===department)).map(e=>{
   const occupied=board.filter(w=>["ready","review","held"].includes(w.state)&&(w.owner===e.id||w.contributor===e.id)).length;
   const score=Number(words.includes(e.name.toLocaleLowerCase()))*10+Number(words.includes(e.role.toLocaleLowerCase()))*5;
   return {e,occupied,score};
  }).filter(c=>c.occupied<c.e.capacity).sort((a,b)=>b.score-a.score||a.occupied-b.occupied||a.e.name.localeCompare(b.e.name));
  if(!instruction||!candidates.length){report(instruction?"No active employee has a free slot in this team.":"Enter an instruction first.");return}
  const project=projects.find(p=>words.includes(p.name.toLocaleLowerCase()))??projects[0];
  if(!project){report("Create a company project first.");return}
  apply(instruction.split(/[\n.!?]/)[0].trim().slice(0,200)||"Project brief",instruction,candidates[0].e.id,project.id);
  report("Prepared for "+candidates[0].e.name+" on "+project.name+". Review the fields and delegate when ready.");
 }
 return <details><summary>Give the director an instruction</summary><label>Instruction<textarea maxLength={1500} value={text} onChange={e=>write(e.target.value)} placeholder="Ask Mira to report the status of First launch."/></label><label>Responsible department<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Suggest from instruction and availability</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><button type="button" onClick={prepare}>Prepare project brief</button>{message&&<p role="status">{message}</p>}</details>
}

