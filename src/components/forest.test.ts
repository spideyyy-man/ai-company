import {expect,test} from "vitest";
import {grassSites} from "./forest";

test("grass stays off the arrival walk, the paths and the lake",()=>{
  const sites=grassSites(-20,()=>22);
  expect(sites.length).toBeGreaterThan(5000);
  expect(sites.every(([x,z])=>x<21.4&&!(z>6&&Math.abs(x)<=4.2)&&Math.abs(z-4)>=1.3)).toBe(true);
});
