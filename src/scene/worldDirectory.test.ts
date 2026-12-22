import { expect, it } from "vitest";
import type { World } from "../components/WorldDetails";
import { directoryPages, planProperties, propertySummary } from "./worldDirectory";

function world(id: string): World {
  return {id, name:"Office " + id, description:"", profile:"", archived:false, revision:1, accent:"#128756", created_at:"2026-12-10 15:00:00"};
}

it("keeps plotted companies stable through reorder, rename, archive and ordinary registry growth", () => {
  const source = ["A","B","C","D"].map(world);
  const initial = planProperties(source);
  const updated = [{...world("0"),created_at:"2026-12-12 15:00:00"}, ...source.reverse().map(row=>({...row,name:"Changed",archived:row.id==="C"}))];
  for(const row of source) expect(planProperties(updated).get(row.id)).toEqual(initial.get(row.id));
  expect(planProperties([{...world("X"),accent:"invalid"}]).get("X")?.accent).toBe("#8e795c");
});

it("keeps active and archived pages separate and search preserves district membership", () => {
  const rows = Array.from({length:35},(_,i)=>world(String(i).padStart(2,"0")));
  rows[2].archived = true;
  rows[31].profile = "Product Studio";
  rows[1].description = "Studio";
  const plan = planProperties(rows);
  expect(new Set([...plan.values()].map(p=>[p.x,p.z].join(","))).size).toBe(35);
  expect(directoryPages(rows,plan,false,"").flat()).toHaveLength(34);
  expect(directoryPages(rows,plan,true,"")).toEqual([[rows[2]]]);
  expect(directoryPages(rows,plan,false," stuDio ")).toEqual([[rows[1]],[rows[31]]]);
  expect(directoryPages([],new Map(),false,"")).toEqual([]);
});

it("matches current campus and assignment count semantics",()=>{
  expect(propertySummary({
    roster:{departments:[{archived:true},{archived:false}],employees:[{status:"retired"},{status:"probation"}]},
    board:[{state:"accepted"},{state:"cancelled"},{state:"review"},{state:"held"}],
  },[{id:"P"}])).toEqual({departments:1,employees:1,assignments:2,projects:1});
});
