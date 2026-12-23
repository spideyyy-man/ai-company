import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";

type Person=Pick<Employee,"id"|"name"|"role"|"departmentId"|"status"|"capacity">;
const lower=(s:string)=>s.toLocaleLowerCase();
export const openLoad=(id:string,board:Pick<Work,"state"|"owner"|"contributor">[])=>
  board.filter(w=>["ready","review","held"].includes(w.state)&&(w.owner===id||w.contributor===id)).length;

// The chosen head wins; else whoever's title says so; otherwise the first active member speaks for the team.
export function departmentHead<P extends Pick<Person,"id"|"role"|"departmentId"|"status">>(people:P[],departmentId:string,heads:[string,string][]=[]){
  const team=people.filter(p=>p.departmentId===departmentId&&p.status!=="retired");
  const chosen=heads.find(([d])=>d===departmentId)?.[1];
  if(chosen&&team.some(p=>p.id===chosen))return team.find(p=>p.id===chosen);
  const active=team.filter(p=>p.status==="active");
  return active.find(p=>/\b(head|lead|manager|director|chief)\b/i.test(p.role))??active[0]??team[0];
}

// Mentioned names and roles win, then the least-loaded person with a free slot.
export function pickAssignee<P extends Person>(text:string,people:P[],board:Pick<Work,"state"|"owner"|"contributor">[],departmentId?:string){
  const words=lower(text);
  return people.filter(p=>p.status==="active"&&(!departmentId||p.departmentId===departmentId))
    .map(p=>({p,load:openLoad(p.id,board),score:Number(words.includes(lower(p.name)))*10+Number(words.includes(lower(p.role)))*5}))
    .filter(c=>c.load<c.p.capacity)
    .sort((a,b)=>b.score-a.score||a.load-b.load||a.p.name.localeCompare(b.p.name))[0]?.p;
}

export function mentionedDepartment(text:string,departments:{id:string;name:string}[]){
  const words=lower(text),found=departments.filter(d=>words.includes(lower(d.name)));
  return found.length===1?found[0].id:undefined;
}

// A plain instruction becomes a complete assignment contract; "done when" lines become the criteria.
export function quickContract(instruction:string,doneWhen=""){
  const brief=instruction.trim().slice(0,3000);
  const title=(brief.split(/[\n.!?]/)[0].trim()||"New assignment").slice(0,200);
  const criteria=doneWhen.trim().slice(0,1500)||"The result does what was asked: "+title;
  return {title,criteria,details:{version:1 as const,brief,inputs:"",deliverable:("A written result for review that completes: "+title).slice(0,1000),priority:"normal" as const,dependencies:[] as string[]}};
}
