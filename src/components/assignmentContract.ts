import type {Work} from "./WorkDesk";

export interface AssignmentDetails {
  version: 1;
  brief: string;
  inputs: string;
  deliverable: string;
  priority: "low" | "normal" | "high";
  dependencies: string[];
}

type ContractRow = Pick<Work, "id" | "state" | "details">;
type Gate = Pick<Work, "details" | "blockedBy">;

export function blockers(work: Gate, board: {id?:string;state:string}[]) {
  // When the board and the saved check disagree, stay blocked until refresh.
  const pending = new Set(work.blockedBy);
  for (const id of work.details?.dependencies ?? []) {
    if (!board.some(w => w.id === id && w.state === "accepted")) pending.add(id);
  }
  return [...pending];
}

// Reverse reachability avoids recursive traversal for long prerequisite chains.
export function excludedDependencies(id: string, board: ContractRow[]) {
  const excluded = new Set<string>();
  const dependents = new Map<string, string[]>();
  for (const work of board) {
    for (const parent of work.details?.dependencies ?? []) {
      const linked = dependents.get(parent) ?? [];
      linked.push(work.id);
      dependents.set(parent, linked);
    }
  }
  const queue = [id];
  while (queue.length) {
    const next = queue.pop()!;
    if (!excluded.has(next)) {
      excluded.add(next);
      queue.push(...(dependents.get(next) ?? []));
    }
  }
  return excluded;
}

// A refreshed board can lose a prerequisite or introduce a cycle during editing.
// Never silently omit a selected link just because its checkbox disappeared.
export function unavailableSelections(selected: string[], candidates: {id:string}[]) {
  const allowed = new Set(candidates.map(w=>w.id));
  return selected.filter(id=>!allowed.has(id));
}

export const limits = { title:200, brief:3000, criteria:1500, deliverable:1000, inputs:2000 };
export type ContractText = Record<keyof typeof limits, string>;

export function validateText(key: keyof ContractText, text: string) {
  const size = Array.from(text.trim()).length;
  if (!size && key !== "inputs") return "This field is required.";
  return size > limits[key] ? "Use up to " + limits[key] + " characters." : "";
}

export function readContract(data: FormData) {
  const read = (name: string) => String(data.get(name) ?? "").trim();
  const priority = read("priority");
  const details: AssignmentDetails = {
    version:1,
    brief:read("brief"),
    inputs:read("inputs"),
    deliverable:read("deliverable"),
    priority:priority==="low" || priority==="high" ? priority : "normal",
    dependencies:data.getAll("dependency").map(String),
  };
  return {title:read("title"),criteria:read("criteria"),details};
}

export function handoffText(work: Pick<Work,"title"|"criteria"|"details">, stage?:string) {
  const d = work.details;
  return [
    work.title,
    stage && "Current stage: "+stage,
    d && "Priority: "+d.priority,
    d && "Objective: "+d.brief,
    d?.inputs && "Input references: "+d.inputs,
    work.criteria && "Acceptance criteria: "+work.criteria,
    d && "Expected deliverable: "+d.deliverable,
  ].filter(Boolean).join("\n\n");
}
