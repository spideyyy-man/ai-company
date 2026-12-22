import {expect,it} from "vitest";
import {employeeAssignments,rememberOrigin,backLabel,type Destination} from "./assignmentLinks";
import type {Work} from "./WorkDesk";

const example:Work={id:"one",project:"p",owner:"a",contributor:"b",state:"ready",criteria:"c",title:"First",
  revision:1,reason:"",deliveries:[],events:[],runs:[],
  stages:[{departmentId:"dept",owner:"c",position:2,state:"waiting",title:"Check"}]};

it("finds scoped owner, contributor and stage links without duplicates",()=>{
  const board=[example,{...example,id:"two",owner:"c",state:"accepted"}];
  expect(employeeAssignments(board,"c").map(x=>x.role)).toEqual(["Stage owner","Owner"]);
  expect(employeeAssignments(board,"a").map(x=>x.work.id)).toEqual(["one"]);
  expect(employeeAssignments(board,"b")).toHaveLength(2);
  expect(employeeAssignments(board,"d")).toEqual([]);
  expect(employeeAssignments(board,"")).toEqual([]);
});
it("retains a bounded path and distinguishes deep links from list routes",()=>{
  let path:Destination[]=[];
  for(let i=0;i<32;i++)path=rememberOrigin(path,{kind:"runs",runId:String(i)});
  expect(path).toHaveLength(20);
  expect(path[19]).toEqual({kind:"runs",runId:"31"});
  expect(backLabel(path[19])).toBe("Back to run");
  expect(backLabel({kind:"work",workId:"one"})).toBe("Back to assignment");
  expect(backLabel({kind:"employee",employeeId:"c",fromHall:true})).toBe("Back to employee");
});
