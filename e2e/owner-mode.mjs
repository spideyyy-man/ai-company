// Owner mode end to end: sign in once, give work, review, send back, accept.
// A stand-in Codex package replaces the real one, so no account or quota is used.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scratch, visit, openCompany } from "./desktopFixture.mjs";

const appdata = path.join(scratch, "appdata");
const fake = path.join(appdata, "npm/node_modules/@openai/codex");
fs.mkdirSync(path.join(fake, "bin"), {recursive:true});
fs.writeFileSync(path.join(fake, "package.json"), JSON.stringify({name:"@openai/codex", bin:{codex:"bin/codex.js"}}));
fs.writeFileSync(path.join(fake, "bin/codex.js"), `
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "exec") {
  // Mirror the real CLI: unknown flags fail, and a folder outside git needs the skip flag.
  if (args.includes("--ask-for-approval") || !args.includes("--skip-git-repo-check")) process.exit(2);
  const prompt = fs.readFileSync(0, "utf8");
  if (prompt.includes("Reply with ONLY a JSON array")) return console.log('[{"assignee":"Asha","title":"Draft the guide","brief":"Write the draft."},{"assignee":"Noor","title":"Check the guide","brief":"Proofread it."}]');
  if (prompt.includes("Count forever")) return setInterval(() => {}, 1000);
  const version = prompt.includes("Add a phone number") ? 2 : 1;
  fs.writeFileSync("result.txt", "version " + version);
  console.log("Stand-in finished version " + version + ".");
}`);
process.env.APPDATA = appdata;

const worldId = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});

await visit(async page => {
  await ipc(page, "palace_create_world", {id:worldId, name:"Owner fixture", description:"Disposable", template:"operations"});
  await page.reload();
  await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
  await openCompany(page, "Owner fixture");

  await page.getByRole("button", {name:"Hire", exact:true}).click();
  const hire = page.getByRole("form", {name:"Quick hire"});
  await hire.getByLabel("Name", {exact:true}).fill("Asha");
  await hire.getByLabel("Job", {exact:true}).fill("Operations lead");
  await hire.getByRole("combobox", {name:/^Department/}).selectOption({label:"Operations"});
  await hire.getByRole("button", {name:"Hire Asha"}).click();
  await page.getByText("Asha joined Operations and can take work now.").waitFor();
  await page.getByRole("button", {name:"Close", exact:true}).click();

  await page.getByRole("button", {name:"AI connections", exact:true}).click();
  const connect = page.getByRole("region", {name:"Connect your AI"});
  await connect.getByRole("button", {name:/^Sign in with ChatGPT/}).click();
  await connect.getByRole("button", {name:"I’ve signed in"}).click();
  await connect.getByText(/^Connected\./).waitFor();
  console.log("PASS: one sign-in connects the company");

  await page.getByRole("button", {name:"3D world", exact:true}).click();
  await page.getByRole("button", {name:"Give work", exact:true}).click();
  const give = page.getByRole("region", {name:"Give work"});
  await give.getByRole("combobox", {name:/^To/}).selectOption({label:"Asha · head of Operations"});
  await give.getByLabel("What needs doing").fill("Write the contact card.");
  await give.getByLabel("New project name").fill("Contacts");
  await give.getByRole("button", {name:"Give work to Asha"}).click();

  await page.getByRole("button", {name:"Work", exact:true}).click();
  const review = page.getByRole("region", {name:"Review Write the contact card"});
  await review.getByText("Asha finished version 1.", {exact:false}).waitFor({timeout:30000}).catch(async e => {console.log("PAGE", (await page.locator("body").innerText()).slice(0,900)); console.log("RUNS", JSON.stringify(await ipc(page,"connectivity_execution_history",{worldId}).catch(String)).slice(0,1500)); throw e});
  console.log("PASS: given work starts by itself and arrives for review");

  await review.getByLabel("Or tell Asha what to change").fill("Add a phone number.");
  await review.getByRole("button", {name:"Send back to Asha"}).click();
  await review.getByText("Asha finished version 2.", {exact:false}).waitFor();
  console.log("PASS: a note sends the work back and the employee redoes it");

  await review.getByRole("button", {name:"Accept", exact:true}).click();
  await page.getByText("Accepted. Nice work.").waitFor();
  const [work] = await ipc(page, "campus_snapshot", {worldId, previous:null}).then(s => s.board);
  assert.equal(work.state, "accepted");
  assert.match(work.deliveries[0].content, /Stand-in finished version 2/);
  console.log("PASS: the accepted delivery is the employee's plain answer");

  await page.getByRole("button", {name:"3D world", exact:true}).click();
  await page.getByRole("button", {name:"Give work", exact:true}).click();
  await give.getByRole("combobox", {name:/^To/}).selectOption({label:"Asha · head of Operations"});
  await give.getByLabel("What needs doing").fill("Count forever.");
  await give.getByRole("button", {name:"Give work to Asha"}).click();
  const running = () => ipc(page, "connectivity_execution_history", {worldId}).then(r => r.filter(x => x.status === "running").length);
  for (let i = 0; i < 60 && !await running(); i++) await page.waitForTimeout(500);
  assert.equal(await running(), 1);
  await page.getByRole("button", {name:"Stop", exact:true}).click();
  await page.getByText("You stopped it before it finished.", {exact:false}).waitFor();
  assert.equal(await running(), 0);
  await page.getByRole("button", {name:"Try again", exact:true}).waitFor();
  console.log("PASS: Stop ends the run and offers to try again");

  // Teamwork: the lead proposes, the owner approves, teammates run in turn, results wait in Approvals.
  await page.getByRole("button", {name:"Hire", exact:true}).click();
  await hire.getByLabel("Name", {exact:true}).fill("Noor");
  await hire.getByLabel("Job", {exact:true}).fill("Editor");
  await hire.getByRole("combobox", {name:/^Department/}).selectOption({label:"Operations"});
  await hire.getByRole("button", {name:"Hire Noor"}).click();
  await page.getByText("Noor joined Operations and can take work now.").waitFor();
  await page.getByRole("button", {name:"Give work", exact:true}).click();
  await give.getByRole("combobox", {name:/^To/}).selectOption({label:"Asha · head of Operations"});
  await give.getByLabel("What needs doing").fill("Make a visitor guide.");
  const before = (await ipc(page, "campus_snapshot", {worldId, previous:null})).board.length;
  await give.getByRole("button", {name:/^Plan it as a team/}).click();
  const proposed = page.getByRole("region", {name:"Proposed plan"});
  await proposed.getByRole("button", {name:"Approve and start 2 tasks"}).waitFor();
  assert.equal((await ipc(page, "campus_snapshot", {worldId, previous:null})).board.length, before, "nothing is created before approval");
  await proposed.getByRole("button", {name:"Approve and start 2 tasks"}).click();
  await page.getByRole("button", {name:"Approvals · 2", exact:true}).waitFor();
  await page.getByRole("button", {name:"Approvals · 2", exact:true}).click();
  const approvals = page.getByRole("complementary", {name:"Approvals"});
  await approvals.getByRole("button", {name:"Accept", exact:true}).first().click();
  await page.getByRole("button", {name:"Approvals · 1", exact:true}).waitFor();
  if (process.env.E2E_WEBGL) await page.screenshot({path:path.join(scratch, "approvals.png")});
  await approvals.getByRole("button", {name:"Close", exact:true}).click();
  console.log("PASS: a lead's plan runs after approval and results wait in one list");

  // Setup inside the world: add a company from the map, then arrive at its Reception.
  await page.getByRole("button", {name:"World", exact:true}).click();
  // Graphics on: the empty plot on the map. Graphics off: the header button.
  const vacant = page.getByRole("button", {name:"+ Add company", exact:true});
  if (process.env.E2E_WEBGL) await vacant.waitFor();
  await (process.env.E2E_WEBGL ? vacant : page.getByRole("button", {name:"New company", exact:true})).click();
  await page.waitForTimeout(1500);
  await page.screenshot({path:path.join(scratch, "map.png")});
  await page.getByLabel("Company name").fill("Second Street");
  await page.getByRole("button", {name:"Create company", exact:true}).click();
  const reception = page.getByRole("complementary", {name:"Reception"});
  await reception.getByRole("button", {name:/^Sign in with Claude/}).waitFor();
  if (process.env.E2E_WEBGL) await page.waitForFunction(() => document.querySelector(".pal-viewport canvas")?.dataset.campusAssets === "true");
  await page.waitForTimeout(1500);
  await page.screenshot({path:path.join(scratch, "reception.png")});
  await reception.getByRole("button", {name:"2 · Departments"}).click();
  await reception.getByRole("region", {name:"Add a department"}).waitFor();
  await reception.getByRole("button", {name:"Close", exact:true}).click();
  await page.getByRole("button", {name:"Reception", exact:true}).click();
  await reception.waitFor();
  console.log("PASS: a company is added on the map and set up at its Reception", scratch);
});
