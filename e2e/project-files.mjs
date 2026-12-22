// Project file browser: confinement at the command boundary and the real desktop flow.
// Uses the guarded debug fixture, a disposable database and a disposable project folder.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { scratch, visit } from "./desktopFixture.mjs";

const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(scratch, "project-")));
const outside = fs.mkdtempSync(path.join(scratch, "outside-"));
fs.mkdirSync(path.join(folder, "src"));
fs.writeFileSync(path.join(folder, "src", "main.ts"), "export {}");
fs.writeFileSync(path.join(folder, "README.md"), "fixture");
fs.writeFileSync(path.join(outside, "secret-outside.txt"), "secret");
execFileSync("cmd", ["/C", "mklink", "/J", path.join(folder, "linked"), outside], { stdio: "ignore" });

const worldId = crypto.randomUUID(), otherId = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});

await visit(async page => {
  await ipc(page, "palace_create_world", {id:worldId, name:"Files fixture", description:"Disposable", template:"operations"});
  await ipc(page, "palace_create_world", {id:otherId, name:"Other fixture", description:"Disposable", template:"operations"});
  const project = await ipc(page, "company_create_project", {worldId, name:"Browse me"});
  await ipc(page, "palace_set_project_folder", {worldId, project, folder});
  const list = rel => ipc(page, "palace_project_files", {worldId, project, path:rel});

  // Command boundary
  assert.deepEqual((await list("")).map(e => e.name), ["src", "README.md"], "folders first, junction hidden");
  assert.deepEqual((await list("src")).map(e => e.name), ["main.ts"]);
  for (const bad of ["..", "../", "linked", "src/../..", "C:\\Windows", "README.md:stream"]) {
    const error = await list(bad).then(() => null, e => String(e));
    assert.ok(error, bad + " must be rejected");
    assert.ok(!error.includes(folder) && !error.includes(outside), "errors must not reveal paths");
  }
  await assert.rejects(ipc(page, "palace_project_files", {worldId:otherId, project, path:""}), "foreign company");
  console.log("PASS: command boundary lists the project and rejects escapes");

  // Desktop flow
  await page.reload();
  await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
  await page.getByRole("button", {name:"Files fixture", exact:true}).click();
  await page.getByRole("button", {name:"Company settings", exact:true}).click();
  await page.getByRole("button", {name:"Browse files", exact:true}).click();
  const files = page.getByRole("region", {name:"Files in Browse me"});
  await files.getByRole("button", {name:"src"}).waitFor();
  assert.equal(await files.getByText("linked").count(), 0, "junction is not shown");
  await files.getByRole("button", {name:"src"}).press("Enter");
  await files.getByText("main.ts").waitFor();
  await files.getByRole("button", {name:"Up"}).click();
  await files.getByText("README.md").waitFor();
  await page.getByRole("button", {name:"Hide files", exact:true}).click();
  assert.equal(await files.count(), 0);
  console.log("PASS: desktop flow opens, navigates and closes the browser by keyboard and mouse");
});
