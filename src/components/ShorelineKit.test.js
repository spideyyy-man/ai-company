import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {Box3,Matrix4} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {bankX,createShoreline} from "./ShorelineKit";
import {planHeadquarters} from "../scene/officeLayout";

it("grounds the authored clusters across the bank without entering the walking area",async()=>{
 const bytes=readFileSync(new URL("../../public/palace/shoreline.glb",import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
 const mesh=scene.getObjectByName("ShorelineGranite");
 expect(mesh.isMesh).toBe(true);
 expect(mesh.geometry.attributes.color).toBeDefined();
 mesh.geometry.computeBoundingBox();
 const matrix=new Matrix4(),bounds=new Box3();
 for(const count of [0,1,12,60]){
  const departments=count?[{id:"eng",name:"Engineering"}]:[];
  const {end}=planHeadquarters(departments,new Map([["eng",count]])).floors[0];
  const stones=createShoreline(mesh,end);
  expect(stones.geometry.index.count*stones.count/3).toBeLessThan(16000);
  expect(stones.count).toBe(7);
  for(let i=0;i<stones.count;i++){
   stones.getMatrixAt(i,matrix);
   bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
   const bank=bankX(matrix.elements[14],end);
   expect(bounds.min.x).toBeGreaterThan(20);
   expect(bounds.min.x).toBeLessThan(bank);
   expect(bounds.max.x).toBeGreaterThan(bank);
   expect(bounds.min.y).toBeLessThan(-.08);
   expect(bounds.max.y).toBeGreaterThan(-.025);
  }
  stones.dispose();
 }
 mesh.geometry.dispose();
 mesh.material.dispose();
});
