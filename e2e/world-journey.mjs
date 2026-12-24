// Shared by the isolated Edge harness and the real WebView2 / SQLite journey.
import assert from "node:assert/strict";
import path from "node:path";

export async function activePlots(page, ids) {
  await page.waitForFunction(expected => {
    const flags = [...document.querySelectorAll(".atlas-flag[data-world-id]")];
    return expected.every(id => flags.some(f => f.dataset.worldId === id && f.dataset.plot &&
      Number(f.dataset.hitX) > 0 && Number(f.dataset.hitY) > 0));
  }, ids);
  const plots = await page.evaluate(() => Object.fromEntries(
    [...document.querySelectorAll(".atlas-flag[data-world-id]")].map(f => [f.dataset.worldId, f.dataset.plot])));
  assert.deepEqual(Object.keys(plots).sort(), [...ids].sort(), "Only active companies appear");
  assert.equal(new Set(Object.values(plots)).size, ids.length, "Separate property locations");
  return plots;
}

export async function enterProperty(page, id, name) {
  const canvas = page.locator(".world-atlas canvas");
  await canvas.scrollIntoViewIfNeeded();
  const hit = await page.evaluate(id => {
    const el = [...document.querySelectorAll(".atlas-flag")].find(el => el.dataset.worldId === id);
    return { x: Number(el.dataset.hitX), y: Number(el.dataset.hitY) };
  }, id);
  await canvas.click({ position: hit });
  await page.getByRole("heading", { name, exact: true }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("ai-company.last-active-world")), id);
  assert.equal(await page.locator(".world-atlas canvas").count(), 0, "Directory unmounts on entry");
}

export async function walkHeadquarters(page, output) {
  const viewport = page.locator(".pal-viewport");
  const canvas = viewport.locator("canvas");
  await page.waitForFunction(() => {
    const data = document.querySelector(".pal-viewport canvas")?.dataset;
    return data?.headquarters === "true" && data.zone === "property" && data.travelling === "false";
  });
  await viewport.scrollIntoViewIfNeeded();
  const capture = name => viewport.screenshot({path:path.join(output, name + ".png")});
  const pose = () => canvas.evaluate(el => el.dataset.position.split(",").map(Number));
  async function walk(key, axis, value, direction) {
    await canvas.focus();
    await page.keyboard.down(key);
    try {
      // The page releases the key itself on arrival: a release sent from here lands late and overshoots.
      await page.waitForFunction(([axis, target, sign, key]) => {
        const data = document.querySelector(".pal-viewport canvas").dataset;
        const arrived = sign * (Number(data.position.split(",")[axis]) - target) >= 0;
        if (arrived) window.dispatchEvent(new KeyboardEvent("keyup", {key}));
        return arrived;
      }, [axis, value, direction, key], { timeout: 30000 }).catch(async error => {
        console.log("WALKSTOP", key, axis, value, direction, await canvas.evaluate(c => JSON.stringify(c.dataset)));
        throw error;
      });
    } finally {
      await page.keyboard.up(key);
    }
  }

  // Log each actual camera update. A snapped destination cannot satisfy this test.
  await canvas.evaluate(el => {
    window.routeTrace = [];
    const observer = new MutationObserver(() => {
      const [x, y, z] = el.dataset.position.split(",").map(Number);
      window.routeTrace.push({ x, y, z, zone: el.dataset.zone, guided: el.dataset.travelling });
    });
    observer.observe(el, {attributes:true, attributeFilter:["data-position"]});
    window.endTrace = () => observer.disconnect();
  });

  await walk("w", 2, 14.5, -1);
  await capture("entrance");
  await walk("d", 0, 2, 1);
  await walk("w", 2, 11.3, -1);
  // Keep pressing into the glass for additional telemetry ticks after first contact.
  await page.keyboard.down("w");
  try {
    const start = await page.evaluate(() => window.routeTrace.length);
    await page.waitForFunction(n => window.routeTrace.length >= n + 5, start);
    const [x, , z] = await pose();
    assert.ok(x > 1.3 && z >= 10.8 && z <= 11.3, "The facade blocks lateral entry: " + [x,z]);
    assert.equal(await canvas.getAttribute("data-zone"), "property");
  } finally {
    await page.keyboard.up("w");
  }
  await walk("a", 0, .35, -1);
  await walk("w", 2, 7.9, -1);
  const directory = page.getByRole("region", {name:"Lobby directory"});
  await directory.waitFor();
  assert.equal(await canvas.getAttribute("data-zone"), "lobby");
  await capture("lobby");
  await directory.screenshot({path:path.join(output,"lobby-directory.png")});

  const search = directory.getByLabel("Find a department");
  await search.fill("Backend");
  await directory.getByRole("button", {name:/Visit Backend Engineering/}).waitFor();
  assert.equal(await directory.getByRole("button", {name:/Visit UI Design/}).count(), 0);
  await search.fill("");
  await directory.getByRole("button", {name:/Visit UI Design/}).waitFor();
  await walk("s", 2, 12, 1);
  assert.equal(await canvas.getAttribute("data-zone"), "property");
  const trace = await page.evaluate(() => {window.endTrace(); return window.routeTrace;});
  const crossings = trace.filter((p,i) => i && p.zone !== trace[i-1].zone);
  assert.deepEqual(crossings.map(p => p.zone), ["lobby","property"]);
  assert.ok(crossings.every(p => Math.abs(p.x) < 1.3 && Math.abs(p.z - 10.5) < 1));
  assert.ok(trace.every((p,i) => p.guided === "false" &&
    (!i || Math.hypot(p.x-trace[i-1].x,p.z-trace[i-1].z) < 1.2)), "Continuous, unguided motion");
  console.log("PASS: walk, collision, lobby search, reverse walk", trace.length, "samples", JSON.stringify(crossings));
}

// Run via node e2e/campus-visual.mjs --engineering against the populated offline fixture.
export async function visitEngineering(page, output) {
  const viewport = page.locator(".pal-viewport");
  const canvas = viewport.locator("canvas");
  const button = name => page.getByRole("button", {name, exact:true});
  const capture = (target, name) => target.screenshot({path:path.join(output, name + ".png")});
  const settled = (zone, floor) => page.waitForFunction(([zone, floor]) => {
    const d = document.querySelector(".pal-viewport canvas")?.dataset;
    return d?.headquarters === "true" && d.travelling === "false" && d.zone === zone && d.floor === floor;
  }, [zone, floor]);
  await settled("property", "0");
  await button("Campus map").click();
  await button("Lobby").click();
  await settled("lobby", "0");
  const directory = page.getByRole("region", {name:"Lobby directory"});
  await directory.waitFor();
  const lift = page.getByLabel("Headquarters floor", {exact:true});
  const samples = [];
  for(let i=0;i<4;i++){
    if(i){
      await lift.selectOption("0");
      await settled("lobby","0");
    }
    await lift.selectOption("1");
    await settled("gallery","1");
    assert.equal(await canvas.count(),1);
    samples.push(await canvas.evaluate(async el=>{
      // Wait for the renderer to publish several post-transition telemetry frames.
      const fresh=await new Promise(resolve=>{
        let ticks=0,stable=0,previous="";
        const timer=setTimeout(()=>{observer.disconnect();resolve(false)},10000);
        const observer=new MutationObserver(()=>{
          const signature=[el.dataset.geometries,el.dataset.textures,el.dataset.drawCalls].join("/");
          stable=signature===previous ? stable+1 : 0;
          previous=signature;
          // Texture uploads and disposals can span several telemetry intervals.
          if(++ticks>=10 && stable>=4){clearTimeout(timer);observer.disconnect();resolve(true)}
        });
        observer.observe(el,{attributes:true,attributeFilter:["data-position"]});
      });
      if(!fresh)throw new Error("Renderer telemetry stalled during lift travel");
      const {geometries,textures,drawCalls,triangles}=el.dataset;
      return {geometries:+geometries,textures:+textures,drawCalls:+drawCalls,triangles:+triangles};
    }));
  }
  console.log("Gallery renderer samples",JSON.stringify(samples));
  for(const key of ["geometries","textures"]){
    assert.ok(samples[1][key]>0 && samples.at(-1)[key]<=samples[1][key],"Renderer count after warmup: "+key);
  }
  await capture(viewport, "upper-gallery");
  await directory.getByRole("button", {name:/Visit Backend Engineering/}).click();
  await settled("department", "1");
  await capture(viewport, "engineering");
  const box=await canvas.boundingBox();
  const card=page.locator("aside.pw-inspector");
  // Screen offset scales with viewport height for the fixed vertical field of view.
  for(const [side,name] of [[-1,"Mira Shah"],[1,"Lin Roy"]]){
    await canvas.click({position:{x:box.width/2+side*box.height*.58,y:box.height*.67}});
    await card.getByRole("heading",{name,exact:true}).waitFor({timeout:10000});
    if(side===-1)await capture(card,"selected-station");
    await button("Close employee card").click();
    await card.waitFor({state:"detached"});
  }
  console.log("PASS: both physical station selections");
  const stations = page.getByRole("group", {name:"Employee stations"});
  await stations.getByRole("button", {name:/Lin Roy/}).waitFor();
  assert.equal(await stations.getByRole("button").count(), 2);
  assert.equal(await stations.getByRole("button", {name:/Robin Das/}).count(), 0);
  await capture(stations, "engineering-roster");
  await page.getByLabel("Search employee stations").fill("Mira");
  await stations.getByRole("button", {name:/Lin Roy/}).waitFor({state:"hidden"});
  await stations.getByRole("button", {name:/Mira Shah/}).click();
  const profile = page.locator(".pw-inspector");
  await profile.getByRole("heading", {name:"Mira Shah", exact:true}).waitFor();
  await profile.locator("summary").filter({hasText:/^Assigned work$/}).click();
  await profile.getByRole("button",{name:"Open assignment: Verify API contract",exact:true}).waitFor();
  assert.equal(await profile.getByText(/Review typography/).count(), 0);
  await capture(profile, "engineering-profile");
  await profile.getByRole("button", {name:"Back to Backend Engineering", exact:true}).click();
  await settled("department", "1");
  assert.equal(await page.getByLabel("View department", {exact:true}).inputValue(), "dept2");
  assert.equal(await canvas.count(), 1);
  await button("Open department desk").click();
  const desk = page.getByRole("region", {name:"Department desk"});
  await desk.getByRole("heading", {name:"Verify API contract", exact:true}).waitFor();
  await desk.getByText(/Mira Shah.*Release review/).waitFor();
  assert.equal(await desk.getByRole("heading", {name:"Review typography"}).count(), 0);
  await capture(desk, "engineering-desk");
  await button("Headquarters lobby").click();
  await settled("lobby", "0");
  await desk.waitFor({state:"detached"});
  await button("World directory").click();
  await canvas.waitFor({state:"detached"});
  console.log("PASS: upper floor, Engineering stations, employee work, scoped desk, lobby and directory return");
}
