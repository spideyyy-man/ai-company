// The Studio end to end: start a project, write, give work, see the changes, undo them, preview, terminal.
// A stand-in Codex package replaces the real one, so no account or quota is used.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";
import { scratch, visit, openCompany } from "./desktopFixture.mjs";

const appdata = path.join(scratch, "appdata"), calls = path.join(scratch, "calls.jsonl");
const fake = path.join(appdata, "npm/node_modules/@openai/codex");
fs.mkdirSync(path.join(fake, "bin"), {recursive:true});
fs.writeFileSync(path.join(fake, "package.json"), JSON.stringify({name:"@openai/codex", bin:{codex:"bin/codex.js"}}));
fs.writeFileSync(path.join(fake, "bin/codex.js"), `
const fs = require("node:fs"), path = require("node:path");
const args = process.argv.slice(2);
if (args[0] === "exec") {
  const prompt = fs.readFileSync(0, "utf8"), id = "01234567-89ab-4cde-8f01-23456789abcd", say = e => console.log(JSON.stringify(e));
  fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({args, prompt}) + "\\n");
  const kept = path.join(process.env.CODEX_HOME, "sessions/2026/12/31");
  fs.mkdirSync(kept, {recursive:true}); fs.writeFileSync(path.join(kept, "rollout-" + id + ".jsonl"), "{}");
  say({type:"thread.started", thread_id:id});
  if (prompt.includes("Take a long time")) {say({type:"item.started", item:{type:"command_execution", command:"npm test"}}); setInterval(() => {}, 1000)}
  else setTimeout(() => {
    fs.writeFileSync("about.html", "<h1>About us</h1>\\n");
    if (fs.existsSync("index.html")) fs.appendFileSync("index.html", "<a href=about.html>About</a>\\n");
    fs.rmSync("old.txt", {force:true});
    say({type:"item.completed", item:{type:"file_change", changes:[{path:"about.html", kind:"add"}]}});
    say({type:"item.completed", item:{type:"agent_message", text:"I added an about page and linked it."}});
    say({type:"turn.completed", usage:{input_tokens:1200, cached_input_tokens:0, output_tokens:300}});
  }, 2500);
}`);
process.env.APPDATA = appdata;

const worldId = crypto.randomUUID(), other = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});
const site = path.join(scratch, "db/work/Landing page"), at = name => path.join(site, name), text = name => fs.readFileSync(at(name), "utf8");
const until = async (check, what) => {for (let i = 0; i < 120; i++) {if (await check()) return; await new Promise(r => setTimeout(r, 250))} assert.fail(what)};
const shots = path.join(scratch, "shots"); fs.mkdirSync(shots);

await visit(async page => {
  page.setDefaultTimeout(40000);
  const shot = name => page.screenshot({path:path.join(shots, name + ".png")});
  try {
    await ipc(page, "palace_create_world", {id:worldId, name:"Studio fixture", description:"Disposable", template:"blank"}).catch(() => ipc(page, "palace_create_world", {id:worldId, name:"Studio fixture", description:"Disposable", template:"operations"}));
    await ipc(page, "palace_create_world", {id:other, name:"Other fixture", description:"Disposable", template:"operations"});
    await page.reload();
    await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
    await openCompany(page, "Studio fixture");
    await page.getByRole("button", {name:"Studio", exact:true}).click();
    const studio = page.getByRole("region", {name:"Studio"});
    await studio.getByLabel("Name of the new project").fill("Landing page");
    await shot("1-start");
    await studio.getByRole("button", {name:"Create", exact:true}).click();
    await studio.getByText("Tell the team what you want", {exact:false}).waitFor();
    await until(() => fs.existsSync(site), "the project has a real folder");
    console.log("PASS: a new project is one name away and has a real folder");

    // Write a page by hand.
    const files = studio.getByRole("complementary", {name:"Project files"});
    await files.getByRole("button", {name:"New file"}).click();
    await files.getByLabel("Name of the new file").fill("index.html");
    await files.getByRole("button", {name:"Add", exact:true}).click();
    const editor = studio.getByLabel("Editing index.html");
    await editor.click();
    await page.keyboard.insertText("<h1>Hello</h1>\n");
    await page.keyboard.press("Control+s");
    await until(() => text("index.html").includes("<h1>Hello</h1>"), "Ctrl+S saves");
    // Someone else changes the file while it is being edited here.
    await page.keyboard.insertText("<p>mine</p>\n");
    fs.writeFileSync(at("index.html"), "<h1>Theirs</h1>\n");
    await page.keyboard.press("Control+s");
    await studio.getByText("changed by someone else", {exact:false}).waitFor();
    assert.equal(text("index.html"), "<h1>Theirs</h1>\n", "a save never silently overwrites");
    await studio.getByRole("button", {name:"Use their version"}).click();
    await editor.getByText("Theirs").waitFor();
    fs.writeFileSync(at("old.txt"), "keep me\n");
    console.log("PASS: files are written and saved, and a clash asks first");

    // No AI and nobody hired yet: one press connects, and the first job hires.
    const team = studio.getByRole("complementary", {name:"Your team"});
    await team.getByLabel("What needs doing").fill("Add an about page.");
    await shot("2-connect");
    await team.getByRole("button", {name:/^Use my ChatGPT sign-in/}).click();
    await team.getByText(/^Working with/).waitFor();
    await team.getByRole("button", {name:"Give work", exact:true}).click();
    await team.getByText("Working now").waitFor();
    await shot("3-working");
    await team.getByText(/finished$/).waitFor();
    await team.getByText("I added an about page and linked it.").waitFor();
    const changes = team.getByRole("region", {name:"Changed files"});
    await changes.getByText("3 files changed").waitFor();
    console.log("PASS: work starts with nothing set up and comes back with its changed files");

    await changes.getByRole("button", {name:/index\.html/}).first().click();
    await studio.getByLabel("Changes in index.html").getByText("About", {exact:false}).first().waitFor();
    await shot("4-changes");
    await changes.getByRole("button", {name:"Undo all"}).click();
    await changes.getByText("3 files undone.").waitFor();
    assert.ok(!fs.existsSync(at("about.html"))); assert.equal(text("old.txt"), "keep me\n"); assert.equal(text("index.html"), "<h1>Theirs</h1>\n");
    await changes.getByRole("button", {name:"Put all back"}).click();
    await until(() => fs.existsSync(at("about.html")) && !fs.existsSync(at("old.txt")), "the changes return");
    fs.writeFileSync(at("about.html"), "edited later\n");
    await changes.getByRole("button", {name:"Undo about.html"}).click();
    await changes.getByText("Left alone: about.html", {exact:false}).waitFor();
    assert.equal(text("about.html"), "edited later\n", "undo never destroys later edits");
    console.log("PASS: every change can be read, undone and put back, and later edits are safe");

    // The page itself, isolated from the app.
    await studio.getByRole("button", {name:"Run", exact:true}).click();
    const frame = studio.frameLocator("iframe");
    await frame.getByRole("heading", {name:"Theirs"}).waitFor();
    fs.writeFileSync(at("about.html"), "<script>document.title='x'</script><h1>About us</h1>\n");
    await frame.getByRole("link", {name:"About"}).click();
    await frame.getByRole("heading", {name:"About us"}).waitFor();
    const inner = page.frames().find(f => f.url().startsWith("http://127.0.0.1"));
    const reached = await inner.evaluate(async worldId => {
      const tried = [];
      try {tried.push("parent:" + typeof window.parent.__TAURI_INTERNALS__)} catch {/* another origin */}
      const own = window.__TAURI_INTERNALS__;
      if (own?.invoke) try {await Promise.race([own.invoke("palace_roster", {worldId}), new Promise((_, no) => setTimeout(() => no("silence"), 3000))]); tried.push("command")} catch {/* refused */}
      return tried;
    }, worldId);
    assert.deepEqual(reached, [], "a previewed page cannot use the app");
    await shot("5-preview");
    console.log("PASS: Run shows the real page, and the page cannot reach the app");

    // Send back: the same session continues. Then accept.
    await team.getByLabel(/^Or tell .* what to change/).fill("Make it shorter.");
    await team.getByRole("button", {name:/^Send back to/}).click();
    await team.getByRole("heading", {name:/finished version 2/}).waitFor();
    const last = fs.readFileSync(calls, "utf8").trim().split("\n").map(l => JSON.parse(l)).at(-1);
    assert.ok(last.args.includes("resume") && last.prompt.includes("Make it shorter."), "the employee continues the same conversation");
    await team.getByRole("button", {name:"Accept", exact:true}).click();
    await page.getByText("Accepted. Nice work.").waitFor();
    console.log("PASS: a note continues the same conversation, and Accept is one press");

    await team.getByLabel("What needs doing").fill("Take a long time.");
    await page.keyboard.press("Control+Enter");
    await team.getByText("npm test", {exact:false}).waitFor();
    // The program started a second time only says that it is open; it must not call this run abandoned.
    const second = spawn(process.env.E2E_EXE, [], {env:{...process.env, AI_COMPANY_TEST_DIR:path.join(scratch, "db"), WEBVIEW2_USER_DATA_FOLDER:path.join(scratch, "webview-2")}});
    await new Promise(r => setTimeout(r, 8000));
    const db = new DatabaseSync(path.join(scratch, "db/company.sqlite"), {readOnly:true});
    assert.equal(db.prepare("SELECT status FROM connectivity_executions ORDER BY rowid DESC LIMIT 1").get().status, "running");
    db.close(); second.kill();
    await team.getByRole("button", {name:"Stop", exact:true}).click();
    await team.getByText("You stopped it before it finished.").waitFor();
    await team.getByRole("button", {name:/^Hide Take a long time/}).click();
    await team.getByRole("button", {name:"Cancel it"}).click();
    await until(async () => (await ipc(page, "campus_snapshot", {worldId, previous:null})).board.some(w => w.state === "cancelled"), "unwanted work can be cancelled");
    console.log("PASS: live steps are visible, and work can be stopped and cancelled");

    // Find: every file and action, and text inside files.
    await page.keyboard.press("Control+p");
    await page.getByRole("combobox", {name:"File or action"}).fill("about");
    await page.getByRole("option", {name:/^about\.html/}).waitFor();
    await page.keyboard.press("Enter");
    await studio.getByLabel("Editing about.html").waitFor();
    await page.keyboard.press("Control+Shift+F");
    await files.getByLabel("Search in this project").fill("Theirs");
    await files.getByRole("button", {name:/Theirs/}).waitFor();
    await files.getByRole("button", {name:"Files", exact:true}).click();
    console.log("PASS: files, actions and text are found from the keyboard");

    await page.keyboard.press("Control+Backquote");
    const screen = studio.getByRole("region", {name:"Terminals"}).locator(".xterm-rows");
    await screen.getByText(/PS .*Landing page>/).first().waitFor();
    await page.keyboard.type("Set-Content made.txt 'by hand'\r");
    await until(() => fs.existsSync(at("made.txt")), "the terminal works in the project folder");
    await shot("6-terminal");
    console.log("PASS: a real terminal opens in the project folder");

    // A project with its own development server, connected to a folder that already exists.
    const app = path.join(scratch, "My app"); fs.mkdirSync(path.join(app, "node_modules"), {recursive:true});
    fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({scripts:{dev:"node server.js"}}));
    fs.writeFileSync(path.join(app, "server.js"), "require('node:fs').appendFileSync('starts.txt','x');const s=require('node:http').createServer((q,r)=>{r.end('<h1>Served by my app</h1>');if(q.url==='/quit')setTimeout(()=>process.exit(),200)}).listen(0,'localhost',()=>console.log('\\n  Local:   \\x1b[36mhttp://localhost:\\x1b[1m'+s.address().port+'\\x1b[22m/\\x1b[39m\\n'))");
    const project = await ipc(page, "company_create_project", {worldId, name:"My app"});
    await ipc(page, "palace_set_project_folder", {worldId, project, folder:app});
    for (const folder of ["C:\\", process.env.USERPROFILE]) await assert.rejects(ipc(page, "palace_set_project_folder", {worldId, project, folder}), "a whole drive or user folder is no project");
    for (const [command, args] of [["project_file_list", {}], ["project_search", {text:"a"}], ["preview_start", {}], ["palace_save_project_file", {path:"package.json", expected:"", content:""}], ["palace_create_project_entry", {path:"x", folder:false}]])
      await assert.rejects(ipc(page, command, {worldId:other, project, ...args}), command + " refuses another company's project");
    await assert.rejects(ipc(page, "palace_create_project_entry", {worldId, project, path:"../escape.txt", folder:false}));
    await page.reload();
    await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
    await openCompany(page, "Studio fixture");
    await studio.getByLabel("Project", {exact:true}).selectOption({label:"My app"});
    await studio.getByRole("button", {name:"Run", exact:true}).click();
    await studio.getByText("Starting…", {exact:false}).waitFor();
    await studio.frameLocator("iframe").getByRole("heading", {name:"Served by my app"}).waitFor({timeout:90000});
    await shot("7-server");
    console.log("PASS: the Studio reopens where it was, and Run starts the project's own server and shows it");

    // The server ends (a crash, or Ctrl+C); Run starts it again.
    await studio.frameLocator("iframe").locator("body").evaluate(() => {location.href = "/quit"});
    const run = studio.getByRole("button", {name:"Run", exact:true}).first(), starts = () => fs.readFileSync(path.join(app, "starts.txt"), "utf8").length;
    assert.equal(starts(), 1);
    await until(async () => {await run.click(); return starts() > 1}, "Run starts an ended server again");
    await studio.frameLocator("iframe").getByRole("heading", {name:"Served by my app"}).waitFor();
    await new Promise(r => setTimeout(r, 1500));
    assert.equal(starts(), 2, "pressing Run on a running server starts nothing new");
    console.log("PASS: Run starts the server again after it ended, and only then");

    // Unsaved text survives another project being opened and a "no" to closing its tab.
    const pick = studio.getByLabel("Project", {exact:true}), shown = name => studio.getByLabel(name).filter({visible:true});
    await pick.selectOption({label:"Landing page"});
    await page.keyboard.press("Control+p");
    await page.getByRole("combobox", {name:"File or action"}).fill("about");
    await page.getByRole("option", {name:/^about\.html/}).waitFor();
    await page.keyboard.press("Enter");
    await shown("Editing about.html").click();
    await page.keyboard.insertText("my draft ");
    let asked = 0; page.on("dialog", d => {asked++; void d.dismiss()});
    await shown("Close about.html").click();
    await until(() => asked === 1, "closing a tab with unsaved text asks");
    await shown("Editing about.html").getByText("my draft").waitFor();
    await studio.getByRole("button", {name:"New project"}).click();
    await studio.getByLabel("Name of the new project").fill("Third");
    await studio.getByRole("button", {name:"Create", exact:true}).click();
    await studio.getByText("Tell the team what you want", {exact:false}).filter({visible:true}).waitFor();
    await shot("8-third");
    await pick.selectOption({label:"Landing page"});
    await shown("Editing about.html").getByText("my draft").waitFor();
    await page.keyboard.press("Control+s");
    await pick.selectOption({label:"My app"});
    console.log("PASS: unsaved text is never lost to a closed tab or another project");

    await page.setViewportSize({width:860, height:640}).catch(() => {});
    await shot("9-small");
    await page.setViewportSize({width:1280, height:850}).catch(() => {});

    await page.getByRole("button", {name:"3D world", exact:true}).click();
    await page.getByRole("button", {name:"Give work", exact:true}).waitFor();
    assert.ok(!await studio.isVisible());
    await page.getByRole("button", {name:"Studio", exact:true}).click();
    await studio.frameLocator("iframe:visible").getByRole("heading", {name:"Served by my app"}).waitFor();
    console.log("PASS: the 3D world and the Studio are one press apart and keep their state");
  } catch (error) {await shot("failure"); console.log((await page.locator("body").innerText()).slice(0, 1500)); throw error}
});
console.log("Screenshots: " + shots);
