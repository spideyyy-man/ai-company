// Matches the registered Rust connectivity commands. Do not add unavailable metadata here.
export type Runtime = "claude_code" | "codex" | "gemini";
export type PermissionMode = "read_only" | "workspace_write";
export type Scope = "employee" | "project" | "work";
export interface ConnectedAccount {
  id: string; world_id: string; provider_id: string; label: string;
  auth_kind: string; status: string; runtime: string | null;
}
export interface CatalogModel { model_id: string; display_name: string; enabled: boolean }
export interface AccountGrant {
  account_id: string; provider_id: string; label: string; runtime: string | null;
  status: string; is_default: boolean;
}
export interface MemoryRecord {
  id: string; scope: Scope; project_id: string | null; work_id: string | null;
  title: string; content: string; revision: number; updated_at: number;
}
export interface Execution {
  id: string; account_id: string | null; employee_id: string | null; work_id: string | null;
  runtime: string | null; working_directory: string | null; permission_mode: string | null;
  status: string; exit_code: number | null; output: string; error: string | null; started_at?: number | null; finished_at?: number | null;
  output_truncated?: boolean | null; error_truncated?: boolean | null;
  cost_usd?: number | null; input_tokens?: number | null; output_tokens?: number | null;
}
export type EmployeeContext = { worldId: string; employeeId: string };
export type MemoryContext = EmployeeContext & { projectId: string | null; workId: string | null };
export type RunRequest = {
  worldId: string; accountId: string; employeeId: string; workId?: string; workRevision?:number;
  workingDirectory: string; prompt: string; permissionMode: PermissionMode; allowCommands?: boolean;
};
type Contract<Args, Result> = { args: Args; result: Result };
type Account = { accountId: string };
export interface RunCursor {startedAt:number; id:string}
export interface RunQuery {
  limit:number; before?:RunCursor; employeeId?:string; workId?:string; runId?:string;
  runtime?:string; status?:string; accountId?:string;
}
export interface RunMetadata extends Omit<Execution,"output"|"error"|"started_at"|"finished_at"> {
  started_at:number; finished_at:number|null; work_title:string|null; owner_id:string|null;
  owner_name:string|null; employee_name:string|null; account_label:string|null;
  assignment_revision?:number|null; assignment_revision_current?:number|null;
  assignment_project_id?:string|null; assignment_title_at_start?:string|null; assignment_criteria_at_start?:string|null;
}
export interface RunPage {rows:RunMetadata[]; has_more:boolean}
export interface ConnectivityCommands {
  connectivity_execution_page: Contract<{worldId:string;query:RunQuery},RunPage>;
  connectivity_accounts: Contract<{worldId: string}, ConnectedAccount[]>;
  connectivity_add_api_account: Contract<{worldId: string; providerId: string; label: string; apiKey: string}, string>;
  connectivity_validate_api_account: Contract<Account, string[]>;
  connectivity_models: Contract<Account, CatalogModel[]>;
  connectivity_set_model_enabled: Contract<Account & {modelId: string; enabled: boolean}, void>;
  connectivity_remove_account: Contract<Account, void>;
  connectivity_create_cli_account: Contract<{worldId: string; runtime: Runtime; label: string}, string>;
  connectivity_use_device_account: Contract<{worldId: string; runtime: Runtime}, string>;
  connectivity_cli_login: Contract<Account, void>;
  connectivity_cli_status: Contract<Account, boolean>;
  connectivity_generate: Contract<Account & {worldId: string; modelId: string; system: string; prompt: string; employeeId: string | null} & ({workId:null} | {workId:string;workRevision:number}), string>;
  connectivity_employee_accounts: Contract<EmployeeContext, AccountGrant[]>;
  connectivity_grant_employee_account: Contract<EmployeeContext & Account & {makeDefault: boolean}, void>;
  connectivity_revoke_employee_account: Contract<EmployeeContext & Account, void>;
  connectivity_save_employee_memory: Contract<MemoryContext & {scope: Scope; title: string; content: string}, string>;
  connectivity_employee_memory: Contract<MemoryContext & {includeArchived: boolean}, MemoryRecord[]>;
  connectivity_archive_employee_memory: Contract<EmployeeContext & {memoryId: string}, void>;
  connectivity_run_cli: Contract<RunRequest, Execution>;
  connectivity_execution_history: Contract<{worldId: string; limit?: number; includeOutput?: boolean}, Execution[]>;
  connectivity_execution_output: Contract<{worldId: string; executionId: string}, Execution>;
  connectivity_cancel_cli_execution: Contract<{worldId: string; executionId: string}, void>;
}
export const runtimeLabel = (runtime: string | null) => runtime === "claude_code" ? "Claude Code" : runtime === "codex" ? "Codex" : runtime === "gemini" ? "Gemini" : runtime || "API";
export const modeLabel = (mode: string | null) => mode === "read_only" ? "Read only" : mode === "workspace_write" ? "Workspace write" : mode || "Unavailable";
