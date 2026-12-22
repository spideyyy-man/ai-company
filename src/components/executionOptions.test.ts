import { expect, it } from "vitest";
import { connectedCliGrants, matchesRun, readyAssignments } from "./executionOptions";

it("offers only ready work owned by or assigned to the employee",()=>{
  const owned={owner:"a",contributor:null,state:"ready"};
  const shared={owner:"b",contributor:"a",state:"ready"};
  const board=[owned, shared, {...owned,state:"held"}, {...owned,owner:"b"}];
  expect(readyAssignments(board,"a")).toEqual([owned,shared]);
  expect(readyAssignments(board,"")).toEqual([]);
});

it("limits task execution to connected supported CLI grants",()=>{
  const allowed=[{runtime:"codex",status:"connected"},{runtime:"claude_code",status:"connected"}];
  expect(connectedCliGrants([...allowed,{runtime:"agy",status:"connected"},{runtime:null,status:"connected"},{runtime:"codex",status:"needs_auth"}])).toEqual(allowed);
  expect(connectedCliGrants([])).toEqual([]);
});

it("combines history filters and preserves records with missing associations",()=>{
  const director={employee_id:null,account_id:null,runtime:"codex",status:"failed"};
  const employee={...director,employee_id:"e",account_id:"a"};
  const runs=[director,employee];
  expect(runs.filter(r=>matchesRun(r,{}))).toEqual(runs);
  expect(runs.filter(r=>matchesRun(r,{employee_id:"e",account_id:"a",runtime:"codex",status:"failed"}))).toEqual([employee]);
  expect(runs.filter(r=>matchesRun(r,{account_id:"a",status:"succeeded"}))).toEqual([]);
});
