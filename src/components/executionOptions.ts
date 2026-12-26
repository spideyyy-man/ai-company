import {blockers} from "./assignmentContract";
import type {Work} from "./WorkDesk";
export function readyAssignments<T extends Pick<Work,"owner"|"contributor"|"state"|"details"|"blockedBy">&{id?:string}>(board:T[], employeeId:string):T[] {
  return employeeId ? board.filter(work=>work.state==="ready"&&!blockers(work,board).length&&(work.owner===employeeId||work.contributor===employeeId)) : [];
}

export function connectedCliGrants<T extends {runtime:string|null;status:string}>(grants:T[]):T[] {
  return grants.filter(grant=>["codex","claude_code","gemini"].includes(grant.runtime??"")&&grant.status==="connected");
}

export const historyFields=["employee_id","account_id","runtime","status"] as const;
export type HistoryField=typeof historyFields[number];
export function matchesRun(row:Record<HistoryField,string|null>,filters:Partial<Record<HistoryField,string>>) {
  return historyFields.every(field=>!filters[field]||row[field]===filters[field]);
}
