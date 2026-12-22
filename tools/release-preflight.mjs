#!/usr/bin/env node
// Read-only release evidence check. This tool never builds, stages, or modifies files.
import {execFileSync} from "node:child_process";
import {existsSync,readFileSync,statfsSync,accessSync,constants} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

export const criticalPaths=[
  "package.json","package-lock.json","src-tauri/Cargo.toml","src-tauri/Cargo.lock",
  "src-tauri/tauri.conf.json","src-tauri/build.rs","src-tauri/src/main.rs","src-tauri/src/db.rs",
  "src-tauri/icons/icon.ico",
  "src/main.tsx","public/palace/campus-kit.glb","public/palace/headquarters.glb"
];
const runGit=(root,args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"],env:{...process.env,GIT_OPTIONAL_LOCKS:"0"}});
// Fixed executables and arguments avoid exposing command output or interpolating paths.
export function inspectEnvironment(root,{run=execFileSync,stat=statfsSync,access=accessSync,platform=process.platform,minBytes=2*1024**3}={}) {
  const checks=[];
  for(const [name,command,args] of [["Node","node",["--version"]],["npm",platform==="win32"?"npm.cmd":"npm",["--version"]],["Rust","rustc",["--version"]],["Cargo","cargo",["--version"]],["Git","git",["--version"]]]) {
    try {
      // Windows batch files require the command interpreter. Both command and arguments are fixed.
      const executable=platform==="win32"&&name==="npm"?"cmd.exe":command;
      const commandArgs=platform==="win32"&&name==="npm"?["/d","/s","/c","npm.cmd --version"]:args;
      const output=String(run(executable,commandArgs,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:15000,windowsHide:true})).trim();
      const version=output.match(/(?:^|[^0-9])v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/i);
      checks.push({name,state:version?"available":"unavailable",...(version?{version:version[1]}:{})});
    } catch(error) { checks.push({name,state:error?.code==="ENOENT"?"missing":"unavailable"}); }
  }
  try {
    const info=stat(root,{bigint:true});
    const available=BigInt(info.bavail)*BigInt(info.bsize);
    checks.push({name:"Selected drive capacity",state:available<BigInt(minBytes)?"low":"available",freeMiB:Number(available/1048576n)});
  } catch {checks.push({name:"Selected drive capacity",state:"unavailable"});}
  try { access(root,constants.W_OK); checks.push({name:"Selected directory write access",state:"available"}); }
  catch(error) {checks.push({name:"Selected directory write access",state:error?.code==="EACCES"||error?.code==="EPERM"?"denied":"unavailable"});}
  return checks;
}
export function inspectRelease(root, git=runGit) {
  const issues=[];
  let tracked,dirty,head;
  try {
    tracked=new Set(git(root,["ls-files","-z"]).split("\0").filter(Boolean));
    dirty=git(root,["status","--porcelain=v1","-z","--untracked-files=all"]).split("\0").filter(Boolean);
    head=git(root,["rev-parse","HEAD"]).trim();
  } catch { return ["Git state unavailable. Cannot establish reproducible sources."]; }
  for(const path of criticalPaths) {
    if(!existsSync(resolve(root,path)))issues.push("Missing required source or asset: "+path);
    else if(!tracked.has(path))issues.push("Required source or asset is not tracked: "+path);
  }
  // Untracked source is essential for reproducibility too. Ignore generated artifacts, local
  // databases and large user files. Do not print filenames outside the source tree.
  const source=/^(src\/|src-tauri\/(?:src\/|icons\/|capabilities\/|build\.rs$|Cargo\.(?:toml|lock)$|tauri\.[^/]*\.json$)|public\/|e2e\/|tools\/|package(?:-lock)?\.json$|vite\.config\.[^/]+$|tsconfig(?:\.[^/]+)?\.json$)/;
  const generated=/(^|\/)(?:target|dist|node_modules|gen|__pycache__)(?:\/|$)|\.(?:pyc|sqlite|sqlite3|db)$/i;
  function checkPath(path,code) {
    path=path.replaceAll("\\","/");
    if(source.test(path)&&!generated.test(path))
      issues.push((code==="??"?"Untracked":"Modified")+" release source: "+path);
  }
  for(let i=0;i<dirty.length;i++) {
    const record=dirty[i];
    const code=record.slice(0,2),path=record.slice(3).replaceAll("\\","/");
    checkPath(path,code);
    // In porcelain v1 -z, rename/copy entries carry a second NUL-terminated
    // original path. Both ends may affect the release, including moves out of scope.
    if(code.includes("R")||code.includes("C")) {
      if(i+1<dirty.length)checkPath(dirty[++i],code);
      else issues.push("Malformed Git rename or copy status. Cannot establish reproducible sources.");
    }
  }
  const evidence=resolve(root,"release-evidence.json");
  if(!existsSync(evidence))issues.push("Missing release-evidence.json with reviewed verification for this commit.");
  else {
    try {
      const value=JSON.parse(readFileSync(evidence,"utf8"));
      if(value.commit!==head)issues.push("Release evidence does not match the current commit.");
      for(const key of ["frontendTests","backendTests","desktopAcceptance","securityReview","migrationRestore","licenseReview"]) {
        if(value[key]?.status!=="pass" || typeof value[key]?.reference!=="string" || !value[key].reference.trim())
          issues.push("Release evidence missing a passing result and reference: "+key);
      }
    } catch {issues.push("Release evidence is unreadable or invalid JSON.");}
  }
  return issues;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=resolve(process.argv[2]||resolve(fileURLToPath(new URL("..",import.meta.url))));
  const issues=inspectRelease(root);
  const checks=inspectEnvironment(root);
  console.log("Environment probes (read-only; 2 GiB free-space advisory, not a build guarantee):");
  for(const check of checks)console.log(`- ${check.name}: ${check.state}${check.version?" ("+check.version+")":""}${check.freeMiB!==undefined?" ("+check.freeMiB+" MiB free)":""}`);
  if(issues.length) {
    console.log("Release preflight found "+issues.length+" blocker(s).");
    for(const issue of issues)console.log("- "+issue);
    process.exitCode=1;
  } else {
    console.log("Static release preflight passed. This does not run or independently verify the referenced checks.");
  }
}
