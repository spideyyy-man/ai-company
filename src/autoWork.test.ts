import {beforeEach, expect, test, vi} from "vitest";

const calls: [string, Record<string, unknown>][] = [];
let grants: unknown[] = [], accounts: unknown[] = [];
vi.mock("./connectIpc", () => ({
  ipc: vi.fn(), connectivity: vi.fn(async (command: string, args: Record<string, unknown>) => {
    calls.push([command, args]);
    return command === "connectivity_employee_accounts" ? grants : command === "connectivity_accounts" ? accounts : undefined;
  }),
}));
const {accountFor, failReason} = await import("./autoWork");
beforeEach(() => {calls.length = 0});

test("uses the employee's own default AI first", async () => {
  grants = [{account_id: "b", runtime: "codex", status: "connected", is_default: false}, {account_id: "a", runtime: "claude_code", status: "connected", is_default: true}];
  expect(await accountFor("w", "e")).toBe("a");
  expect(calls.map(c => c[0])).toEqual(["connectivity_employee_accounts"]);
});

test("shares the company's signed-in AI when the employee has none", async () => {
  grants = [{account_id: "key", runtime: null, status: "connected", is_default: true}];
  accounts = [{id: "other", world_id: "x", auth_kind: "cli", status: "connected"}, {id: "cli", world_id: "w", auth_kind: "cli", status: "connected"}];
  expect(await accountFor("w", "e")).toBe("cli");
  expect(calls.at(-1)).toEqual(["connectivity_grant_employee_account", {worldId: "w", employeeId: "e", accountId: "cli", makeDefault: false}]);
});

test("returns nothing when no AI is signed in", async () => {
  grants = []; accounts = [{id: "cli", world_id: "w", auth_kind: "cli", status: "needs_auth"}];
  expect(await accountFor("w", "e")).toBeNull();
});

test("shows the line that explains a failed run", () => {
  expect(failReason("banner\nERROR: usage limit", "")).toBe("ERROR: usage limit");
  expect(failReason(null, "Usage limit reached\nmore")).toBe("Usage limit reached");
  expect(failReason(null, "")).toBeUndefined();
});

test("a second job on the same project waits, and can be removed from the queue", async () => {
  const {autoRuns} = await import("./autoWork");
  grants = []; accounts = [];
  const first = autoRuns.start("w", {id: "1", title: "One", project: "p"}, {id: "e", name: "E"});
  const second = autoRuns.start("w", {id: "2", title: "Two", project: "p"}, {id: "e", name: "E"});
  expect(autoRuns.list().find(r => r.workId === "2")?.state).toBe("queued");
  await autoRuns.stop("2");
  await Promise.all([first, second]);
  expect(autoRuns.list().find(r => r.workId === "1")?.error).toMatch(/Connect an AI/);
  expect(autoRuns.list().find(r => r.workId === "2")?.error).toMatch(/removed it from the queue/);
});
