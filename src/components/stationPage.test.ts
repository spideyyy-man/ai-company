import {expect,it} from "vitest";
import {stationPage} from "./stationPage";

const seats=Array.from({length:25},(_,id)=>({id,name:"Taylor",role:id===24?"Lead":"Developer"}));

it("keeps identities across pages, including duplicate names",()=>{
  expect([0,1,2].flatMap(page=>stationPage(seats,"  tAyLor ",page).rows)).toEqual(seats);
  expect(stationPage(seats,"",2).rows[0]).toBe(seats[24]);
});
it("clamps pagination when membership changes or a role is filtered",()=>{
  expect(stationPage(seats.slice(0,17),"",2)).toMatchObject({pages:2,page:1,total:17});
  expect(stationPage(seats,"lead",2)).toEqual({pages:1,page:0,total:1,rows:[seats[24]]});
  expect(stationPage(seats,"sales",2)).toEqual({pages:0,page:0,total:0,rows:[]});
});
