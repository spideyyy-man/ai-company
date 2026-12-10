import {useState} from "react";
import {roles,type RoleProposal} from "../hiringGuide";
export function HiringGuide({apply}:{apply:(p:RoleProposal)=>void}){
 const [index,choose]=useState("");const proposal=roles.find(p=>p.title===index);
 return <details><summary>Start from a role template</summary><p>Choose a starting point for this hire. You can edit the job before saving.</p>
 <label>Role template<select value={index} onChange={e=>choose(e.target.value)}><option value="">Choose a role</option>{roles.map(r=><option key={r.title}>{r.title}</option>)}</select></label>
 {proposal&&<><p><strong>Mission:</strong> {proposal.mission}</p><p><strong>Operating instructions:</strong> {proposal.instructions}</p><p><strong>Suggested probation sample:</strong> {proposal.sample}</p>
 <button type="button" onClick={()=>apply(proposal)}>Use this title, mission and instructions</button><p>This replaces those three draft fields. Name, department and capacity stay as entered. Permissions and probation checks are configured after hiring.</p></>}</details>;
}
