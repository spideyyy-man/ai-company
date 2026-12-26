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
  accounts = [{id: "other", world_id: "x", auth_kind: "cli", runtime: "codex", provider_id: "openai", status: "connected"}, {id: "cli", world_id: "w", auth_kind: "cli", runtime: "codex", provider_id: "openai", status: "connected"}];
  expect(await accountFor("w", "e")).toBe("cli");
  expect(calls.at(-1)).toEqual(["connectivity_grant_employee_account", {worldId: "w", employeeId: "e", accountId: "cli", makeDefault: false}]);
});

test("returns nothing when no AI is signed in", async () => {
  grants = []; accounts = [{id: "cli", world_id: "w", auth_kind: "cli", runtime: "codex", provider_id: "openai", status: "needs_auth"}];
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

test("accepting work starts only the untouched work that was waiting on it", async () => {
  const {autoRuns, startUnblocked} = await import("./autoWork");
  const {ipc} = await import("./connectIpc");
  grants = []; accounts = [];
  const work = (id: string, over = {}) => ({id, title: id, project: "p-" + id, owner: "e", state: "ready", deliveries: [], blockedBy: [], details: {dependencies: ["first"]}, ...over});
  vi.mocked(ipc).mockResolvedValueOnce({board: [work("next"), work("still-blocked", {blockedBy: ["x"]}), work("unrelated", {details: {dependencies: []}}), work("redone", {deliveries: [1]})]});
  await startUnblocked("w", "first", [{id: "e", name: "E", status: "active"}]);
  const started = autoRuns.list().map(r => r.workId);
  expect(started).toContain("next");
  for (const id of ["still-blocked", "unrelated", "redone"]) expect(started).not.toContain(id);
});

test("uses a sign-in before a key, and never a key that cannot do work", async () => {
  const {pickAI} = await import("./autoWork");
  const key = {runtime: null, provider_id: "openai", status: "connected", is_default: true};
  const signIn = {runtime: "claude_code", provider_id: "anthropic", status: "connected"};
  expect(pickAI([key, signIn])).toBe(signIn);
  expect(pickAI([key])).toBe(key);
  expect(pickAI([{...key, provider_id: "groq"}, {...signIn, status: "needs_auth"}])).toBeUndefined();
});
