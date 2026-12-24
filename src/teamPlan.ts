import {connectivity, ipc} from "./connectIpc";
import {accountFor, failReason} from "./autoWork";

export type TeamTask = {employeeId: string; title: string; brief: string};
type Member = {id: string; name: string; role: string};
const clip = (s: string, max: number) => Array.from(s.trim()).slice(0, max).join("");

export const planPrompt = (job: string, members: Member[]) =>
  "You lead a team. Split the job below into at most " + Math.min(5, members.length) + " tasks for these teammates, in the order they should be done; " +
  "each task builds on the files the earlier ones saved. Give each person at most one task, and leave people out if they are not needed.\n" +
  members.map(m => "- " + m.name + " (" + m.role + ")").join("\n") + "\nJob: " + job.trim() +
  '\nReply with ONLY a JSON array of objects with the keys "assignee" (a name from the list), "title" and "brief". Do not do the work and do not write files.';

/** Reads the lead's reply; anything naming someone outside the team or missing text is dropped. */
export function parsePlan(reply: string, members: Member[]): TeamTask[] {
  let rows: unknown;
  try {rows = JSON.parse(reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1))} catch {return []}
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row => {
    const {assignee, title, brief} = (row ?? {}) as Record<string, unknown>;
    if (typeof assignee !== "string" || typeof title !== "string" || typeof brief !== "string" || !title.trim() || !brief.trim()) return [];
    const who = members.find(m => m.name.toLocaleLowerCase() === assignee.trim().toLocaleLowerCase());
    return who ? [{employeeId: who.id, title: clip(title, 200), brief: clip(brief, 2000)}] : [];
  }).slice(0, 5);
}

/** The lead reads the job and proposes who does what; nothing starts until the owner approves. */
export async function proposePlan(worldId: string, project: string, lead: Member, members: Member[], job: string) {
  const accountId = await accountFor(worldId, lead.id);
  if (!accountId) throw Error("Connect an AI in Reception so " + lead.name + " can plan.");
  const workingDirectory = await ipc<string>("company_work_folder", {worldId, project});
  const result = await connectivity("connectivity_run_cli", {worldId, accountId, employeeId: lead.id, workingDirectory, prompt: planPrompt(job, members), permissionMode: "read_only"});
  if (result.status !== "succeeded") throw Error(lead.name + " could not plan this: " + (failReason(result.error, result.output) ?? "no reason was given."));
  const tasks = parsePlan(result.output, members);
  if (!tasks.length) throw Error(lead.name + " did not return a usable plan. Try again, or give the work to one person.");
  return tasks;
}
