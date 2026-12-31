import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";

type Person=Pick<Employee,"id"|"name"|"role"|"departmentId"|"status"|"capacity">;
export const openLoad=(id:string,board:Pick<Work,"state"|"owner"|"contributor">[])=>
  board.filter(w=>["ready","review"].includes(w.state)&&(w.owner===id||w.contributor===id)).length;
// Whole words only, so "Redesign" does not mean the Design team and "benefits" does not mean Ben.
const mentions=(text:string,phrase:string)=>!!phrase.trim()&&new RegExp("(?<![\\p{L}\\p{N}])"+phrase.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![\\p{L}\\p{N}])","iu").test(text);
// Cut by characters, never through the middle of an emoji.
const clip=(s:string,max:number)=>Array.from(s).slice(0,max).join("");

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
  return people.filter(p=>p.status==="active"&&(!departmentId||p.departmentId===departmentId))
    .map(p=>({p,load:openLoad(p.id,board),score:Number(mentions(text,p.name))*10+Number(mentions(text,p.role))*5}))
    .filter(c=>c.load<c.p.capacity)
    .sort((a,b)=>b.score-a.score||a.load-b.load||a.p.name.localeCompare(b.p.name))[0]?.p;
}

export function mentionedDepartment(text:string,departments:{id:string;name:string}[]){
  const found=departments.filter(d=>mentions(text,d.name));
  return found.length===1?found[0].id:undefined;
}

// A plain instruction becomes a complete assignment contract; "done when" lines become the criteria.
export function quickContract(instruction:string,doneWhen=""){
  const brief=clip(instruction.trim(),3000);
  const title=(brief.split(/\n|[.!?](?=\s|$)/)[0].trim()||"New assignment");
  const short=clip(title,200);
  const criteria=clip(doneWhen.trim(),1500)||"The result does what was asked: "+short;
  return {title:short,criteria,details:{version:1 as const,brief,inputs:"",deliverable:clip("A written result for review that completes: "+short,1000),priority:"normal" as const,dependencies:[] as string[]}};
}
