import {expect,test} from "vitest";
import {Mesh,PlaneGeometry} from "three";
import {grassSites,slopeSites} from "./forest";

test("grass stays off the arrival walk, the paths and the lake",()=>{
  const sites=grassSites(-20,()=>22);
  expect(sites.length).toBeGreaterThan(5000);
  expect(sites.every(([x,z])=>x<21.4&&!(z>6&&Math.abs(x)<=4.2)&&Math.abs(z-4)>=1.3)).toBe(true);
});

test("slope trees sit on the surface below the rocky tops",()=>{
  const hill=new Mesh(new PlaneGeometry(100,40).translate(0,15,0));
  const sites=slopeSites(hill,200);
  expect(sites.length).toBe(200);
  expect(sites.every(([,,,,y])=>y!>=-1.1&&y!<=21)).toBe(true);
});
