// Run from the repository root against a freshly built debug app: E2E_WEBGL=1 node e2e/walk-physics.mjs
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { visit } from "./desktopFixture.mjs";

await visit(async page => {
  const canvas = page.locator(".pal-viewport canvas");
  await canvas.waitFor();
  const at = async () => (await canvas.getAttribute("data-position")).split(",").map(Number);
  await page.waitForFunction(() => document.querySelector(".pal-viewport canvas")?.dataset.position);
  const box = await canvas.boundingBox();
  // An empty patch of the view, clear of the floating panels; never clicked.
  await page.mouse.move(box.x + box.width * .5, box.y + box.height * .62);
  const start = await at();

  // One violent flick: it may queue only so far and never outrun a run.
  await page.mouse.wheel(0, -60000);
  let last = start, lastTime = Date.now(), fastest = 0;
  for (let i = 0; i < 30; i++) {
    await delay(150);
    const now = await at(), time = Date.now();
    fastest = Math.max(fastest, Math.hypot(now[0] - last[0], now[2] - last[2]) / ((time - lastTime) / 1000));
    last = now; lastTime = time;
  }
  const flick = Math.hypot(last[0] - start[0], last[2] - start[2]);
  assert.ok(flick > 2, "scrolling walks without clicking the view first (moved " + flick.toFixed(2) + " m)");
  assert.ok(flick <= 8.05, "one flick is limited to 8 m (moved " + flick.toFixed(2) + " m)");
  assert.ok(fastest < 14, "a flick never outruns a run (peak " + fastest.toFixed(1) + " m/s sampled)");
  console.log("PASS: scroll walks unclicked, one flick moved " + flick.toFixed(2) + " m, peak " + fastest.toFixed(1) + " m/s");

  // Scrolling the other way stops the glide at once and walks back.
  await page.mouse.wheel(0, -60000);
  await delay(120);
  await page.mouse.wheel(0, 150);
  await delay(2500);
  const turned = await at();
  assert.ok(Math.hypot(turned[0] - last[0], turned[2] - last[2]) < 4, "a reverse scroll cancels the rest of a glide");
  console.log("PASS: reverse scroll cancels a glide");

  // Hammering the wheel can never leave the grounds or sink into anything solid.
  for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, -60000); await delay(250); }
  await delay(2500);
  const far = await at();
  const zone = await canvas.getAttribute("data-zone");
  assert.ok(Math.abs(far[0]) <= 20 && far[2] <= 35 && far[2] > -200, "the walker stays on the grounds: " + far.join(","));
  await page.mouse.wheel(0, -60000);
  await delay(2000);
  const stuck = await at();
  assert.ok(Math.hypot(stuck[0] - far[0], stuck[2] - far[2]) < .05, "the far boundary stops the walker: " + far.join(",") + " -> " + stuck.join(","));
  console.log("PASS: forty flicks end at the boundary in " + zone + " at " + far.join(","));
});
