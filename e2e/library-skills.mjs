// Skills from the device library: command boundary and the company settings picker.
// Uses the guarded debug fixture and a disposable database; the library itself is only read.
import assert from "node:assert/strict";
import { visit } from "./desktopFixture.mjs";

const worldId = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});

await visit(async page => {
  await ipc(page, "palace_create_world", {id:worldId, name:"Skills fixture", description:"Disposable", template:"operations"});
  const library = await ipc(page, "device_skill_library", {});
  assert.ok(library.length > 1, "this check needs at least two skills in the device library");
  const [first, second] = library;
  await ipc(page, "set_department_device_skills", {worldId, departmentId:"", skills:[first.name]});
  assert.deepEqual(await ipc(page, "department_device_skills", {worldId, departmentId:""}), [first.name]);
  for (const bad of ["..", "../" + first.name, "C:\\Windows", "no-such-skill-" + worldId]) {
    await assert.rejects(ipc(page, "set_department_device_skills", {worldId, departmentId:"", skills:[bad]}), bad);
  }
  await assert.rejects(ipc(page, "set_department_device_skills", {worldId, departmentId:"missing", skills:[first.name]}), "unknown department");
  console.log("PASS: library lists " + library.length + " skills; choices are validated and saved");

  await page.reload();
  await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
  await page.getByRole("button", {name:"Skills fixture", exact:true}).click();
  await page.getByRole("button", {name:"Company settings", exact:true}).click();
  await page.getByText("Company instructions and skills", {exact:true}).click();
  const picker = page.getByRole("group", {name:"Skills from your library"});
  await picker.getByText("1 of 24 chosen").waitFor();
  assert.ok(await picker.getByRole("checkbox", {name:new RegExp("^" + first.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))}).isChecked());
  await picker.getByRole("searchbox").fill(second.name);
  await picker.getByRole("checkbox", {name:new RegExp("^" + second.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))}).check();
  await picker.getByRole("button", {name:"Save skills"}).click();
  await picker.getByRole("status").filter({hasText:"Skills saved"}).waitFor();
  assert.deepEqual(await ipc(page, "department_device_skills", {worldId, departmentId:""}), [first.name, second.name].sort());
  console.log("PASS: company settings shows, searches and saves library skills");
});
