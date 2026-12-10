import {expect,it} from "vitest";
import {planFloor,canWalk} from "./officeLayout";
const deps=Array.from({length:7},(_,i)=>({id:String(i),name:"Department "+i}));
it("keeps every department reachable through its own doorway as the roster grows",()=>{
 const floor=planFloor(deps,new Map([["0",19]]));
 expect(floor.rooms.length).toBe(7);
 for(const r of floor.rooms){
  for(let d=0;d<8;d+=.1)expect(canWalk(d*r.side,r.z,floor.rooms,floor.end)).toBe(true);
  expect(canWalk(3.2*r.side,r.z+2,floor.rooms,floor.end)).toBe(false);
  expect(canWalk(9.5*r.side,r.z,floor.rooms,floor.end)).toBe(false);
 }
});
it("keeps reception and review accessible in an empty company",()=>{
 const floor=planFloor([],new Map());
 expect(canWalk(0,5.4,[],floor.end)).toBe(true);
 expect(canWalk(0,floor.end+2,[],floor.end)).toBe(true);
 expect(canWalk(0,floor.end-1,[],floor.end)).toBe(false);
});
