import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,readdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {criticalPaths,inspectRelease,inspectEnvironment} from "./release-preflight.mjs";

test("environment probes distinguish missing, unavailable, low disk and denied access without leaking output",()=>{
  const run=(command,args,options)=>{
    assert.equal(options.cwd,"C:\\path with spaces");
    if(command==="rustc")throw Object.assign(new Error("private path"),{code:"ENOENT"});
    if(command==="cargo")throw Object.assign(new Error("private path"),{code:"EACCES"});
    return command==="node"?"v22.16.0":"private path 1.2.3";
  };
  const checks=inspectEnvironment("C:\\path with spaces",{platform:"win32",run,stat:()=>({bavail:10n,bsize:1024n}),access:()=>{throw Object.assign(new Error("private path"),{code:"EACCES"});}});
  assert.equal(checks.find(c=>c.name==="Rust").state,"missing");
  assert.equal(checks.find(c=>c.name==="Node").version,"22.16.0");
  assert.equal(checks.find(c=>c.name==="Cargo").state,"unavailable");
  assert.equal(checks.find(c=>c.name==="Selected drive capacity").state,"low");
  assert.equal(checks.find(c=>c.name==="Selected directory write access").state,"denied");
  assert.ok(!JSON.stringify(checks).includes("private path"));
});
test("missing or inaccessible selected paths report unavailable probes",()=>{
  const error=()=>{throw Object.assign(new Error("missing"),{code:"ENOENT"});};
  const checks=inspectEnvironment("missing folder",{run:error,stat:error,access:error});
  assert.equal(checks.find(c=>c.name==="Selected drive capacity").state,"unavailable");
  assert.equal(checks.find(c=>c.name==="Selected directory write access").state,"unavailable");
});

test("fails closed for untracked assets, changed source and missing evidence",()=>{
  const root=mkdtempSync(join(tmpdir(),"aic-release-"));
  try {
    for(const path of criticalPaths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),"fixture");}
    const tracked=criticalPaths.filter(p=>!p.endsWith("campus-kit.glb"));
    const git=(_root,args)=>args[0]==="ls-files"?tracked.join("\0")+"\0":
      args[0]==="status"?" M src/main.tsx\0?? src/new.ts\0":"abc123";
    const issues=inspectRelease(root,git);
    assert.ok(issues.some(v=>v.includes("not tracked: public/palace/campus-kit.glb")));
    assert.ok(issues.includes("Modified release source: src/main.tsx"));
    assert.ok(issues.includes("Untracked release source: src/new.ts"));
    assert.ok(issues.some(v=>v.includes("Missing release-evidence")));
    assert.deepEqual(inspectRelease(root,()=>{throw Error("no git")}),["Git state unavailable. Cannot establish reproducible sources."]);
  } finally {rmSync(root,{recursive:true,force:true});}
});
test("requires same commit and complete referenced passing evidence",()=>{
  const root=mkdtempSync(join(tmpdir(),"aic-release-"));
  try {
    for(const path of criticalPaths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),"fixture");}
    const git=(_root,args)=>args[0]==="ls-files"?criticalPaths.join("\0")+"\0":args[0]==="status"?"":"abc123";
    writeFileSync(join(root,"release-evidence.json"),JSON.stringify({commit:"old"}));
    assert.ok(inspectRelease(root,git).some(v=>v.includes("does not match")));
    const keys=["frontendTests","backendTests","desktopAcceptance","securityReview","migrationRestore","licenseReview"];
    writeFileSync(join(root,"release-evidence.json"),JSON.stringify({commit:"abc123",...Object.fromEntries(keys.map(k=>[k,{status:"pass",reference:"fixture"}]))}));
    assert.deepEqual(inspectRelease(root,git),[]);
  } finally {rmSync(root,{recursive:true,force:true});}
});
test("checks both paths of a rename and build configuration without flagging generated files",()=>{
  const root=mkdtempSync(join(tmpdir(),"aic-release-"));
  try {
    for(const path of criticalPaths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),"fixture");}
    const records=["R  archived/old.ts","src/old.ts","?? src-tauri/build.rs","?? src-tauri/capabilities/custom.json",
      "?? src-tauri/icons/logo.png"," M src-tauri/Cargo.toml","?? src-tauri/tauri.windows.conf.json",
      " M tsconfig.node.json"," M vite.config.ts","?? src-tauri/target/output","?? src-tauri/gen/schema.json","?? tools/__pycache__/asset.pyc"];
    const git=(_root,args)=>args[0]==="ls-files"?criticalPaths.join("\0")+"\0":args[0]==="status"?records.join("\0")+"\0":"abc123";
    const issues=inspectRelease(root,git);
    for(const path of ["src/old.ts","src-tauri/build.rs","src-tauri/capabilities/custom.json","src-tauri/icons/logo.png",
      "src-tauri/Cargo.toml","src-tauri/tauri.windows.conf.json","tsconfig.node.json","vite.config.ts"])
      assert.ok(issues.some(v=>v.endsWith(path)),path);
    assert.ok(!issues.some(v=>/archived\/old|target\/output|gen\/schema|__pycache__/.test(v)));
  } finally {rmSync(root,{recursive:true,force:true});}
});
test("actual git inspection leaves the checkout, index and evidence unchanged",()=>{
  const root=mkdtempSync(join(tmpdir(),"aic-release-"));
  try {
    const run=(...args)=>execFileSync("git",args,{cwd:root,stdio:"pipe",env:{...process.env,GIT_OPTIONAL_LOCKS:"0"}});
    run("init","-q");
    for(const path of criticalPaths){mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),"fixture");}
    run("add","--all");
    run("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","fixture");
    writeFileSync(join(root,"src/main.tsx"),"changed");
    const beforeIndex=readFileSync(join(root,".git","index"));
    const beforeContent=readFileSync(join(root,"src/main.tsx"));
    const beforeNames=readdirSync(root).sort();
    const result=inspectRelease(root);
    assert.ok(result.includes("Modified release source: src/main.tsx"));
    assert.deepEqual(readFileSync(join(root,".git","index")),beforeIndex);
    assert.deepEqual(readFileSync(join(root,"src/main.tsx")),beforeContent);
    assert.deepEqual(readdirSync(root).sort(),beforeNames);
  } finally {rmSync(root,{recursive:true,force:true});}
});
