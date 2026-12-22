import {it,expect} from "vitest";
import {departmentWork,isEngineeringDepartment} from "./departmentWork";

it("recognises Engineering and Backend without matching unrelated words",()=>{
  for(const name of ["Engineering","Software ENGINEERING","Backend","Back-end systems","Back End"]) expect(isEngineeringDepartment(name)).toBe(true);
  for(const name of ["Marketing","Design","Reengineering"]) expect(isEngineeringDepartment(name)).toBe(false);
});

it("includes all scoped handoffs once and separates closed work from open work",()=>{
  const direct={owner:"mine",contributor:"mine",state:"ready"};
  const stage={owner:"other",contributor:null,state:"held",stages:[{departmentId:"eng"}]};
  const done={...direct,state:"accepted"};
  const cancelled={...direct,state:"cancelled"};
  const unrelated={...stage,stages:[{departmentId:"outside"}]};
  const contributor={...unrelated,contributor:"mine"};
  const board=[direct,stage,done,cancelled,unrelated,contributor];
  expect(departmentWork("eng",[{id:"mine"}],board)).toEqual({
    related:[direct,stage,done,cancelled,contributor],
    open:[direct,stage,contributor],
  });
  expect(departmentWork("eng",[],board).open).toEqual([stage]);
  expect(departmentWork("new",[],board).related).toEqual([]);
});
