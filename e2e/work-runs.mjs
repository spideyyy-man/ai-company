// Disposable Tauri desktop integration. Real company, employee, project and brief
// commands; only run records are fixtures. No CLI or provider invocation.
import assert from "node:assert/strict";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";
import {visit,scratch, openCompany} from "./desktopFixture.mjs";

const invoke=(page,command,args)=>page.evaluate(({command,args})=>
  window.__TAURI_INTERNALS__.invoke(command,args),{command,args});
const uid=()=>crypto.randomUUID();
const title="Review release notes";
const employee="Mira Alcott";
const button=(root,name)=>root.getByRole("button",{name,exact:true});
const region=(root,name)=>root.getByRole("region",{name,exact:true});
const heading=(root,name)=>root.getByRole("heading",{name,exact:true});
const capture=async(page,name)=>{
  const session=await page.context().newCDPSession(page);
  try{
    const {data}=await session.send("Page.captureScreenshot",{format:"png"});
    const file=path.join(scratch,name+".png");
    (await import("node:fs")).writeFileSync(file,Buffer.from(data,"base64"));
    console.log("Capture",file);
  }finally{await session.detach()}
};
async function setup(page,name,worker,task){
 const call=(cmd,args)=>invoke(page,cmd,args);
 const worldId=uid(),employeeId=uid(),workId=uid();
 await call("palace_create_world",{id:worldId,name,description:"Desktop evidence",template:"operations"});
 const accountId=await call("connectivity_create_cli_account",{worldId,label:name+" profile",runtime:"codex"});
 const {departments}=await call("palace_roster",{worldId});
 const {revision}=await call("palace_save_employee",{worldId,id:employeeId,revision:0,profile:{
   name:worker,role:"Review lead",mission:"Check release notes",instructions:"Check for omissions",capacity:4,departmentId:departments[0].id
 }});
 await call("palace_transition_employee",{worldId,id:employeeId,revision,status:"active",reason:"Fixture onboarding complete."});
 const project=await call("company_create_project",{worldId,name:name+" project"});
 await call("palace_delegate",{worldId,id:workId,contract:{
  title:task,criteria:"List missing changes",owner:employeeId,project,contributor:null
 }});
 return {worldId,accountId,employeeId,workId};
}

function seed(db,company,other){
 db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
 try{
  const insert=db.prepare(`INSERT INTO connectivity_executions(id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,started_at,finished_at,output,output_bytes)
    VALUES(?,?,?,?,?,'codex',?,'read_only',?,?,?,?,?)`);
  function add({worldId,accountId,employeeId,workId},id,start,status="succeeded"){
    const output="Evidence for "+id;
    insert.run(id,worldId,accountId,employeeId,workId,scratch,status,start,status==="running"?null:start+9,output,Buffer.byteLength(output));
  }
  // Ties straddling more than one page must neither disappear nor reappear.
  for(let i=0;i<105;i++)add(company,"attempt-"+String(i).padStart(3,"0"),1700000000);
  add(company,"current-run",Math.floor(Date.now()/1000)-4,"running");
  add(other,"different-company",1700000000);
  db.exec("COMMIT");
 }catch(error){db.exec("ROLLBACK");throw error}
}
let company,other;
await visit(async page=>{
 company=await setup(page,"Bluebird",employee,title);
 other=await setup(page,"Copper Lane","Lin Emery","Separate work");
 console.log("PASS: two isolated companies, active employees and delegated work");
});
async function verifyPages(page, finished=false){
 const lookup=(worldId,query)=>invoke(page,"connectivity_execution_page",{worldId,query});
 const {worldId,workId,employeeId}=company;
 const records=[];
 let before;
 do{
  const {rows,has_more}=await lookup(worldId,{workId,employeeId,limit:25,before});
  assert.ok(rows.length<=25&&rows.length>0);
  assert.ok(rows.every(r=>r.employee_id===employeeId&&r.work_id===workId&&r.work_title===title&&!r.output&&!r.error));
  records.push(...rows.map(r=>r.id));
  assert.ok(records.length<=106);
  const last=rows.at(-1);
  before=has_more?{startedAt:last.started_at,id:last.id}:null;
 }while(before);
 assert.equal(records[0],"current-run");
 assert.equal(records.at(-1),"attempt-000");
 const projected=await lookup(worldId,{status:"succeeded",workId,limit:100});
 assert.equal(projected.rows.length,100);
 assert.ok(projected.has_more);
 assert.equal(projected.rows[0].id,finished?"current-run":"attempt-104");
 assert.ok(projected.rows.every(item=>item.owner_name===employee&&item.employee_name===employee&&item.account_label==="Bluebird profile"));
 assert.equal(records.length,106);
 assert.equal(new Set(records).size,106);
 assert.equal((await lookup(other.worldId,{limit:25,runId:"current-run"})).rows.length,0);
 assert.equal((await lookup(worldId,{limit:25,runId:"different-company"})).rows.length,0);
 assert.deepEqual((await lookup(other.worldId,{limit:25})).rows.map(r=>r.id),["different-company"]);
 console.log("PASS: 106 scoped attempts in five pages, tied timestamps, no duplicates or cross-company reads");
}

async function compact(page, subject, name){
 const devtools=await page.context().newCDPSession(page);
 try{
   await devtools.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
   await page.waitForFunction(()=>innerWidth===390);
   await subject.evaluate(e=>e.scrollIntoView({block:"start"}));
   const issues=await page.evaluate(()=>{
     const width=document.documentElement.clientWidth;
     const errors=[];
     if(document.documentElement.scrollWidth>width+1)errors.push("page width="+document.documentElement.scrollWidth);
     for(const el of document.querySelectorAll("button,input,select,textarea,summary")){
       const rect=el.getBoundingClientRect();
       if(rect.width && (rect.left< -1||rect.right>width+1))errors.push([el.tagName,el.innerText.slice(0,40)]);
     }
     return errors;
   });
   await capture(page,name+"-390");
   assert.deepEqual(issues,[],"narrow "+name);
 }finally{
   await devtools.send("Emulation.clearDeviceMetricsOverride");
   await devtools.detach();
 }
}
const output=(page,id)=>page.getByText("Evidence for "+id,{exact:true});
const assignment=page=>region(page,"Assignment details");
const attempts=page=>region(assignment(page),"Run attempts");
const run=page=>region(page,"Execution history");
const openWork=page=>button(page,"Open assignment: "+title);
const inspect=async(page,subject,label)=>{
 await subject.evaluate(e=>e.scrollIntoView({block:"start"}));
 await capture(page,label);
 await compact(page,subject,label);
};
await visit(async page=>{
 page.setDefaultTimeout(18000);
 const db=new DatabaseSync(path.join(scratch,"db","company.sqlite"));
 try{
  seed(db,company,other);
  await verifyPages(page);
  await openCompany(page,"Bluebird");
  await button(page,"Work").press("Enter");
  const unsent=page.getByLabel("Brief title",{exact:true});
  await unsent.fill("Unsubmitted owner note");
  await openWork(page).click();
  await button(assignment(page),"Open employee: "+employee).click();
  await region(page,"Employee runs").waitFor();
  await button(page,"Back to assignment").click();
  await button(page,"Back to work desk").click();
  assert.equal(await unsent.inputValue(),"Unsubmitted owner note");
  await openWork(page).click();
  const openAttempt=button(attempts(page),"Open run");
  await openAttempt.nth(4).waitFor();
  assert.equal(await openAttempt.count(),5);
  await inspect(page,assignment(page),"assignment");
  await openAttempt.first().click();
  await output(page,"current-run").waitFor();
  const elapsed=run(page).locator("dd time[data-kind=elapsed]");
  const first=await elapsed.innerText();
  await page.waitForFunction(first=>{const el=document.querySelector("dd time[data-kind=elapsed]");return el&&el.innerText!==first},first);
  await inspect(page,run(page),"live-run");
  const result=db.prepare("UPDATE connectivity_executions SET status='succeeded',finished_at=started_at+34,exit_code=0 WHERE id=? AND world_id=?").run("current-run",company.worldId);
  assert.equal(result.changes,1);
  await run(page).locator("dd time[data-kind=duration]").filter({hasText:/^34 s$/}).waitFor();
  assert.equal(await elapsed.count(),0);
  console.log("PASS: live elapsed advances and terminal duration uses persisted timestamps");
  await run(page).getByRole("button",{name:/^(Owner|Executed by): Mira Alcott$/}).click();
  const employeeRuns=region(page,"Employee runs");
  await employeeRuns.waitFor();
  await employeeRuns.locator("summary").filter({hasText:/^Assigned work$/}).click();
  await inspect(page,employeeRuns,"employee");
  await openWork(employeeRuns).click();
  await assignment(page).waitFor();
  await button(page,"Back to employee").click();
  await employeeRuns.waitFor();
  await button(page,"Back to run").click();
  await output(page,"current-run").waitFor();
  await button(run(page),"Open assignment").click();
  await openAttempt.nth(4).waitFor();
  await openAttempt.nth(1).click();
  await output(page,"attempt-104").waitFor();
  await button(page,"Back to assignment").click();
  await button(assignment(page),"All runs for this assignment").click();
  await run(page).locator("summary").nth(24).waitFor();
  const older=button(run(page),"Older runs");
  for(let i=0;i<4;i++){
    const current=await run(page).locator("summary").first().elementHandle();
    await older.click();
    await page.waitForFunction(node=>!node.isConnected,current);
    await run(page).getByText("Page "+(i+2),{exact:true}).waitFor();
    await run(page).locator("summary").first().waitFor();
  }
  assert.equal(await run(page).locator("summary").count(),6);
  await run(page).locator("summary").last().click();
  await output(page,"attempt-000").waitFor();
  console.log("PASS: assignment, latest and earlier attempts, employee, back links and oldest attempt");
  await page.getByLabel("Switch company",{exact:true}).selectOption(other.worldId);
  await heading(page,"Copper Lane").waitFor();
  await button(page,"Runs").click();
  await run(page).locator("summary").filter({hasText:"Separate work"}).click();
  await output(page,"different-company").waitFor();
  assert.equal(await page.getByText(title,{exact:false}).count(),0);
  assert.equal(await page.getByText(employee,{exact:false}).count(),0);
  await page.getByLabel("Switch company",{exact:true}).selectOption(company.worldId);
  await heading(page,"Bluebird").waitFor();
 }catch(error){
  console.log("Failure in",scratch,(await page.locator("body").ariaSnapshot()).slice(-3300));
  await capture(page,"failure");
  throw error;
 }finally{db.close()}
});
await visit(async page=>{
 await heading(page,"Bluebird").waitFor();
 await verifyPages(page,true);
 await button(page,"Work").click();
 await openWork(page).click();
 await button(attempts(page),"Open run").first().click();
 await output(page,"current-run").waitFor();
 assert.equal(await run(page).locator("dd time[data-kind=duration]").innerText(),"34 s");
 console.log("PASS: scoped assignments, attempts and final duration survived desktop restart");
});
