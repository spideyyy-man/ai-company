// Screenshots of fixed 3D views, for judging rendering changes by eye. Needs E2E_WEBGL=1.
import path from "node:path";
import { scratch, visit, openCompany } from "./desktopFixture.mjs";

const worldId = crypto.randomUUID();
const ipc = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});

await visit(async page => {
  await ipc(page, "palace_create_world", {id:worldId, name:"Shots", description:"Disposable", template:"operations"});
  await page.reload();
  await page.getByRole("heading", {name:"AI Company", exact:true}).waitFor();
  await openCompany(page, "Shots");
  await page.getByRole("button", {name:"3D world", exact:true}).click();
  const canvas = page.locator(".pal-viewport canvas");
  await page.waitForFunction(() => document.querySelector(".pal-viewport canvas")?.dataset.campusAssets === "true");
  const shot = async name => {
    await page.waitForTimeout(5000);
    await canvas.screenshot({path:path.join(scratch, name + ".png")});
    console.log(name, await canvas.evaluate(c => JSON.stringify({w:c.width, h:c.height, ...c.dataset})));
  };
  await shot("arrival");
  await page.getByRole("button", {name:"Valley terrace", exact:true}).click();
  await shot("lake");
  await page.getByRole("button", {name:/^Enter Operations/}).click();
  await shot("room");
  await page.getByRole("button", {name:"Talk to the director", exact:true}).click();
  await page.getByRole("button", {name:"Close desk", exact:true}).click();
  await shot("director");
  const pace = await page.evaluate(async () => { const t = []; while (t.length < 61) t.push(await new Promise(r => requestAnimationFrame(r))); return (t[60] - t[0]) / 60; });
  console.log("FRAME", pace.toFixed(1), "ms", await canvas.evaluate(c => c.dataset.occlusion + " " + c.dataset.frameMs));
  await page.getByRole("button", {name:"World", exact:true}).click();
  await page.locator(".world-atlas canvas").waitFor();
  await page.waitForTimeout(9000);
  await page.locator(".world-atlas").screenshot({path:path.join(scratch, "atlas.png")});
  console.log("SHOTS", scratch);
});
