// Run from the repository root against a freshly built debug app.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

import { activePlots, enterProperty, walkHeadquarters } from "./world-journey.mjs";

// Release builds ignore AI_COMPANY_TEST_DIR and run startup migrations immediately.
// Refuse unrelated executables before spawning, even when a global override is set.
const repoExe = path.resolve(import.meta.dirname, "../src-tauri/target/debug/ai-company.exe");
const isolatedExe = path.resolve(process.env.USERPROFILE, "Documents/Codex/ai-company-e2e-target/debug/ai-company.exe");
const exe = process.env.E2E_EXE ? path.resolve(process.env.E2E_EXE) : repoExe;
assert.ok(exe === repoExe || exe === isolatedExe, "Standalone acceptance requires the repository or isolated test debug build.");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ai-company-acceptance-"));
const fixtureDir = path.join(scratch, "db");
const fixtureDb = path.join(fixtureDir, "company.sqlite");
const codexHome = fs.mkdtempSync(path.join(scratch, "codex-"));
let initialPlots, companyIds;
async function captureOffice(page, filename) {
  const clip = await page.locator(".pal-viewport").evaluate(el => {
    el.scrollIntoView({block:"center",behavior:"instant"});
    const rect = el.getBoundingClientRect();
    return {x:rect.x+window.scrollX,y:rect.y+window.scrollY,width:rect.width,height:rect.height,scale:1};
  });
  const session=await page.context().newCDPSession(page);
  try {
    const {data}=await session.send("Page.captureScreenshot",{format:"png",clip,captureBeyondViewport:true});
    fs.writeFileSync(path.join(scratch,filename),Buffer.from(data,"base64"));
  } finally {await session.detach()}
}
async function recordCrossing(page, action) {
  const session = await page.context().newCDPSession(page);
  const frames = [];
  session.on("Page.screencastFrame", event => {
    if (frames.length < 90) frames.push(event.data);
    void session.send("Page.screencastFrameAck", {sessionId:event.sessionId}).catch(()=>{});
  });
  try {
    await session.send("Page.startScreencast", {format:"jpeg",quality:65,maxWidth:850,maxHeight:650,everyNthFrame:1});
    await action();
  } finally {
    await session.send("Page.stopScreencast");
    await session.detach();
  }
  frames.forEach((data,i)=>fs.writeFileSync(path.join(scratch,"crossing-"+String(i).padStart(3,"0")+".jpg"), Buffer.from(data,"base64")));
  console.log("Recorded transition frames:",frames.length);
}
async function visit(check) {
  assert.ok(fs.readFileSync(exe).includes("AI_COMPANY_TEST_DIR"),
    "Refusing a build without the debug-only test directory setting.");
  const portServer = net.createServer();
  portServer.listen(0, "127.0.0.1");
  await once(portServer, "listening");
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));
  const app = spawn(exe, [], { windowsHide: true, env: {
    ...process.env, PROJECT_OS_AUTOMATIC: "0", AI_COMPANY_TEST_DIR: fixtureDir,
    CODEX_HOME: codexHome, CODEX_API_KEY: undefined, OPENAI_API_KEY: undefined,
    CLAUDE_CONFIG_DIR: path.join(scratch, "claude"), WEBVIEW2_USER_DATA_FOLDER: path.join(scratch, "webview"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port
  } });
  let browser;
  try {
    for (let i = 0; i < 100 && !browser; i++) {
      if (app.exitCode !== null) throw Error("Fixture exited: " + app.exitCode);
      try { browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, {timeout: 1000}); }
      catch { await delay(300); }
    }
    assert.ok(browser, "Fixture WebView2 became reachable");
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? await context.waitForEvent("page", {timeout:30000});
    page.setDefaultTimeout(90000);
    await page.getByRole("heading",{name:"AI Company",exact:true}).waitFor();
    assert.ok(fs.existsSync(fixtureDb) && fs.statSync(fixtureDb).size > 0,
      "Isolated database was not initialized. Refusing to modify company records.");
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    // Blocked GLB textures (for example by the CSP) only surface as console errors.
    page.on("console",m=>{ if(m.type()==="error"){ console.log("WebView console:",m.text().slice(0,400)); if(/Couldn't load texture/.test(m.text()))errors.push(m.text()); } });
    await check(page);assert.deepEqual(errors,[],"Unexpected WebView runtime errors");
  } finally {
    await browser?.close();
    if (app.exitCode === null && app.signalCode === null) {
      const exited = once(app, "exit");
      app.kill();
      await exited;
    }
  }
}

await visit(async page=>{
 await page.getByRole("button",{name:"New company",exact:true}).click();
 await page.getByLabel("Company name").fill("Signal Works");
 await page.getByRole("radio",{name:"Product studio",exact:true}).check();
 await page.getByRole("button",{name:"Create company",exact:true}).click();
 await page.getByRole("heading",{name:"Signal Works",exact:true}).waitFor();
 await page.getByRole("button",{name:"Company settings",exact:true}).click();
 await page.getByLabel("New company project").fill("First launch");await page.getByRole("button",{name:"Create project",exact:true}).click();await page.getByRole("button",{name:"Unassign First launch"}).waitFor();
 await page.getByRole("button",{name:"Back to workspace",exact:true}).click();
 const org=page.getByRole("region",{name:"Organisation",exact:true});for(const n of ["UI Design","UX Research","Backend Engineering","Testing & QA"])await org.getByRole("button",{name:"Enter "+n+" · 0 employees",exact:true}).waitFor();await page.waitForFunction(()=>(Number(document.querySelector(".pal-viewport canvas")?.dataset.triangles)>10000 && document.querySelector(".pal-viewport canvas")?.dataset.campusAssets==="true")); const canvas=org.locator(".pal-viewport canvas");
 await walkHeadquarters(page,scratch);
 await canvas.focus();const initial=await canvas.getAttribute("data-position");await page.keyboard.down("w");try {await page.waitForFunction(pos=>document.querySelector(".pal-viewport canvas")?.dataset.position!==pos,initial)}finally{await page.keyboard.up("w")} await org.getByRole("button",{name:"Expand campus"}).click();await org.getByRole("button",{name:"Exit expanded view"}).click();await captureOffice(page,"department-hall.png");console.log("Hall capture:",path.join(scratch,"department-hall.png"));await recordCrossing(page,async()=>{await org.getByRole("button",{name:"Campus map"}).click();await org.getByRole("button",{name:"Lakeside",exact:true}).click();await page.waitForFunction(()=>{const d=document.querySelector(".pal-viewport canvas")?.dataset;return Number(d?.position?.split(",")[0])>17 && d?.travelling==="false"});});await captureOffice(page,"lakeside.png");await org.getByRole("button",{name:/Enter UI Design/}).click();await org.getByText("This room is empty.",{exact:false}).waitFor();await org.getByRole("button",{name:"Back to overlook"}).click();
 await org.getByRole("button",{name:"AI connections",exact:true}).click();await org.getByText(/^Advanced: API keys/).click();await org.getByText("Legacy session keys for the original report workflow",{exact:true}).click();await org.getByRole("button",{name:"Verify and connect"}).waitFor();
 await org.getByLabel("Provider API key").fill("bad");await org.getByRole("button",{name:"Verify and connect"}).click();await org.getByText("Enter a valid provider API key.",{exact:true}).waitFor();assert.equal(await org.getByLabel("Provider API key").inputValue(),"");
 await org.getByText("Device terminal clients",{exact:true}).click();await org.getByLabel(/^AI client/).selectOption("codex");await org.getByRole("button",{name:"Check account",exact:true}).click();await org.getByRole("status").filter({hasText:/CLI installed|CLI not detected/}).waitFor();

 await org.getByRole("button",{name:"Departments",exact:true}).click();await org.getByLabel("Department name",{exact:true}).fill("Operations");await org.getByRole("button",{name:"Create department",exact:true}).click();await org.getByText("Department created.",{exact:true}).waitFor();
 await org.getByRole("button",{name:"People",exact:true}).click();await org.getByRole("button",{name:"Hire employee",exact:true}).click();await org.getByLabel("Employee name",{exact:true}).fill("Mira");await org.getByRole("combobox",{name:/^Department/}).selectOption({label:"Operations"});await org.getByLabel("Job title",{exact:true}).fill("Reviewer");await org.getByRole("button",{name:"Hire on probation"}).click();await org.getByRole("heading",{name:"Mira",exact:true}).waitFor();
 await org.getByRole("button",{name:"3D world",exact:true}).click();await page.waitForFunction(()=>(Number(document.querySelector(".pal-viewport canvas")?.dataset.triangles)>10000 && document.querySelector(".pal-viewport canvas")?.dataset.campusAssets==="true"));await org.getByLabel("View department").selectOption({label:"Operations"});await page.waitForFunction(()=>{const d=document.querySelector(".pal-viewport canvas")?.dataset;return Math.abs(Number(d?.position?.split(",")[0])) > 4 && d?.travelling==="false"});await captureOffice(page,"employee-room.png");console.log("Employee capture:",path.join(scratch,"employee-room.png"));await org.getByRole("button",{name:/Mira.*probation/}).waitFor();
 // At the room doorway the first station sits left of centre. Height-based
 // offsets keep the ray on its monitor when the panel aspect ratio changes.
 const stationCanvas=org.locator(".pal-viewport canvas");
 const rect=await stationCanvas.boundingBox();
 await stationCanvas.click({position:{x:rect.width/2-.578*rect.height,y:.673*rect.height}});
 const inspector=org.locator(".pw-inspector");
 await inspector.getByRole("heading",{name:"Mira",exact:true}).waitFor({timeout:10000});
 await inspector.getByRole("button",{name:"Open employee profile",exact:true}).click();
 console.log("PASS: physical station hit opened Mira's employee card");await org.getByRole("heading",{name:"Mira",exact:true}).waitFor();
 await org.getByRole("button",{name:"Activate employee"}).click();await org.getByLabel("Activation evidence").fill("Reviewed the sample briefing.");await org.getByRole("button",{name:"Confirm active"}).click();await org.getByText("Employment status updated.",{exact:true}).waitFor();
 await org.getByText("Permissions and reporting line",{exact:true}).click();await org.getByLabel("Allow local project reports").check();await org.getByRole("button",{name:"Save operating policy"}).click();await org.getByText("Operating policy saved.",{exact:true}).waitFor();
 await org.getByRole("button",{name:"3D world",exact:true}).click();await org.getByRole("button",{name:"Talk to the director",exact:true}).click();await org.getByText("Give the director an instruction",{exact:true}).click();await org.getByLabel("Instruction",{exact:true}).fill("Mira, report the status of First launch.");await org.getByLabel("Responsible department").selectOption({label:"Operations"});await org.getByRole("button",{name:"Prepare project brief"}).click();assert.match(await org.getByLabel("Brief title").inputValue(),/Mira/);await org.getByLabel("Brief title").fill("Independent company brief");await org.getByLabel("Objective",{exact:true}).fill("Report saved project readiness.");await org.getByLabel("Expected deliverable",{exact:true}).fill("One project status snapshot.");await org.getByLabel("Acceptance criteria").fill("Include the local project status");await org.getByLabel("Accountable owner").selectOption({label:"Mira · Reviewer"});await org.getByRole("button",{name:"Delegate brief"}).click();await org.getByRole("button",{name:"Generate project brief"}).click();await org.getByText(/Artifact v1/).first().waitFor();
 await org.getByRole("button",{name:/Review room/}).click();await org.getByRole("heading",{name:"Delivery history"}).waitFor();await page.waitForFunction(()=>{const d=document.querySelector(".pal-viewport canvas")?.dataset;return Number(d?.position?.split(",")[2]) < -12 && d?.travelling==="false"});await captureOffice(page,"review-room.png");await org.getByRole("button",{name:"Accept",exact:true}).click();await org.getByText("accepted",{exact:true}).first().waitFor();
 await org.getByRole("button",{name:"People",exact:true}).click();await org.getByRole("button",{name:"Hire employee",exact:true}).click();await org.getByLabel("Employee name",{exact:true}).fill("Quinn");await org.getByRole("combobox",{name:/^Department/}).selectOption({label:"Testing & QA"});await org.getByLabel("Job title",{exact:true}).fill("Reviewer");await org.getByRole("button",{name:"Hire on probation"}).click();await org.getByRole("heading",{name:"Quinn",exact:true}).waitFor();
 await org.getByRole("button",{name:"Activate employee"}).click();await org.getByLabel("Activation evidence").fill("Reviewed the sample briefing.");await org.getByRole("button",{name:"Confirm active"}).click();await org.getByText("Employment status updated.",{exact:true}).waitFor();
 await org.getByText("Permissions and reporting line",{exact:true}).click();await org.getByLabel("Allow local project reports").check();await org.getByRole("button",{name:"Save operating policy"}).click();await org.getByText("Operating policy saved.",{exact:true}).waitFor();
 await org.getByRole("button",{name:"Work",exact:true}).click();
 await org.getByText("Plan a multi-department brief",{exact:true}).click();
 await org.getByLabel("Route title").fill("Release readiness");
 await org.getByLabel("Route objective").fill("Check both departments.");
 await org.getByLabel("Route expected deliverable").fill("Both signed-off status snapshots.");
 await org.getByLabel("Route acceptance criteria").fill("Both departments review the saved project.");
 for(const [i,department,employee] of [[1,"Operations","Mira"],[2,"Testing & QA","Quinn"]]){
   await org.getByLabel("Stage "+i+" department").selectOption({label:department});
   await org.getByLabel("Stage "+i+" owner").selectOption({label:employee+" · Reviewer"});
   await org.getByLabel("Stage "+i+" task").fill("Review phase "+i);
 }
 await org.getByRole("button",{name:"Delegate route"}).click();
 const work=org.locator(".pw-assignment").filter({hasText:"Release readiness"});
 for(const stage of [1,2]){
   await work.getByRole("button",{name:"Generate project brief"}).click();
   if(stage===2)await work.getByText(/Incoming handoff/, {exact:false}).first().waitFor();
   await work.getByText("Review each check separately").click();
   await work.getByLabel("Review against criteria").fill("Verified phase "+stage);
   for(const assessment of await work.getByLabel("Assessment").all())await assessment.selectOption("met");
   for(const evidence of await work.getByLabel("Evidence",{exact:true}).all())await evidence.fill("Verified fixture phase "+stage);
   await work.getByRole("button",{name:"Submit review"}).click();
 }
 await work.getByText("accepted",{exact:true}).waitFor();

 // Create a second, empty company using the real registry. Verify both properties,
 // select by canvas hit, and find a real employee by walking the department route.
 await page.getByRole("button",{name:"New company",exact:true}).click();
 await page.getByLabel("Company name",{exact:true}).fill("North Court");
 await page.getByRole("radio",{name:"Empty company",exact:true}).check();
 await page.getByRole("button",{name:"Create company",exact:true}).click();
 await page.getByRole("heading",{name:"North Court",exact:true}).waitFor();
 await page.getByRole("button",{name:"World directory",exact:true}).click();
 const companies=await page.evaluate(()=>window.__TAURI_INTERNALS__.invoke("palace_list_worlds",{archived:false}));
 const signal=companies.find(w=>w.name==="Signal Works").id;
 const court=companies.find(w=>w.name==="North Court").id;
 companyIds=companies.map(w=>w.id);
 initialPlots=await activePlots(page,companyIds);
 await page.locator(".world-atlas").screenshot({path:path.join(scratch,"properties.png")});
 await enterProperty(page,signal,"Signal Works");
 await page.getByRole("button",{name:"Headquarters lobby",exact:true}).click();
 const lobby=page.getByRole("region",{name:"Lobby directory"});
 await lobby.getByRole("button",{name:/Visit Operations/}).click();
 await page.waitForFunction(()=>{
   const d=document.querySelector(".pal-viewport canvas")?.dataset;
   return d?.zone==="department" && d.travelling==="false";
 });
 await captureOffice(page,"operations.png");
 const ops=page.locator(".pal-viewport canvas");
 const bounds=await ops.boundingBox();
 await ops.click({position:{x:bounds.width*.5,y:bounds.height*.45}});
 const desk=page.getByRole("region",{name:"Department desk",exact:true});
 await desk.getByRole("heading",{name:"Operations assignments",exact:true}).waitFor();
 await desk.getByRole("heading",{name:"Release readiness",exact:true}).waitFor();
 await desk.getByRole("heading",{name:"Independent company brief",exact:true}).waitFor();
 const stations=page.getByRole("group",{name:"Employee stations"});
 assert.equal(await stations.getByRole("button",{name:/Quinn/}).count(),0);
 await stations.getByRole("button",{name:/Mira.*Reviewer/}).click();
 await org.getByRole("heading",{name:"Mira",exact:true}).waitFor();
 await page.getByRole("button",{name:"World directory",exact:true}).click();
 assert.deepEqual(await activePlots(page,companyIds),initialPlots);
 await enterProperty(page,court,"North Court");
 await page.getByRole("button",{name:"Headquarters lobby",exact:true}).click();
 await lobby.waitFor();
 assert.equal(await lobby.getByRole("button",{name:/Visit Operations/}).count(),0);
 await page.getByRole("button",{name:"Company settings",exact:true}).click();
 assert.equal(await page.getByRole("button",{name:"Unassign First launch"}).count(),0);
 await page.getByRole("button",{name:"World directory",exact:true}).click();
 await page.getByRole("button",{name:"Signal Works",exact:true}).press("Enter");
 await page.getByRole("heading",{name:"Signal Works",exact:true}).waitFor();
 console.log("PASS: two persisted company properties, scoped lobby and employee, isolated empty campus and keyboard selection");

});
await visit(async page=>{await page.getByRole("heading",{name:"Signal Works",exact:true}).waitFor();
await page.getByRole("button",{name:"Company settings",exact:true}).click();
await page.getByRole("button",{name:"Unassign First launch"}).waitFor();
await page.getByRole("button",{name:"Back to workspace",exact:true}).click();
await page.getByRole("button",{name:"People",exact:true}).click();await page.getByRole("button",{name:/Mira.*Reviewer/}).waitFor();await page.getByRole("button",{name:"Work",exact:true}).click();await page.locator(".pw-assignment").filter({hasText:"Release readiness"}).getByText("accepted",{exact:true}).waitFor();await page.getByText(/Artifact v1/).first().waitFor();
 await page.getByRole("button",{name:"World directory",exact:true}).click();
 assert.deepEqual(await activePlots(page,companyIds),initialPlots,"Same properties after restart");
});
assert.ok(fs.existsSync(fixtureDb));
console.log("PASS: independent launch, create company and project, hire, select employee in 3D, restart and persistence");
