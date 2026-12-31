export const roles = [
  {title:"Software engineer",mission:"Build and fix the software in the project folder.",instructions:"Read the existing files first and follow how they are written. Make the smallest change that does the whole job. Check that it works, and say what you could not check.",sample:"Fix one small bug in an existing project without changing anything else, and show how it was checked."},
  {title:"Project analyst",mission:"Give the Director a current project brief from saved project records.",instructions:"Identify the project, summarize its recorded status and task counts, and list missing information. Separate observations from recommendations.",sample:"Summarize a project with one missing estimate. Identify it as unknown."},
  {title:"Delivery reviewer",mission:"Check a project delivery against the Director's acceptance criteria.",instructions:"Read the supplied project snapshot. For each criterion state the evidence or explain why it is missing. Recommend the next review action; the Director makes the acceptance decision.",sample:"Review a brief that makes one unsupported completion claim. Identify that claim and cite the available evidence."},
  {title:"Planning coordinator",mission:"Turn recorded project status into a short planning brief.",instructions:"Distinguish completed work from open work. Propose the next decision, flag assumptions, and never present a suggested owner or date as an existing commitment.",sample:"Read a project snapshot and suggest the next decision without inventing dates or owners."}
] as const;
export type RoleProposal = typeof roles[number];
type Member = {id:string;departmentId:string;role:string;name:string;status:string;capacity:number};
const words=(s:string)=>s.trim().normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
export function roleCoverage(team:Member[],dept:string,role:string,open:(id:string)=>number){
 const title=words(role);if(!title)return [];
 return team.filter(e=>e.departmentId===dept&&e.status!=="retired"&&words(e.role)===title).map(e=>({id:e.id,name:e.name,status:e.status,slots:e.status==="active"?Math.max(0,e.capacity-open(e.id)):0})).sort((a,b)=>b.slots-a.slots||a.name.localeCompare(b.name));
}
