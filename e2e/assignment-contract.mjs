// Disposable native desktop acceptance. Project snapshots only, no external execution.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {scratch, visit, openCompany} from "./desktopFixture.mjs";

const uid=()=>crypto.randomUUID();
const button=(root,name)=>root.getByRole("button",{name,exact:true});
const field=(root,name)=>root.getByLabel(name,{exact:true});
const ipc=(page,command,args)=>page.evaluate(({command,args})=>
  window.__TAURI_INTERNALS__.invoke(command,args),{command,args});
const worldId=uid(),otherId=uid(),owner=uid(),contributor=uid(),prior=uid();
const priorTitle="Check inventory", title="Publish release report";
const details={version:1,brief:"Summarise verified inventory changes.",priority:"high",
  inputs:"docs/inventory.md",deliverable:"A release summary in Markdown.",dependencies:[prior]};
const criteria="Include the saved project status and item counts.";
const board=page=>ipc(page,"palace_board",{worldId});
const article=(page,name)=>page.locator(".pw-assignment:visible").filter({has:page.getByRole("heading",{name,exact:true})});
const inspect=async(page,loc,name)=>{
  const session=await page.context().newCDPSession(page);
  try{
    for(const width of [1280,390]){
      await session.send("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
      await loc.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
      const bad=await page.evaluate(()=>{
        const w=document.documentElement.clientWidth;
        const errors=document.documentElement.scrollWidth>w+1?["Page overflow"]:[];
        for(const el of document.querySelectorAll("button, input, select, textarea, summary")){
          const rect=el.getBoundingClientRect();
          if(rect.width&&(rect.left< -1||rect.right>w+1))errors.push([el.tagName,el.innerText.slice(0,35)]);
        }
        return errors;
      });
      const {data}=await session.send("Page.captureScreenshot",{format:"png"});
      fs.writeFileSync(path.join(scratch,name+"-"+width+".png"),Buffer.from(data,"base64"));
      assert.deepEqual(bad,[],name+" at "+width);
    }
  }finally{
    await session.send("Emulation.clearDeviceMetricsOverride");
    await session.detach();
  }
};
console.log("Captures:",scratch);
await visit(async page=>{
  const call=(cmd,args)=>ipc(page,cmd,{worldId,...args});
  await ipc(page,"palace_create_world",{id:worldId,name:"River Studio",description:"Contract fixture",template:"operations"});
  await ipc(page,"palace_create_world",{id:otherId,name:"Second company",description:"Isolation",template:"operations"});
  const {departments}=await call("palace_roster",{});
  for(const [id,name] of [[owner,"Lin"],[contributor,"Sam"]]){
    const {revision}=await call("palace_save_employee",{id,revision:0,profile:{
      name,role:"Editor",mission:"Prepare reports",instructions:"Check numbers",capacity:4,departmentId:departments[0].id
    }});
    await call("palace_transition_employee",{id,revision,status:"active",reason:"Approved fixture role."});
  }
  const project=await call("company_create_project",{name:"Spring release"});
  await call("palace_delegate",{id:prior,contract:{title:priorTitle,criteria:"Count projects",owner,project,contributor:null}});
  const [legacy]=await board(page);
  assert.equal(legacy.details??null,null);
  assert.equal(legacy.criteria,"Count projects");
  const policy=await call("palace_policy",{id:owner});
  assert.equal(policy.canReport,false);
  await assert.rejects(call("palace_work_action",{id:prior,action:{kind:"run",revision:legacy.revision}}),/project report tool/i);
  await call("palace_save_policy",{id:owner,policy:{...policy,canReport:true}});
  console.log("PASS: project snapshot requires explicit fixture owner permission");
  console.log("PASS: legacy payload persists with no invented contract");
});
let id;
await visit(async page=>{
  page.setDefaultTimeout(45000);
  try{
    await openCompany(page,"River Studio");
    await button(page,"Work").click();
    const form=page.getByRole("form",{name:"New brief"});
    await field(form,"Brief title").fill(title);
    await field(form,"Accountable owner").selectOption(owner);
    await field(form,"Contributor").selectOption(contributor);
    await field(form,"Acceptance criteria").fill(criteria);
    await field(form,"Objective").fill(details.brief);
    await field(form,"Input references").fill(details.inputs);
    await field(form,"Priority").selectOption(details.priority);
    await form.locator("summary").filter({hasText:/Dependencies/i}).click();
    await field(form,"Depends on: "+priorTitle).check();
    const submit=button(form,"Delegate brief");
    if(await submit.isEnabled())await submit.click();
    assert.equal((await board(page)).length,1,"Missing deliverable must not create a record");
    await field(form,"Expected deliverable").fill(details.deliverable);
    await inspect(page,form,"create");
    await submit.click();
    const task=article(page,title);
    await task.getByText(/Blocked by dependencies/i).first().waitFor();
    const saved=(await board(page)).find(w=>w.title===title);
    id=saved.id;
    assert.equal(saved.owner,owner);
    assert.equal(saved.contributor,contributor);
    assert.equal(saved.criteria,criteria);
    assert.deepEqual(saved.details,details);
    assert.deepEqual(saved.blockedBy,[prior]);
    const generate=button(task,"Generate project brief");
    assert.ok(!await generate.count()||await generate.isDisabled());
    await assert.rejects(ipc(page,"palace_work_action",{worldId,id,action:{kind:"run",revision:saved.revision}}),/depend|block|prerequisite/i);
    assert.equal((await board(page)).find(w=>w.id===id).deliveries.length,0);
    assert.deepEqual(await ipc(page,"palace_board",{worldId:otherId}),[]);
    await assert.rejects(ipc(page,"palace_edit_work",{worldId:otherId,id,title,criteria,
      revision:saved.revision,details}),/unavailable|changed|not found|access/i);
    assert.deepEqual((await board(page)).find(w=>w.id===id),saved,"Denied run and foreign edit must not touch the assignment");
    const legacy=(await board(page)).find(w=>w.id===prior);
    await assert.rejects(ipc(page,"palace_edit_work",{worldId,id:prior,title:priorTitle,criteria:legacy.criteria,
       revision:legacy.revision,details:{...details,dependencies:[id]}}),/cycle|circular/i);
    console.log("PASS: validated fields, ownership, company scope, dependency blocker and cycle rejection");
    await button(task,"Open assignment: "+title).click();
    const focused=page.getByRole("region",{name:"Assignment details"});
    await button(focused,"Edit assignment").click();
    const editor=page.getByRole("form",{name:"Edit assignment"});
    await field(editor,"Objective").fill("Discard this change");
    await button(editor,"Cancel").click();
    await button(focused,"Edit assignment").click();
    assert.equal(await field(editor,"Objective").inputValue(),details.brief);
    await field(editor,"Objective").fill("Prepare the signed summary.");
    await inspect(page,editor,"edit");
    await button(editor,"Save assignment").click();
    await editor.waitFor({state:"hidden"});
    const revised=(await board(page)).find(w=>w.id===id);
    assert.equal(revised.revision,saved.revision+1);
    assert.deepEqual(revised.details,{...details,brief:"Prepare the signed summary."});
    await assert.rejects(ipc(page,"palace_edit_work",{worldId,id,title,criteria,revision:saved.revision,details}),/changed|stale|refresh|revision/i);
    assert.deepEqual((await board(page)).find(w=>w.id===id),revised,"Stale edits must preserve the winning revision");
    await inspect(page,focused,"blocked");
    console.log("PASS: cancel, edit and optimistic revision check");
    await button(focused,"Open employee: Lin").click();
    const employee=page.getByRole("region",{name:"Employee runs"});
    await employee.waitFor();
    await employee.locator("summary").filter({hasText:/^Assigned work$/}).click();
    await button(employee,"Open assignment: "+title).click();
    await button(focused,"All runs for this assignment").click();
    await page.getByRole("region",{name:"Execution history"}).waitFor();
    await button(page,"Back to assignment").click();
    await focused.waitFor();
    await button(page,"People").click();
    await button(page,"Work").click();
    const prerequisite=article(page,priorTitle);
    await button(prerequisite,"Generate project brief").click();
    await prerequisite.getByText("Review each check separately").click();
    await field(prerequisite,"Review against criteria").fill("Count verified using the saved snapshot.");
    for (const assessment of await prerequisite.getByLabel("Assessment").all()) await assessment.selectOption("met");
    for (const evidence of await prerequisite.getByLabel("Evidence",{exact:true}).all()) await evidence.fill("Count verified against snapshot.");
    await button(prerequisite,"Submit review").click();
    await prerequisite.getByText("accepted",{exact:true}).waitFor();
    await generate.click();
    await task.getByText(/Artifact v1/).first().waitFor();
    console.log("PASS: employee, Work and Runs links, approval unblocks local project snapshot");
  }catch(error){
    console.log((await page.locator("body").ariaSnapshot()).slice(-4400));
    throw error;
  }
});
await visit(async page=>{
  const stored=await board(page);
  const work=stored.find(w=>w.id===id);
  assert.equal(work.state,"review");
  assert.deepEqual(work.blockedBy,[]);
  assert.deepEqual(work.details,{...details,brief:"Prepare the signed summary."});
  assert.equal(work.criteria,criteria);
  assert.equal(work.owner,owner);
  assert.equal(work.contributor,contributor);
  assert.equal(work.deliveries.length,1);
  for(const value of [work.details.brief,criteria,details.deliverable,details.inputs,details.priority]){
    assert.ok(work.deliveries[0].content.includes(value),"Missing saved contract value in the local snapshot: "+value);
  }
  assert.equal(stored.find(w=>w.id===prior).state,"accepted");
  await button(page,"Work").click();
  await button(page,"Open assignment: "+title).click();
  await article(page,title).getByText(/Artifact v1/).first().waitFor();
  console.log("PASS: restart retained saved contract, dependency completion and snapshot for review");
});

