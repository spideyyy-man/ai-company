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

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ai-company-acceptance-"));
const exe = path.resolve(process.env.E2E_EXE || "src-tauri/target/debug/ai-company.exe");
const worldName = "Design studio";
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
async function visit(check) {
  const portServer = net.createServer();
  portServer.listen(0, "127.0.0.1");
  await once(portServer, "listening");
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));
  const app = spawn(exe, [], { windowsHide: true, env: {
    ...process.env, PROJECT_OS_AUTOMATIC: "0", AI_COMPANY_TEST_DIR: path.join(scratch, "db"),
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
    const page = browser.contexts()[0].pages()[0];page.setDefaultTimeout(90000);
    await page.getByRole("heading",{name:"AI Company",exact:true}).waitFor();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{ if(m.type()==="error") console.log("WebView console:",m.text().slice(0,400)) });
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
 await page.getByLabel("Company name").fill("Signal Works");
 await page.getByRole("button",{name:"Create company",exact:true}).click();
 await page.getByRole("heading",{name:"Signal Works",exact:true}).waitFor();
 await page.getByLabel("New company project").fill("First launch");await page.getByRole("button",{name:"Create project",exact:true}).click();await page.getByRole("button",{name:"Unassign First launch"}).waitFor();
 const org=page.getByRole("region",{name:"Organisation",exact:true});for(const n of ["UI Design","UX Research","Backend Engineering","Testing & QA"])await org.getByRole("button",{name:"Enter "+n+" · 0 employees",exact:true}).waitFor();await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas")?.dataset.triangles)>10000); const canvas=org.locator(".pal-viewport canvas");await canvas.focus();const initial=await canvas.getAttribute("data-position");await page.keyboard.down("w");try {await page.waitForFunction(pos=>document.querySelector(".pal-viewport canvas")?.dataset.position!==pos,initial)}finally{await page.keyboard.up("w")} await org.getByRole("button",{name:"Expand office"}).click();await org.getByRole("button",{name:"Exit expanded view"}).click();await captureOffice(page,"department-hall.png");console.log("Hall capture:",path.join(scratch,"department-hall.png"));await org.getByRole("button",{name:/Enter UI Design/}).click();await org.getByText("This room is empty.",{exact:false}).waitFor();await org.getByRole("button",{name:"Back to company hall"}).click();
 await org.getByRole("button",{name:"AI connections",exact:true}).click();await org.getByRole("button",{name:"Verify and connect"}).waitFor();
 await org.getByLabel("Provider API key").fill("bad");await org.getByRole("button",{name:"Verify and connect"}).click();await org.getByText("Enter a valid provider API key.",{exact:true}).waitFor();assert.equal(await org.getByLabel("Provider API key").inputValue(),"");
 await org.getByRole("button",{name:"Check Codex sign-in"}).click();await org.getByRole("status").filter({hasText:/authenticated session|desktop Codex CLI was not found|Codex status check timed out|Could not start the Codex status/}).waitFor();

 await org.getByRole("button",{name:"Departments",exact:true}).click();await org.getByLabel("Department name",{exact:true}).fill("Operations");await org.getByRole("button",{name:"Create department",exact:true}).click();await org.getByText("Department created.",{exact:true}).waitFor();
 await org.getByRole("button",{name:"People",exact:true}).click();await org.getByRole("button",{name:"Hire employee",exact:true}).click();await org.getByLabel("Employee name",{exact:true}).fill("Mira");await org.getByRole("combobox",{name:/^Department/}).selectOption({label:"Operations"});await org.getByLabel("Job title",{exact:true}).fill("Reviewer");await org.getByRole("button",{name:"Hire on probation"}).click();await org.getByRole("heading",{name:"Mira",exact:true}).waitFor();
 await org.getByRole("button",{name:"3D hall",exact:true}).click();await page.waitForFunction(()=>Number(document.querySelector(".pal-viewport canvas")?.dataset.triangles)>10000);await org.getByLabel("View department").selectOption({label:"Operations"});await page.waitForFunction(()=>{const d=document.querySelector(".pal-viewport canvas")?.dataset;return Math.abs(Number(d?.position?.split(",")[0])) > 4 && d?.travelling==="false"});await captureOffice(page,"employee-room.png");console.log("Employee capture:",path.join(scratch,"employee-room.png"));await org.getByRole("button",{name:/Mira.*probation/}).click();await org.getByRole("heading",{name:"Mira",exact:true}).waitFor();
 await org.getByRole("button",{name:"Activate employee"}).click();await org.getByLabel("Activation evidence").fill("Reviewed the sample briefing.");await org.getByRole("button",{name:"Confirm active"}).click();await org.getByText("Employment status updated.",{exact:true}).waitFor();
 await org.getByText("Permissions and reporting line",{exact:true}).click();await org.getByLabel("Allow local project reports").check();await org.getByRole("button",{name:"Save operating policy"}).click();await org.getByText("Operating policy saved.",{exact:true}).waitFor();
 await org.getByRole("button",{name:"3D hall",exact:true}).click();await org.getByRole("button",{name:/Director.*desk/}).click();await org.getByText("Give the director an instruction",{exact:true}).click();await org.getByLabel("Instruction",{exact:true}).fill("Mira, report the status of First launch.");await org.getByLabel("Responsible department").selectOption({label:"Operations"});await org.getByRole("button",{name:"Prepare project brief"}).click();assert.match(await org.getByLabel("Brief title").inputValue(),/Mira/);await org.getByLabel("Brief title").fill("Independent company brief");await org.getByLabel("Acceptance criteria").fill("Include the local project status");await org.getByLabel("Accountable owner").selectOption({label:"Mira · Reviewer"});await org.getByRole("button",{name:"Delegate brief"}).click();await org.getByRole("button",{name:"Generate project brief"}).click();await org.getByText(/Artifact v1/).waitFor();
 await org.getByRole("button",{name:/Review room/}).click();await org.getByRole("heading",{name:"Delivery history"}).waitFor();await page.waitForFunction(()=>{const d=document.querySelector(".pal-viewport canvas")?.dataset;return Number(d?.position?.split(",")[2]) < -12 && d?.travelling==="false"});await captureOffice(page,"review-room.png");await org.getByLabel("Review against criteria").fill("Project status and counts checked.");await org.getByRole("button",{name:"Submit review"}).click();await org.getByText("accepted",{exact:true}).waitFor();
});
await visit(async page=>{await page.getByRole("button",{name:"Signal Works",exact:true}).click();await page.getByRole("button",{name:"Unassign First launch"}).waitFor();await page.getByRole("button",{name:"People",exact:true}).click();await page.getByRole("button",{name:/Mira.*Reviewer/}).waitFor();await page.getByRole("button",{name:"Work desk",exact:true}).click();await page.getByText("accepted",{exact:true}).waitFor();await page.getByText(/Artifact v1/).waitFor();});
assert.ok(fs.existsSync(path.join(scratch,"db","company.sqlite")));
console.log("PASS: independent launch, create company and project, hire, select employee in 3D, restart and persistence");
