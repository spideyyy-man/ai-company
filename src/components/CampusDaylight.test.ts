import {it,expect} from "vitest";
import {bakeClouds} from "./CampusDaylight";

it("reuses one weather field with clear and cloudy directions",()=>{
  const data=bakeClouds();
  expect(data).toBe(bakeClouds());
  expect(data.length).toBe(512*512*4);
  let clear=0,dense=0;
  for(let i=0;i<data.length;i+=4){
    if(data[i]<.48*255)clear++;
    if(data[i]>.7*255)dense++;
  }
  expect(clear).toBeGreaterThan(512*512*.1);
  expect(dense).toBeGreaterThan(512*512*.01);
});

it("wraps smoothly across both edges and preserves the offset light sample",()=>{
  const data=bakeClouds();
  let discontinuity=0;
  for(let i=0;i<512;i++){
    discontinuity+=Math.abs(data[4*i]-data[4*(511*512+i)]);
    discontinuity+=Math.abs(data[4*i*512]-data[4*(i*512+511)]);
    expect(data[i*4+1]).toBe(data[4*(4*512+(i+508)%512)]);
  }
  expect(discontinuity/1024).toBeLessThan(12);
});
