import { connectivity as ipc } from "./connectIpc";

import type { EmployeeContext, MemoryContext, Scope } from "./connectivityTypes";
export type { EmployeeContext, MemoryContext, Scope, AccountGrant } from "./connectivityTypes";
export const grantsFor = (context: EmployeeContext) =>
  ipc("connectivity_employee_accounts", context);
export async function accountAccess(context: EmployeeContext) {
  const [accounts, grants] = await Promise.all([
    ipc("connectivity_accounts", { worldId: context.worldId }),
    grantsFor(context),
  ]);
  const available = accounts.filter(a => a.world_id === context.worldId && a.status === "connected"
    && !grants.some(g => g.account_id === a.id));
  return { available, grants };
}
export const grantAccount = (context: EmployeeContext, accountId: string, makeDefault: boolean) =>
  ipc("connectivity_grant_employee_account", { ...context, accountId, makeDefault });
export const revokeAccount = (context: EmployeeContext, accountId: string) =>
  ipc("connectivity_revoke_employee_account", { ...context, accountId });

export const getMemories = (context: MemoryContext, includeArchived: boolean) =>
  ipc("connectivity_employee_memory", { ...context, includeArchived });
export async function listMemories(context: MemoryContext, scope: Scope, archived: boolean) {
  // The inclusive response omits status. Read it first, then subtract current active IDs.
  const inclusive = archived ? await getMemories(context, true) : [];
  const active = await getMemories(context, false);
  const ids = new Set(active.map(m => m.id));
  return (archived ? inclusive.filter(m => !ids.has(m.id)) : active).filter(m => m.scope === scope);
}
export const saveMemory = (context: MemoryContext, scope: Scope, title: string, content: string) =>
  ipc("connectivity_save_employee_memory", { ...context, scope, title, content });
export const archiveMemory = (context: EmployeeContext, memoryId: string) =>
  ipc("connectivity_archive_employee_memory", { ...context, memoryId });
