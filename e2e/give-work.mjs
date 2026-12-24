// Quick hire and Give work: hire straight into work, then hand work to a department head and to a named person.
// Uses the guarded debug fixture and a disposable database.
import assert from "node:assert/strict";
import { visit, openCompany } from "./desktopFixture.mjs";

const worldId = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});

await visit(async page => {
  await ipc(page, "palace_create_world", {id:worldId, name:"Give work fixture", description:"Disposable", template:"operations"});
  await page.reload();
  await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
  await openCompany(page, "Give work fixture");

  // Quick hire from the 3D world toolbar: name, job and department only, working immediately.
  await page.getByRole("button", {name:"Hire", exact:true}).click();
  const hire = page.getByRole("form", {name:"Quick hire"});
  await hire.getByLabel("Name", {exact:true}).fill("Asha");
  await hire.getByLabel("Job", {exact:true}).fill("Operations lead");
  await hire.getByRole("combobox", {name:/^Department/}).selectOption({label:"Operations"});
  await hire.getByRole("button", {name:"Hire Asha"}).click();
  await page.getByText("Asha joined Operations and can take work now.").waitFor();
  await hire.getByLabel("Name", {exact:true}).fill("Ben");
  await hire.getByRole("combobox", {name:/^Department/}).selectOption({label:"Finance"});
  await hire.getByLabel("Start working now (skip probation)").uncheck();
  await hire.getByRole("button", {name:"Hire Ben"}).click();
  await page.getByText("Ben joined Finance on probation.").waitFor();
  await page.getByRole("button", {name:"Close", exact:true}).click();
  console.log("PASS: quick hire starts one employee working and keeps another on probation");

  // Give work to the department head; the first project is created from the panel.
  await page.getByRole("button", {name:"Give work", exact:true}).click();
  const give = page.getByRole("region", {name:"Give work"});
  await give.getByRole("combobox", {name:/^To/}).selectOption({label:"Asha · head of Operations"});
  await give.getByLabel("What needs doing").fill("Write the onboarding checklist. Keep it to one page.");
  await give.getByLabel("New project name").fill("Onboarding");
  await give.getByRole("button", {name:"Give work to Asha"}).click();
  await page.getByText("Asha (head of Operations) took it on.").waitFor();
  const board = await ipc(page, "campus_snapshot", {worldId, previous:null}).then(s => s.board);
  assert.equal(board.length, 1);
  assert.equal(board[0].title, "Write the onboarding checklist");
  assert.match(board[0].criteria, /Write the onboarding checklist/);

  // A probation employee is offered a one-click start before work can be given.
  await give.getByRole("combobox", {name:/^To/}).selectOption({label:"Ben · Operations lead · probation"});
  await give.getByRole("button", {name:"Start Ben working"}).click();
  await page.getByText("Ben is now working.").waitFor();
  await give.getByLabel("What needs doing").fill("Reconcile the December invoices.");
  await give.getByRole("button", {name:"Give work to Ben"}).click();
  await page.getByText("Given to Ben in Finance.").waitFor();
  const after = await ipc(page, "campus_snapshot", {worldId, previous:null}).then(s => s.board);
  assert.equal(after.length, 2);
  assert.equal(new Set(after.map(w => w.project)).size, 1, "the created project is reused, not duplicated");
  console.log("PASS: work goes to a department head and to a named employee, with one created project");

  // An explicit head replaces the title guess everywhere.
  await page.getByRole("button", {name:"People", exact:true}).click();
  await page.getByRole("button", {name:/^Ben/}).click();
  await page.getByRole("button", {name:"Make head of Finance"}).click();
  await page.getByText("Ben is now head of Finance.").waitFor();
  await page.getByText("Head of Finance", {exact:true}).waitFor();
  const roster = await ipc(page, "palace_roster", {worldId});
  assert.equal(roster.heads.length, 1);
  console.log("PASS: an employee can be made department head");

  // One click opens a staffed department.
  await page.getByRole("button", {name:"Departments", exact:true}).click();
  const before = (await ipc(page, "palace_roster", {worldId})).employees.length;
  await page.getByRole("button", {name:/^Marketing with a marketing specialist/}).click();
  await page.getByText(/^Marketing is open\. .+ \(Marketing specialist\) started working there\.$/).waitFor();
  const opened = await ipc(page, "palace_roster", {worldId});
  const marketing = opened.departments.find(d => d.name === "Marketing");
  assert.ok(marketing, "Marketing department exists");
  assert.equal(opened.employees.length, before + 1);
  assert.equal(opened.employees.find(e => e.departmentId === marketing.id)?.status, "active");
  assert.equal(await page.getByRole("button", {name:/^Marketing with/}).count(), 0, "Used templates are no longer offered");
  console.log("PASS: a department template opens a room with a working first employee");

  // Without a signed-in AI, given work says why it cannot start and leads to the sign-in cards.
  await page.getByText(/couldn’t finish “.+”\. Connect an AI in AI connections so .+ can start\./).first().waitFor();
  await page.getByRole("button", {name:"Connect an AI", exact:true}).first().click();
  const connect = page.getByRole("region", {name:"Connect your AI"});
  await connect.getByRole("button", {name:/^Sign in with Claude/}).waitFor();
  await connect.getByRole("button", {name:/^Sign in with ChatGPT/}).waitFor();
  assert.equal(await page.getByText("Provider directory", {exact:true}).isVisible(), false, "advanced settings stay folded");
  console.log("PASS: owner is guided to connect an AI when work cannot start");
});
