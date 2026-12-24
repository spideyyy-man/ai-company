import {connectivity, ipc} from "./connectIpc";
import {errorMessage} from "./api";
import type {AccountGrant, ConnectedAccount} from "./connectivityTypes";

// Owner mode: given work starts at once on the company's AI and goes to review when it finishes.
export const ownerPrompt = "Do this assignment now, as the owner asked. Work in the current folder and save everything you make there. " +
  "Finish with a short note to the owner in plain language: what you did, which files to look at, and anything you could not do.";

export type AutoRun = {worldId: string; workId: string; title: string; project: string; employee: string; employeeId: string; state: "working" | "ready" | "failed"; error?: string};

/** The account this employee works with: their default, else the company's signed-in AI (shared with them now). */
export async function accountFor(worldId: string, employeeId: string, accounts?: ConnectedAccount[]) {
  const grants: AccountGrant[] = await connectivity("connectivity_employee_accounts", {worldId, employeeId});
  const usable = grants.filter(g => g.runtime && g.status === "connected");
  const chosen = usable.find(g => g.is_default) ?? usable[0];
  if (chosen) return chosen.account_id;
  const company = (accounts ?? await connectivity("connectivity_accounts", {worldId}))
    .find(a => a.world_id === worldId && a.auth_kind === "cli" && a.status === "connected");
  if (!company) return null;
  await connectivity("connectivity_grant_employee_account", {worldId, employeeId, accountId: company.id, makeDefault: !grants.some(g => g.is_default)});
  return company.id;
}

export function companyAI(accounts: ConnectedAccount[], worldId: string) {
  return accounts.find(a => a.world_id === worldId && a.auth_kind === "cli" && a.status === "connected");
}

/** The line that says why: Codex logs a banner first, Claude prints its error as output. */
export function failReason(error?: string | null, output?: string | null) {
  const lines = ((error?.trim() || output?.trim()) ?? "").split("\n").map(l => l.trim()).filter(Boolean);
  return lines.find(l => l.startsWith("ERROR:")) ?? lines[0];
}

/** Handing work to an employee allows them to submit it for review (new employees start with this off). */
async function allowSubmitting(worldId: string, id: string) {
  const policy = await ipc<{canReport: boolean; versionBudget: number}>("palace_policy", {worldId, id});
  if (!policy.canReport) await ipc("palace_save_policy", {worldId, id, policy: {...policy, canReport: true, versionBudget: 20}});
}

function createAutoRuns() {
  const runs = new Map<string, AutoRun>();
  const listeners = new Set<() => void>();
  let snapshot: AutoRun[] = [];
  const publish = (run: AutoRun) => {runs.set(run.workId, run); snapshot = [...runs.values()]; listeners.forEach(l => l())};
  return {
    list: () => snapshot,
    subscribe(listener: () => void) {listeners.add(listener); return () => {listeners.delete(listener)}},
    dismiss(workId: string) {runs.delete(workId); snapshot = [...runs.values()]; listeners.forEach(l => l())},
    /** Starts in the background; the returned promise settles when the employee is done. */
    async start(worldId: string, work: {id: string; title: string; project: string}, employee: {id: string; name: string}, ownerNote = "") {
      if (runs.get(work.id)?.state === "working") return;
      publish({worldId, workId: work.id, title: work.title, project: work.project, employee: employee.name, employeeId: employee.id, state: "working"});
      try {
        const accountId = await accountFor(worldId, employee.id);
        if (!accountId) throw Error("Connect an AI in AI connections so " + employee.name + " can start.");
        await allowSubmitting(worldId, employee.id);
        const workingDirectory = await ipc<string>("company_work_folder", {worldId, project: work.project});
        // The backend only runs the revision the caller has seen.
        const {board} = await ipc<{board: {id: string; revision: number}[]}>("campus_snapshot", {worldId, previous: null});
        const result = await connectivity("connectivity_run_cli", {worldId, accountId, employeeId: employee.id, workId: work.id,
          workRevision: board.find(w => w.id === work.id)?.revision,
          workingDirectory, prompt: ownerNote.trim() ? ownerPrompt + "\nThe owner sent your last version back with this note. Fix it:\n" + ownerNote.trim() : ownerPrompt, permissionMode: "workspace_write"});
        if (result.status !== "succeeded") throw Error(employee.name + " stopped before finishing" + ": " + (failReason(result.error, result.output) ?? "no reason was given."));
        await ipc("palace_submit_run", {worldId, executionId: result.id});
        publish({worldId, workId: work.id, title: work.title, project: work.project, employee: employee.name, employeeId: employee.id, state: "ready"});
      } catch (e) {
        publish({worldId, workId: work.id, title: work.title, project: work.project, employee: employee.name, employeeId: employee.id, state: "failed", error: errorMessage(e)});
      }
    },
  };
}
export const autoRuns = createAutoRuns();
