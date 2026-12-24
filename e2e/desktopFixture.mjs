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

export const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ai-company-acceptance-"));
const repoExe = path.resolve(import.meta.dirname, "../src-tauri/target/debug/ai-company.exe");
const isolatedExe = path.resolve(process.env.USERPROFILE, "Documents/Codex/ai-company-e2e-target/debug/ai-company.exe");
const exe = process.env.E2E_EXE ? path.resolve(process.env.E2E_EXE) : repoExe;
assert.ok(exe === repoExe || exe === isolatedExe, "Only the repository or isolated test debug build is allowed.");
const codexHome = fs.mkdtempSync(path.join(scratch, "codex-"));
export async function visit(check, { databaseDirectory = path.join(scratch, "db") } = {}) {
  const resolvedDatabaseDirectory = path.resolve(databaseDirectory);
  assert.ok(resolvedDatabaseDirectory.startsWith(scratch + path.sep), "Database fixture must remain inside the disposable directory.");
  const fixtureDb = path.join(resolvedDatabaseDirectory, "company.sqlite");
  assert.ok(fs.readFileSync(exe).includes("AI_COMPANY_TEST_DIR"),
    "Refusing a build without the debug-only test directory setting.");
  const portServer = net.createServer();
  portServer.listen(0, "127.0.0.1");
  await once(portServer, "listening");
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));
  const app = spawn(exe, [], { windowsHide: true, env: {
    ...process.env, PROJECT_OS_AUTOMATIC: "0", AI_COMPANY_TEST_DIR: resolvedDatabaseDirectory,
    CODEX_HOME: codexHome, CODEX_API_KEY: undefined, OPENAI_API_KEY: undefined,
    CLAUDE_CONFIG_DIR: path.join(scratch, "claude"), WEBVIEW2_USER_DATA_FOLDER: path.join(scratch, "webview"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: (process.env.E2E_WEBGL ? "" : "--disable-webgl ") + "--remote-debugging-port=" + port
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

// The app opens inside a company; other companies are picked with the header switcher.
export async function openCompany(page, name) {
  await page.getByRole("combobox", {name:"Switch company"}).selectOption({label:name});
  await page.getByRole("heading", {name, exact:true}).waitFor();
}
