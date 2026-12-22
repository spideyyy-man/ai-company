// Project file browser and viewer: confinement at the command boundary and the real desktop flow.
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
  const read = rel => ipc(page, "palace_project_file", {worldId, project, path:rel});
  assert.deepEqual(await read("README.md"), {name:"README.md", text:"fixture", truncated:false, size:7});
  for (const bad of ["", "src", "../secret-outside.txt", "linked/secret-outside.txt", "README.md:stream", "src/../../x.txt", "C:\\Windows\\win.ini"]) {
    const error = await read(bad).then(() => null, e => String(e));
    assert.ok(error, bad + " must be rejected by the viewer");
    assert.ok(!error.includes(folder) && !error.includes(outside) && !error.includes("secret"), "viewer errors must not reveal paths or contents");
  }
  await assert.rejects(ipc(page, "palace_project_file", {worldId:otherId, project, path:"README.md"}), "foreign company file");
  console.log("PASS: command boundary lists and reads the project and rejects escapes");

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
  const readme = files.getByRole("button", {name:"README.md", exact:true});
  await readme.press("Enter");
  const viewer = files.getByRole("region", {name:"README.md"});
  await viewer.locator("pre").getByText("fixture").waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "H5", "focus moves to the viewer heading");
  await viewer.getByRole("button", {name:"Close README.md"}).press("Enter");
  assert.equal(await viewer.count(), 0);
  assert.ok(await readme.evaluate(el => el === document.activeElement), "focus returns to the file button");
  await readme.press("Enter");
  await viewer.locator("pre").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await viewer.count(), 0, "Escape closes the viewer");
  await page.getByRole("button", {name:"Hide files", exact:true}).click();
  assert.equal(await files.count(), 0);
  console.log("PASS: desktop flow opens, navigates and closes the browser and file viewer by keyboard and mouse");
});
