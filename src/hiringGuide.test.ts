import {expect,it} from "vitest";
import {roleCoverage,roles} from "./hiringGuide";
const team=["active","probation","retired","suspended","active"].map((status,i)=>({id:String(i),departmentId:i===4?"other":"d",role:"Project analyst",name:String(i),status,capacity:2}));
it("scopes title matches to living identities in the chosen department and counts only active slots",()=>{
 const res=roleCoverage(team,"d"," ANALYST-project ",()=>1);expect(res.map(x=>[x.id,x.slots])).toEqual([["0",1],["1",0],["3",0]]);
});
it("never suggests availability for missing titles, unrelated jobs or overloaded staff",()=>{
 expect(roleCoverage(team,"d","",()=>0)).toEqual([]);expect(roleCoverage(team,"d","Project manager",()=>0)).toEqual([]);expect(roleCoverage(team,"d","Project analyst",()=>3).every(r=>r.slots===0)).toBe(true);
});
it("provides distinct job proposals with work samples and no tool grants",()=>{expect(new Set(roles.map(r=>r.title)).size).toBe(roles.length);for(const r of roles){expect(r.sample.length).toBeGreaterThan(20);expect(r).not.toHaveProperty("canReport")}});
