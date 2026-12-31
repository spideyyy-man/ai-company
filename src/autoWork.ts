import {connectivity, ipc} from "./connectIpc";
import {errorMessage} from "./api";
import type {AccountGrant, ConnectedAccount} from "./connectivityTypes";

// Owner mode: given work starts at once on the company's AI and goes to review when it finishes.
export const ownerPrompt = "Do this assignment now, as the owner asked. Work in the current folder and save everything you make there. " +
  "Finish with a short note to the owner in plain language: what you did, which files to look at, and anything you could not do.";

export type AutoRun = {worldId: string; workId: string; title: string; project: string; employee: string; employeeId: string; state: "queued" | "working" | "ready" | "failed"; error?: string;
  note?: string; since?: number; step?: string; log?: string[]; executionId?: string; stopping?: boolean;
  /** A run that succeeded but has not reached review yet; trying again only hands it in. */
  finished?: string};

/** Running shell commands is the owner's choice per company; without it employees only read and write files. */
const commandKey = (worldId: string) => "ai-company.commands." + worldId;
export const commandsAllowed = (worldId: string) => {try {return localStorage.getItem(commandKey(worldId)) === "yes"} catch {return false}};
export const allowCommands = (worldId: string, allow: boolean) => {try {localStorage.setItem(commandKey(worldId), allow ? "yes" : "no")} catch {/* stays off */}};

type Usable = {runtime: string | null; provider_id: string; status: string; is_default?: boolean};
/** Claude and ChatGPT can do work, by sign-in or by API key; other providers' keys only write briefs. */
export const canWork = (a: Usable) => a.status === "connected" && (!!a.runtime || a.provider_id === "anthropic" || a.provider_id === "openai");
/** A sign-in (already paid for) is used before a pay-per-use key. */
export const pickAI = <T extends Usable>(list: T[]): T | undefined => {
  const usable = list.filter(canWork);
  return usable.find(a => a.runtime && a.is_default) ?? usable.find(a => a.runtime) ?? usable.find(a => a.is_default) ?? usable[0];
};

/** The account this employee works with: their default, else the company's connected AI (shared with them now). */
export async function accountFor(worldId: string, employeeId: string, accounts?: ConnectedAccount[]) {
  const grants: AccountGrant[] = await connectivity("connectivity_employee_accounts", {worldId, employeeId});
  const chosen = pickAI(grants);
  if (chosen) return chosen.account_id;
  const company = companyAI(accounts ?? await connectivity("connectivity_accounts", {worldId}), worldId);
  if (!company) return null;
  await connectivity("connectivity_grant_employee_account", {worldId, employeeId, accountId: company.id, makeDefault: !grants.some(g => g.is_default)});
  return company.id;
}

export function companyAI(accounts: ConnectedAccount[], worldId: string) {
  return pickAI(accounts.filter(a => a.world_id === worldId));
}

/** The line that says why: Codex logs a banner first, Claude prints its error as output. */
export function failReason(error?: string | null, output?: string | null) {
  const lines = ((error?.trim() || output?.trim()) ?? "").split("\n").map(l => l.trim()).filter(Boolean);
  return lines.find(l => l.startsWith("ERROR:")) ?? lines[0];
}

/** Handing work to a newly hired employee lets them submit it; a setting the owner has changed is left alone. */
async function allowSubmitting(worldId: string, id: string, name: string) {
  const policy = await ipc<{revision: number; canReport: boolean; versionBudget: number}>("palace_policy", {worldId, id});
  if (policy.canReport) return;
  if (policy.revision > 1) throw Error("Handing in results is turned off for " + name + ". Turn on project reports in their profile, then try again.");
  await ipc("palace_save_policy", {worldId, id, policy: {...policy, canReport: true, versionBudget: 20}});
}

function createAutoRuns() {
  const runs = new Map<string, AutoRun>();
  const listeners = new Set<() => void>();
  // One agent at a time per project folder, so two jobs never overwrite each other.
  const lanes = new Map<string, Promise<void>>();
  const tickets = new Map<string, symbol>();
  let snapshot: AutoRun[] = [];
  const emit = () => {snapshot = [...runs.values()]; listeners.forEach(l => l())};
  const publish = (run: AutoRun) => {runs.set(run.workId, run); emit()};
  const update = (workId: string, patch: Partial<AutoRun>) => {const run = runs.get(workId); if (run?.state === "working") publish({...run, ...patch})};
  const cancel = (worldId: string, executionId: string) => connectivity("connectivity_cancel_cli_execution", {worldId, executionId});

  /** Follows the live run so the owner sees its latest step; a stop asked for early is applied once the run exists. */
  async function watch(worldId: string, workId: string, live: () => boolean) {
    while (live()) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      if (!live()) return;
      try {
        const current = (await connectivity("connectivity_execution_history", {worldId, limit: 100, includeOutput: false})).find(r => r.work_id === workId && r.status === "running");
        if (!current) {update(workId, {}); continue}
        if (runs.get(workId)?.stopping) {await cancel(worldId, current.id); continue}
        const {output} = await connectivity("connectivity_execution_output", {worldId, executionId: current.id});
        if (live()) update(workId, {executionId: current.id, step: output.trim().split("\n").pop(), log: output.trim().split("\n").slice(-6)});
      } catch {/* progress is best effort; the run itself reports failures */}
    }
  }

  async function perform(base: Omit<AutoRun, "state">, employee: {id: string; name: string}, finished?: string) {
    const {worldId, workId, project, note = ""} = base;
    publish({...base, state: "working", since: Date.now()});
    const stopped = () => runs.get(workId)?.stopping;
    const halted = "You stopped it before it finished.";
    let live = false, done = finished;
    try {
      if (!done) {
        const accountId = await accountFor(worldId, employee.id);
        if (!accountId) throw Error("Connect an AI in AI connections so " + employee.name + " can start.");
        await allowSubmitting(worldId, employee.id, employee.name);
        const workingDirectory = await ipc<string>("company_work_folder", {worldId, project});
        // The backend only runs the revision the caller has seen.
        const {board} = await ipc<{board: {id: string; revision: number}[]}>("campus_snapshot", {worldId, previous: null});
        if (stopped()) throw Error(halted);
        live = true;
        void watch(worldId, workId, () => live);
        const result = await connectivity("connectivity_run_cli", {worldId, accountId, employeeId: employee.id, workId,
          workRevision: board.find(w => w.id === workId)?.revision, allowCommands: commandsAllowed(worldId),
          workingDirectory, prompt: note.trim() ? ownerPrompt + "\nThe owner sent your last version back with this note. Fix it:\n" + note.trim() : ownerPrompt, permissionMode: "workspace_write"});
        live = false;
        update(workId, {executionId: result.id});
        if (result.status === "cancelled") throw Error(halted);
        if (result.status === "timed_out") throw Error(employee.name + " was stopped after 2 hours. Anything saved so far is in the project folder.");
        if (result.status !== "succeeded") {
          if (!await connectivity("connectivity_cli_status", {accountId}).catch(() => true)) throw Error("Connect an AI again: the sign-in has expired.");
          throw Error(employee.name + " stopped before finishing: " + (failReason(result.error, result.output) ?? "no reason was given."));
        }
        done = result.id;
      }
      await ipc("palace_submit_run", {worldId, executionId: done});
      publish({...base, state: "ready"});
    } catch (e) {
      const error = errorMessage(e);
      // Keep a finished run only while handing it in can still work.
      publish({...base, state: "failed", error, executionId: runs.get(workId)?.executionId, finished: done && !/changed|already been submitted/i.test(error) ? done : undefined});
    } finally {
      live = false;
    }
  }

  return {
    list: () => snapshot,
    subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener)}},
    dismiss(workId: string) {runs.delete(workId); tickets.delete(workId); emit()},
    async stop(workId: string) {
      const run = runs.get(workId);
      if (run?.state === "queued") {tickets.delete(workId); publish({...run, state: "failed", error: "You removed it from the queue."}); return}
      if (run?.state !== "working") return;
      update(workId, {stopping: true});
      // If this fails the watcher asks again on its next pass.
      if (run.executionId) await cancel(run.worldId, run.executionId).catch(() => {});
    },
    /** Starts the work that was only waiting for an AI to be connected. */
    connected(worldId: string) {
      for (const run of snapshot) if (run.worldId === worldId && run.state === "failed" && /Connect an AI/.test(run.error ?? ""))
        void this.start(worldId, {id: run.workId, title: run.title, project: run.project}, {id: run.employeeId, name: run.employee}, run.note);
    },
    /** Starts in the background; the returned promise settles when the employee is done. */
    start(worldId: string, work: {id: string; title: string; project: string}, employee: {id: string; name: string}, ownerNote = "") {
      const previous = runs.get(work.id);
      if (previous?.state === "working" || previous?.state === "queued") return Promise.resolve();
      const base = {worldId, workId: work.id, title: work.title, project: work.project, employee: employee.name, employeeId: employee.id, note: ownerNote};
      const lane = worldId + "/" + work.project, ahead = lanes.get(lane), ticket = Symbol();
      tickets.set(work.id, ticket);
      if (ahead) publish({...base, state: "queued"});
      const run = () => tickets.get(work.id) === ticket ? perform(base, employee, previous?.finished) : Promise.resolve();
      const next: Promise<void> = (ahead ? ahead.then(run) : run()).finally(() => {if (lanes.get(lane) === next) lanes.delete(lane)});
      lanes.set(lane, next);
      return next;
    },
  };
}
export const autoRuns = createAutoRuns();

type Waiting = {id: string; title: string; project: string; owner: string; state: string; blockedBy?: string[]; deliveries: unknown[]; details?: {dependencies: string[]} | null};
/** Starts untouched work whose last prerequisite was just accepted. */
export async function startUnblocked(worldId: string, acceptedId: string, people: {id: string; name: string; status: string}[]) {
  const {board} = await ipc<{board: Waiting[]}>("campus_snapshot", {worldId, previous: null});
  for (const work of board) {
    const who = people.find(p => p.id === work.owner && p.status === "active");
    if (who && work.state === "ready" && !work.deliveries.length && !work.blockedBy?.length && work.details?.dependencies.includes(acceptedId))
      void autoRuns.start(worldId, work, who);
  }
}
