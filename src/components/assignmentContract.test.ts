import {expect,it} from "vitest";
import {blockers,excludedDependencies,handoffText,readContract,unavailableSelections,validateText,type AssignmentDetails} from "./assignmentContract";
import {readyAssignments} from "./executionOptions";

const details:AssignmentDetails={version:1,brief:"Deliver release notes",priority:"high",inputs:"CHANGELOG.md",deliverable:"A Markdown file",dependencies:["a"]};
const row={id:"b",state:"ready",owner:"owner",contributor:"worker",details};
const prerequisite={...row,id:"a",details:null};
it("flags disappeared and newly cyclic draft links without discarding selections",()=>{
  const selected=["gone","a","b"];
  const excluded=excludedDependencies("a",[prerequisite,row]);
  expect(unavailableSelections(selected,[prerequisite,row].filter(w=>!excluded.has(w.id)))).toEqual(selected);
  expect(unavailableSelections(["gone","a"],[prerequisite])).toEqual(["gone"]);
});
it("keeps unresolved links and server-only blockers distinct from lifecycle state",()=>{
  const work={...row,blockedBy:["server","a"],details:{...details,dependencies:["a","missing"]}};
  expect(blockers(work,[prerequisite])).toEqual(["server","a","missing"]);
  expect(readyAssignments([work],"worker")).toEqual([]);
  expect(work.state).toBe("ready");
});
it("preserves legacy assignments and does not fabricate requirements",()=>{
  expect(readyAssignments([prerequisite],"owner")).toEqual([prerequisite]);
  expect(handoffText({title:"Legacy",criteria:""})).toBe("Legacy");
});
it("rejects whitespace-only required fields and counts Unicode scalar values",()=>{
  for(const key of ["title","brief","criteria","deliverable"] as const)expect(validateText(key,"  \n")).not.toBe("");
  expect(validateText("inputs","")).toBe("");
  expect(validateText("title","😀".repeat(200))).toBe("");
  expect(validateText("title","😀".repeat(201))).not.toBe("");
});
it("round-trips a v1 contract, including multiple dependencies and trimmed text",()=>{
  const data=new FormData();
  data.append("title"," Notes ");data.append("criteria"," Links open ");
  for(const k of ["brief","priority","inputs","deliverable"] as const)data.append(k,details[k]);
  data.append("dependency","a");data.append("dependency","c");
  expect(readContract(data)).toEqual({title:"Notes",criteria:"Links open",details:{...details,dependencies:["a","c"]}});
});
it("requires explicit acceptance for every prerequisite and respects backend blockers",()=>{
  for(const state of ["cancelled","review","ready","held"]){
    expect(blockers(row,[{...prerequisite,state}])).toEqual(["a"]);
  }
  const accepted={...prerequisite,state:"accepted"};
  expect(blockers(row,[])).toEqual(["a"]);
  expect(blockers({...row,blockedBy:["a"]},[accepted])).toEqual(["a"]);
  expect(readyAssignments([row,accepted],"worker")).toEqual([row]);
  expect(readyAssignments([row],"owner")).toEqual([]);
  expect(readyAssignments([row,accepted],"other")).toEqual([]);
});
it("excludes direct, transitive and self dependencies, terminating on malformed cycles",()=>{
  const chain=[prerequisite,row,{...row,id:"c",details:{...details,dependencies:["b"]}},{...prerequisite,id:"d"}];
  expect(excludedDependencies("a",chain)).toEqual(new Set(["a","b","c"]));
  expect(excludedDependencies("a",[...chain,{...row,id:"a",details:{...details,dependencies:["c"]}}])).toEqual(new Set(["a","b","c"]));
});
it("includes saved requirements and stage in the manual handoff",()=>{
  const text=handoffText({title:"Release",criteria:"All links open",details},"QA");
  for(const part of ["All links open","QA",details.brief,details.inputs,details.priority,details.deliverable])expect(text).toContain(part);
});
