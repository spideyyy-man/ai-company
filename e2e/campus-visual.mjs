// Offline WebGL checks. Persisted records are exercised separately in standalone.mjs.
import { activePlots, enterProperty, walkHeadquarters, visitEngineering } from "./world-journey.mjs";
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
async function measureWalk(canvas){
 const sample=await canvas.evaluate(async el=>{
  const gl=el.getContext("webgl2");
  const info=gl?.getExtension("WEBGL_debug_renderer_info");
  const times=[];
  while(times.length<25)times.push(await new Promise(resolve=>requestAnimationFrame(resolve)));
  const intervals=times.slice(1).map((end,i)=>end-times[i]).sort((a,b)=>a-b);
  return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):"unknown",
   pixels:[el.width,el.height],drawCalls:el.dataset.drawCalls,triangles:el.dataset.triangles,
   callbackMedianMs:Math.round(intervals[12]),callbackP95Ms:Math.round(intervals[22])};
 });
 console.log("24 frame callback intervals (not GPU render time)",JSON.stringify(sample));
}
const output=fs.mkdtempSync(path.join(os.tmpdir(),"campus-visual-"));
const people=process.argv.includes("--people");
const engineering=process.argv.includes("--engineering")||people;
const distRoot=path.resolve(process.env.CAMPUS_VISUAL_DIST || "dist");
const kits=["shoreline","canopy","station"].filter(k=>fs.existsSync(path.join(distRoot,"palace",k+".glb")));
async function checkKits(canvas) {
 if(!kits.length)return;
 await canvas.evaluate(async (el,expected)=>{
   const until=performance.now()+20000;
   while(expected.some(k=>!(["ready","true"].includes(el.dataset[k])))){
     const state=expected.map(k=>k+"="+el.dataset[k]).join(" ");
     if(performance.now()>until || expected.some(k=>el.dataset[k]==="error"))throw Error("Kit load failed: "+state);
     await new Promise(resolve=>setTimeout(resolve,100));
   }
 },kits);
 console.log("Loaded kits",kits);
}
console.log(output);
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:820}});
 page.setDefaultTimeout(90000);
 await page.route("**/*",async route=>{
  const {origin,pathname:name}=new URL(route.request().url());
  if(origin!=="http://localhost:18083")return route.abort();
  if(name!=="/"&&!["/favicon.ico","/palace/campus-arrival.webp","/palace/heather-carpet.webp","/palace/campus-kit.glb","/palace/headquarters.glb","/palace/sky-kloofendal-48d-2k.hdr","/palace/photo-grass.webp","/palace/photo-paving.webp","/palace/photo-deck.webp","/palace/island-tree.glb","/palace/shore-rocks.glb","/palace/forest-broadleaf.webp","/palace/forest-fir.webp",...kits.map(k=>"/palace/"+k+".glb")].includes(name)&&!/^\/assets\/[\w.-]+$/.test(name)&&!/^\/palace\/people\/avatar-\d\.glb$/.test(name))return route.abort();
  await route.fulfill({path:path.resolve(distRoot,name==="/"?"index.html":name.slice(1))});
 });
 await page.addInitScript(engineering=>{
  const world={id:"test",name:"Visual fixture",revision:1,archived:false,description:"",accent:"#cfac73",created_at:"2026-12-13 00:00:00"};
  const names=engineering?["UI Design","Testing & QA","Backend Engineering","UX Research"]:["Backend Engineering","Testing & QA","UI Design","UX Research"];
  const departments=names.map((name,i)=>({name,id:"dept"+i,archived:false}));
  const employees=[
   ["Mira Shah","API engineer","dept2"],["Lin Roy","Data engineer","dept2"],["Robin Das","Designer","dept0"],
  ].map(([name,role,departmentId],i)=>({id:"employee"+i,name,role,departmentId,status:"active",
   mission:"Maintain "+role+" documentation",instructions:"",capacity:3,revision:1}));
  const board=["Verify API contract","Review typography"].map((title,i)=>({
   id:"brief"+i,project:"release",title,criteria:"Document the review",owner:i?"employee2":"employee0",
   contributor:null,state:"ready",revision:1,reason:"",runs:[],deliveries:[],events:[],
  }));
  const second={...world,id:"test-2",name:"Orchard Works",accent:"#48746b",description:"Second company"};
  const archived={...world,id:"test-3",name:"Archived fixture",archived:true};
  window.__TAURI_INTERNALS__={invoke:async(cmd,args)=>{
   switch(cmd){
    case "get_instructions":return {revision:0,instructions:"",skillText:""};
    case "palace_list_worlds":return args.archived ? [archived] : [world,second];
    case "connectivity_execution_page":return {rows:[],has_more:false};
    case "palace_policy":return {revision:1,managerId:null,canReport:false,versionBudget:1,model:""};
    case "palace_world_projects":return engineering&&args.id===world.id&&!args.available?[{id:"release",name:"Release review"}]:[];
    case "campus_snapshot":
    case "palace_roster":{
     const team=args.worldId===world.id?departments:[{id:"other",name:"Operations",archived:false}];
     const populated=engineering&&args.worldId===world.id;
     const roster={departments:team,employees:populated?employees:[]};
     return cmd==="palace_roster"?roster:args.previous?null:{token:args.worldId,board:populated?board:[],roster};
    }
    default:return [];
   }
  }};
 },engineering);
 const pageErrors=[];
 page.on("pageerror",e=>{console.error("PAGE ERROR",e.stack);pageErrors.push(e.message)});
 page.on("console",m=>{if(m.type()==="error"){console.error(m.text());pageErrors.push(m.text())}});
 await page.goto("http://localhost:18083/");
 if(process.argv.includes("--sky")){
   // The app now opens straight into the first company.
   await page.getByRole("heading",{name:"Visual fixture",exact:true}).waitFor();
   await page.waitForFunction(()=>{
     const d=document.querySelector(".pal-viewport canvas")?.dataset;
     return d?.campusAssets==="true" && d.headquarters==="true" && d.travelling==="false";
   });
   const view=page.locator(".pal-viewport"),canvas=view.locator("canvas");
   const snap=name=>view.screenshot({path:path.join(output,"sky-"+name+".png")});
   await checkKits(canvas);
   await page.waitForFunction(()=>["photo","painted"].includes(document.querySelector(".pal-viewport canvas").dataset.sky));
   console.log("Sky",await canvas.getAttribute("data-sky"));
   await measureWalk(canvas);
   await snap("arrival");
   const look=async(key,axis,target)=>{
     await canvas.focus();
     await page.keyboard.down(key);
     try{await page.waitForFunction(([axis,target])=>Number(document.querySelector(".pal-viewport canvas").dataset.angles.split(",")[axis])>=target,[axis,target])}
     finally{await page.keyboard.up(key)}
   };
   await look("PageUp",0,.34);
   await snap("tilt");
   for(let n=1;n<=4;n++){
     await look("ArrowLeft",1,n*Math.PI/2-.1);
     console.log("Heading",await canvas.getAttribute("data-angles"));
     await snap("turn"+n);
   }
   await page.getByRole("button",{name:"Lakeside terrace",exact:true}).click();
   await page.waitForFunction(()=>{
     const d=document.querySelector(".pal-viewport canvas")?.dataset;
     return d?.travelling==="false"&&Number(d.position.split(",")[0])>17;
   });
   await checkKits(canvas);
   await measureWalk(canvas);
   await snap("lake");
   await canvas.scrollIntoViewIfNeeded();
   const box=await canvas.boundingBox(),cx=box.x+box.width*.5,cy=box.y+box.height*.27;
   await page.mouse.move(cx,cy);
   await page.mouse.down();
   await page.mouse.move(cx,cy+210,{steps:9});
   await page.mouse.up();
   await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas").dataset.angles.split(",")[0])<-.69);
   await snap("shore-contact");
   await page.getByLabel("Camera",{exact:true}).selectOption("overview");
   await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas").dataset.cameraMode==="overview");
   await snap("overview");
   if(people){
     const settle=()=>page.waitForFunction(()=>document.querySelector(".pal-viewport canvas").dataset.travelling==="false");
     await page.getByLabel("Camera",{exact:true}).selectOption("walk");
     await page.getByRole("button",{name:"Talk to the director",exact:true}).click();
     await settle();await page.waitForTimeout(4000);
     await snap("director");
     const give=page.getByRole("region",{name:"Give work"});
     await give.screenshot({path:path.join(output,"give-work.png")});
     assert.ok(await give.getByRole("option",{name:/Mira Shah · head of Backend Engineering/}).count(),"department head offered");
     await page.getByRole("button",{name:"Add department",exact:true}).click();
     const setup=page.getByRole("region",{name:"Add a department"});
     await setup.screenshot({path:path.join(output,"add-department.png")});
     assert.equal(await setup.getByRole("button",{name:/^Backend Engineering/}).count(),0);
     assert.ok(await setup.getByRole("button",{name:/^Marketing with/}).count(),"templates offered");
     await page.getByRole("button",{name:"Headquarters lobby",exact:true}).click();
     await settle();await page.waitForTimeout(3000);
     await snap("lobby");
     await page.getByRole("button",{name:/^Enter Backend Engineering/}).click();
     await settle();await page.waitForTimeout(4000);
     await snap("department");
   }
   assert.deepEqual(pageErrors,[]);
   console.log("PASS: sky rotation, tilt and lake, no console errors");
 }else{
 const ids=["test","test-2"];
 const plots=await activePlots(page,ids);
 const atlas=page.locator(".world-atlas");
 await page.getByRole("button",{name:"Inspect company 1",exact:true}).click();
 await page.getByText(engineering?/4 departments · 3 employees · 1 assigned project · 2 open assignments/:/4 departments · 0 employees · 0 assigned projects · 0 open assignments/).waitFor();
 await page.locator(".world-directory").screenshot({path:path.join(output,"directory.png")});
 await page.setViewportSize({width:520,height:800});
 await page.locator(".world-directory").screenshot({path:path.join(output,"directory-narrow.png")});
 await page.setViewportSize({width:1280,height:820});
 await atlas.screenshot({path:path.join(output,"directory-restored.png")});
 await enterProperty(page,"test-2","Orchard Works");
 await page.getByRole("button",{name:/^Enter Operations/}).waitFor();
 assert.equal(await page.getByRole("button",{name:/^Enter UI Design/}).count(),0);
 await page.getByRole("button",{name:"World directory",exact:true}).click();
 assert.deepEqual(await activePlots(page,ids),plots);
 const search=page.getByLabel("Find a company",{exact:true});
 await search.fill("Visual");
 await page.getByRole("button",{name:"Orchard Works",exact:true}).waitFor({state:"detached"});
 await search.fill("");
 await page.getByRole("button",{name:"Orchard Works",exact:true}).waitFor();
 console.log("PASS: active properties, stable plots, direct raycast, return, search");
 if(engineering){
   await enterProperty(page,"test","Visual fixture");
   await visitEngineering(page,output);
   assert.deepEqual(await activePlots(page,ids),plots);
   assert.deepEqual(pageErrors,[]);
 }else if(process.argv.includes("--directory")){
   assert.deepEqual(pageErrors,[]);
 }else{
 const enterTime=performance.now();
 await page.getByRole("button",{name:"Visual fixture",exact:true}).click();
 const viewport=page.locator(".pal-viewport");
 await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas")?.dataset.triangles)>10000);
 await viewport.scrollIntoViewIfNeeded();
 const canvas=viewport.locator("canvas");
 await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas")?.dataset.campusAssets==="true");
 console.log("Entry to loaded campus (ms)",Math.round(performance.now()-enterTime));
 await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas")?.dataset.headquarters==="true");
 await measureWalk(canvas);
 assert.equal(await page.getByRole("button",{name:/^Enter Operations/}).count(),0);
 await viewport.screenshot({path:path.join(output,"arrival.png")});
 const camera=page.getByLabel("Camera",{exact:true});
 const position=()=>canvas.getAttribute("data-position");
 const start=await position();
 await camera.selectOption("overview");
 await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas")?.dataset.cameraMode==="overview");
 await viewport.screenshot({path:path.join(output,"overview.png")});
 await camera.selectOption("inspect");
 await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas")?.dataset.cameraMode==="inspect");
 const orbitStart=await position(),clipOrbit=await canvas.boundingBox();
 await page.mouse.move(clipOrbit.x+clipOrbit.width*.52,clipOrbit.y+clipOrbit.height*.50);
 await page.mouse.down();
 await page.mouse.move(clipOrbit.x+clipOrbit.width*.68,clipOrbit.y+clipOrbit.height*.48,{steps:12});
 await page.mouse.up();
 await page.waitForFunction(before=>document.querySelector(".pal-viewport canvas")?.dataset.position!==before,orbitStart);
 await page.getByRole("button",{name:"Reset camera",exact:true}).click();
 await camera.selectOption("walk");
 await page.waitForFunction(before=>document.querySelector(".pal-viewport canvas")?.dataset.position===before,start);
 await canvas.focus();
 await page.keyboard.down("ArrowLeft");
 await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas")?.dataset.angles?.split(",")[1])>6.6);
 await page.keyboard.up("ArrowLeft");
 await page.keyboard.down("PageUp");
 await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas")?.dataset.angles?.split(",")[0])>.4);
 await page.keyboard.up("PageUp");
 assert.equal(await position(),start);
 await page.getByRole("button",{name:"Reset camera",exact:true}).click();
 const data=await canvas.evaluate(node=>({...node.dataset}));
 console.log("Campus telemetry",JSON.stringify(data));
 const mapToggle=page.getByRole("button",{name:"Campus map",exact:true});
 await mapToggle.click();
 const map=page.getByRole("group",{name:"Campus destinations",exact:true});
 const marker=map.getByRole("img",{name:"Your walking position"});
 await marker.waitFor();
 const vertical=await marker.evaluate(element=>Number.parseFloat(element.style.top));
 await canvas.focus();
 await page.keyboard.down("w");
 try{
   await page.waitForFunction(before=>Number.parseFloat(document.querySelector(".campus-map-position")?.style.top||"")<before-.4,vertical);
 }finally{await page.keyboard.up("w");}
 await map.screenshot({path:path.join(output,"campus-map.png")});
 const director=await map.getByRole("button",{name:"Director",exact:true}).boundingBox();
 const lobby=await map.getByRole("button",{name:"Lobby",exact:true}).boundingBox();
 assert.ok(director.x+director.width<=lobby.x,"Director label clears the lobby destination");
 await mapToggle.focus();
 await page.keyboard.press("Escape");
 assert.equal(await mapToggle.getAttribute("aria-expanded"),"false");
 await mapToggle.click();
 await map.getByRole("button",{name:"Lakeside",exact:true}).click();
 assert.equal(await mapToggle.getAttribute("aria-expanded"),"false");
 await viewport.scrollIntoViewIfNeeded();
 const clip=await viewport.boundingBox();
 for(let i=0;i<8;i++)await page.screenshot({clip,path:path.join(output,"route-"+i+".png")});
 await page.waitForFunction(()=>document.querySelector(".pal-viewport canvas")?.dataset.travelling==="false");
 await viewport.screenshot({path:path.join(output,"lake.png")});
 const reloadTime=performance.now();
 await page.reload();
 await page.waitForFunction(()=>{
  const d=document.querySelector(".pal-viewport canvas")?.dataset;
  return d?.campusAssets==="true" && d.headquarters==="true";
 });
 console.log("Reload to both Blender kits (ms)",Math.round(performance.now()-reloadTime));
 await page.getByRole("heading",{name:"Visual fixture",exact:true}).waitFor();
 await walkHeadquarters(page,output);
 await mapToggle.click();
 await map.getByRole("button",{name:"Lobby",exact:true}).click();
 await page.waitForFunction(()=>{
   const d=document.querySelector(".pal-viewport canvas")?.dataset;
   return d?.travelling==="false"&&d.zone==="lobby";
 });
 await page.getByRole("region",{name:"Lobby directory"}).getByRole("button",{name:/Visit Backend Engineering/}).click();
 await page.waitForFunction(()=>{
   const d=document.querySelector(".pal-viewport canvas")?.dataset;
   return d?.travelling==="false"&&d.zone==="department";
 });
 await viewport.screenshot({path:path.join(output,"department.png")});
 assert.equal(await page.locator(".pal-viewport canvas").count(),1);
 const box=await canvas.boundingBox();
 await canvas.click({position:{x:box.width*.5,y:box.height*.45}});
 const desk=page.getByRole("region",{name:"Department desk",exact:true});
 await desk.getByRole("heading",{name:"Backend Engineering assignments",exact:true}).waitFor();
 await desk.getByText("No briefs delegated yet.",{exact:true}).waitFor();
 console.log("PASS: engineering board opens scoped work desk");
 assert.deepEqual(pageErrors,[]);
 console.log("PASS: Blender asset, 360-degree walk rotation, pitch, orbit, restored walk pose, reset, moving map marker, Escape dismissal and lakeside route");
 }
}
}finally{await browser.close()}

