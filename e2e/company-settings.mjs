// Production assets with an isolated IPC fixture, or --desktop for two real WebView2/SQLite launches.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const desktop=process.argv.includes("--desktop");
const output=fs.mkdtempSync(path.join(os.tmpdir(),"settings-acceptance-"));
console.log("Captures",output);
const invoke=(page,cmd,args)=>page.evaluate(({cmd,args})=>window.__TAURI_INTERNALS__.invoke(cmd,args),{cmd,args});
const worlds=page=>invoke(page,"palace_list_worlds",{archived:false});

function offlineRegistry(){
 const history=[];
 window.__TAURI_INTERNALS__={invoke:async (cmd,args)=>{
   const prior=history[0];
   switch(cmd){
    // An archived company exists, so the app shows the create form instead of making a starter company.
    case "palace_list_worlds": return args.archived?[{id:"old",name:"Old company",description:"",profile:"",accent:"#888888",archived:true,revision:2,created_at:"2026-12-01 00:00:00"}]:prior?[prior]:[];
    case "palace_create_world":{
      if(prior)throw Error("Unexpected duplicate create");
      const {id,name,description}=args;
      const row={id,name,description,profile:"",accent:"#ccaa55",archived:false,revision:1,created_at:"2026-12-13 00:00:00"};
      history.unshift(row);
      return row;
    }
    case "palace_world_history":return [...history];
    case "palace_world_projects":return [];
    case "get_instructions":return {revision:0,instructions:"",skillText:""};
    case "palace_configure_world":{
      if(args.id!==prior.id)throw Error("Wrong company");
      if(args.revision!==prior.revision)throw "This world has changed. Reopen it to see its latest version.";
      if(window.failSave){window.failSave=false;throw "World registry unavailable.";}
      if(window.holdSave)await new Promise(resolve=>{window.finishSave=resolve});
      const next={...prior,...args.config,revision:prior.revision+1};
      history.unshift(next);
      return next;
    }
    case "campus_snapshot":return args.previous?null:{token:"1",roster:{employees:[],departments:[]},board:[]};
    default: return [];
   }
 }};
}
async function capture(page,name){
 if(desktop){
   // WebView2 cannot reliably resize a native window for fullPage screenshots.
   const session=await page.context().newCDPSession(page);
   try{
     const {data}=await session.send("Page.captureScreenshot",{format:"png"});
     fs.writeFileSync(path.join(output,name+".png"),Buffer.from(data,"base64"));
   }finally{await session.detach()}
 }else await page.screenshot({path:path.join(output,name+".png"),fullPage:true,timeout:45000});
 const issues=await page.evaluate(()=>{
   const width=document.documentElement.clientWidth;
   const problems=[];
   if(document.documentElement.scrollWidth>width+1)problems.push("document "+document.documentElement.scrollWidth+" > "+width);
   for(const el of document.querySelectorAll("input,select,textarea,button,summary")){
     const rect=el.getBoundingClientRect();
     // Closed <details> keep layout boxes but are not rendered; checkVisibility skips them.
     if(!rect.width||!rect.height||!el.checkVisibility())continue;
     const label=el.getAttribute("aria-label")||el.labels?.[0]?.innerText||el.innerText||el.getAttribute("aria-labelledby");
     if(!label?.trim())problems.push("Missing accessible label: "+el.outerHTML.slice(0,90));
     if(rect.right>width+1||rect.left< -1)problems.push("Overflow: "+label?.slice(0,50));
   }
   return problems;
 });
 assert.deepEqual(issues,[],name);
 assert.equal(await page.getByRole("main").count(),1);
 assert.equal(await page.getByRole("heading",{level:1}).count(),1);
}
async function journey(page,label){
 const btn=name=>page.getByRole("button",{name,exact:true});
 const field=name=>page.getByLabel(name,{exact:true});
 const heading=name=>page.getByRole("heading",{name,exact:true});
 const snap=name=>capture(page,label+"-"+name);
 page.setDefaultTimeout(desktop?45000:18000);
 const company=field("Company name");
 await company.waitFor();
 await company.fill("   ");
 assert.ok(await btn("Create company").isDisabled()||!await company.evaluate(e=>e.validity.valid),"Blank names blocked");
 const original=label==="320"?"Z".repeat(100):"Vector Works";
 await company.fill("X".repeat(101));
 assert.ok(await btn("Create company").isDisabled());
 await company.fill(original);
 await field("Description").fill("Engineering and design");
 await page.getByRole("radio",{name:"Empty company",exact:true}).check();
 await page.keyboard.press("Tab");
 assert.ok(await page.evaluate(()=>document.activeElement.matches(":focus-visible")&&getComputedStyle(document.activeElement).outlineStyle!=="none"),"Visible keyboard focus");
 await snap("create");
 await btn("Create company").press("Enter");
 await heading(original).waitFor();
 const [row]=await worlds(page);
 assert.equal(row.name,original);
 assert.equal(row.description,"Engineering and design");
 await btn("Company settings").press("Enter");
 await btn("Edit company").waitFor();
 assert.ok(await heading("Company settings").evaluate(el=>el===document.activeElement));
 await snap("company");
 const project=field("New company project");
 await project.fill("Unfinished project");
 assert.ok(await btn("Archive company").isDisabled());
 await btn("World directory").click();
 await btn("Keep editing").click();
 assert.equal(await project.inputValue(),"Unfinished project");
 await project.fill("");
 await btn("Edit company").press("Enter");
 const name=field("Company name");
 await name.fill("   ");
 assert.equal(await name.getAttribute("aria-invalid"),"true");
 const save=btn("Save changes");
 assert.ok(await save.isDisabled());
 assert.equal((await worlds(page))[0].revision,row.revision);
 await name.fill("Draft company");
 await btn("Cancel").press("Enter");
 await btn("Keep editing").press("Enter");
 assert.equal(await name.inputValue(),"Draft company");
 await btn("Cancel").click();
 await btn("Discard changes").click();
 await btn("Edit company").press("Enter");
 assert.equal(await name.inputValue(),original);
 await name.fill("Harbour Studio");
 const accent=field("Accent hex");
 await accent.fill("#123");
 assert.ok(await save.isDisabled());
 assert.equal(await accent.getAttribute("aria-invalid"),"true");
 await accent.fill("#2846C5");
 await btn("World directory").click();
 const dialog=page.getByRole("dialog",{name:"Discard unsaved changes?"});
 await dialog.waitFor();
 assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
 await page.keyboard.press("Tab");
 assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
 await page.keyboard.press("Escape");
 await dialog.waitFor({state:"hidden"});
 await btn("World directory").click();
 await btn("Keep editing").press("Enter");
 assert.equal(await name.inputValue(),"Harbour Studio");
 await snap("edit");
 if(!desktop){
   await page.evaluate(()=>{window.failSave=true});
   await save.click();
   await page.getByRole("alert").first().waitFor();
   assert.equal(await name.inputValue(),"Harbour Studio");
 }
 const remote=await invoke(page,"palace_configure_world",{
   id:row.id,revision:row.revision,config:{name:"Other edit",description:row.description,accent:row.accent,profile:"Second editor"},
 });
 await save.click();
 await btn("Reload latest").waitFor();
 assert.equal((await worlds(page))[0].name,"Other edit");
 await btn("Reload latest").click();
 await btn("Keep my edits").waitFor();
 await snap("conflict");
 await btn("Keep my edits").click();
 assert.equal(await name.inputValue(),"Harbour Studio");
 if(!desktop)await page.evaluate(()=>{window.holdSave=true});
 await save.press("Enter");
 if(!desktop){
   await page.waitForFunction(()=>!!window.finishSave);
   assert.ok(await page.locator('form button[type="submit"]:disabled,form fieldset:disabled').count()>0,"Save is pending");
   await btn("World directory").click();
   await page.getByRole("dialog",{name:"Save in progress"}).waitFor();
   await btn("Stay here").click();
   await page.evaluate(()=>window.finishSave());
 }
 await heading("Harbour Studio").waitFor();
 const [updated]=await worlds(page);
 assert.equal(updated.revision,remote.revision+1);
 assert.equal(updated.name,"Harbour Studio");
 assert.equal(updated.profile,"Second editor","Untouched fields retain newer edits");
 assert.equal(updated.accent,"#2846c5");
 await btn("New company").press("Enter");
 await company.fill("Discard this");
 await snap("another");
 await btn("Cancel").click();
 await btn("Discard changes").click();
 await heading("Harbour Studio").waitFor();
 assert.equal((await worlds(page)).length,1);
 await btn("Company settings").click();
 await btn("Edit company").waitFor();
 await snap("saved");
 console.log("PASS",label,"create, validation, cancel, guarded navigation, conflict recovery and save");
}
if(desktop){
 const {visit}=await import("./desktopFixture.mjs");
 await visit(page=>journey(page,"desktop"));
 // Allow WebView2 to release the shared test profile and its previous CDP port.
 await new Promise(resolve=>setTimeout(resolve,2000));
 await visit(async page=>{
   await page.getByRole("heading",{name:"Harbour Studio",exact:true}).waitFor();
   const [row]=await worlds(page);
   assert.equal(row.revision,3);
   assert.deepEqual((await invoke(page,"palace_world_history",{id:row.id})).map(r=>r.name),["Harbour Studio","Other edit","Vector Works"]);
   console.log("PASS: isolated desktop restart and revision history");
 });
}else{
 const browser=await chromium.launch({channel:"msedge",headless:true,args:["--disable-webgl"]});
 try{
   for(const width of [1366,390,320,768]){
     const page=await browser.newPage({viewport:{width,height:860},reducedMotion:"reduce"});
     const errors=[];
     page.on("pageerror",e=>errors.push(e.message));
     await page.route("**/*",route=>{
       const {origin,pathname}=new URL(route.request().url());
       if(origin!=="http://localhost:18083"||!/^\/(?:assets\/[\w.-]+|favicon\.ico|palace\/campus-arrival\.webp)?$/.test(pathname))return route.abort();
       return route.fulfill({path:path.resolve("dist",pathname==="/"?"index.html":pathname.slice(1))});
     });
     await page.addInitScript(offlineRegistry);
     await page.goto("http://localhost:18083/");
     try{
       await journey(page,String(width));
       assert.deepEqual(errors,[]);
     }catch(error){
       console.log((await page.locator("body").ariaSnapshot()).slice(-3500),errors);
       await page.screenshot({path:path.join(output,"failure.png"),fullPage:true});
       throw error;
     }finally{await page.close()}
   }
 }finally{await browser.close()}
}
