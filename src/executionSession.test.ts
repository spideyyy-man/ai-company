import { expect, it } from "vitest";
import { createExecutionSessions } from "./executionSession";
import type { Execution, RunRequest } from "./connectivityTypes";

const request={employeeId:"employee",workId:"work",accountId:"approved",workingDirectory:"D:\\project",prompt:"Review the code",permissionMode:"read_only" as const};
const identity={employee:"Reviewer",work:"Review",account:"Approved",runtime:"codex"};
const record:Execution={id:"test-record",account_id:"approved",employee_id:"employee",work_id:"work",runtime:"codex",working_directory:"D:\\project",permission_mode:"read_only",status:"failed",exit_code:1,output:"",error:"Test process failed"};

it("keeps a pinned pending run across subscribers and blocks duplicate submission",async()=>{
  let finish!:(r:Execution)=>void;
  const calls:RunRequest[]=[];
  const sessions=createExecutionSessions(r=>{calls.push(r);return new Promise(resolve=>{finish=resolve;});});
  sessions.update("world",request);
  const first=sessions.start("world",identity,7);
  const pending=sessions.get("world");
  expect(pending.pending).toBe(true);
  expect(sessions.get("world")).toBe(pending);
  sessions.update("world",{accountId:"different"});
  await sessions.start("world",identity);
  expect(calls).toHaveLength(1);
  expect(calls[0].workRevision).toBe(7);
  expect(calls[0].accountId).toBe("approved");
  const unsubscribe=sessions.subscribe(()=>{});unsubscribe();
  expect(sessions.get("world").pending).toBe(true);
  expect(sessions.get("other").pending).toBe(false);
  finish(record);await first;
  expect(sessions.get("world").result).toEqual(record);
  expect(sessions.get("world").pending).toBe(false);
});
it("surfaces invocation errors without inventing an execution record",async()=>{
  const sessions=createExecutionSessions(async()=>{throw "Access revoked.";});
  sessions.update("world",request);await sessions.start("world",identity);
  expect(sessions.get("world").error).toBe("Access revoked.");
  expect(sessions.get("world").result).toBeNull();
  expect(sessions.get("world").pending).toBe(false);
});
it("rejects blank inputs before calling the backend",async()=>{
  let calls=0;const sessions=createExecutionSessions(async()=>{calls++;return record;});
  sessions.update("world",{...request,prompt:"   "});await sessions.start("world",identity);
  expect(calls).toBe(0);expect(sessions.get("world").error).toContain("task instructions");
});
