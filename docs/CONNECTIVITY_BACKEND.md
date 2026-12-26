# AI Company Connectivity Backend — Codex Handoff

Last updated: 2026-12-12

## Product boundary

AI Company is independent from Project OS. Users connect intelligence they already have (API credentials and official Claude Code/Codex CLI accounts). AI Company supplies the organisational layer: account isolation, specialisation, employee permissions, delegation context, scoped memory, execution tracking and eventually evaluation/usage orchestration.

This document describes the backend contract. The frontend should call these Tauri commands; do not replace working backend logic with mock connection cards or fake usage figures.

## Implemented backend foundation

### 1. Provider and account registry

Database migration is now **user_version 6**. Provider definitions are seeded for OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, DeepSeek, Mistral and xAI.

Provider endpoints are fixed in backend code. Users cannot submit arbitrary URLs. Multiple named accounts can be connected for the same provider inside one company/world. Account labels are unique per provider per world.

Supported authentication paths today:

| Connection type | Status |
|---|---|
| API key for the providers above | Implemented |
| Official Claude Code CLI sign-in | Implemented |
| Official Codex CLI sign-in | Implemented |
| Generic provider OAuth / refresh-token lifecycle | Not implemented |
| Google/Gemini account OAuth | Not implemented |

Claude Code and Codex use their own official CLI login flows. These are real account sessions, not simulated OAuth. Each account is isolated into its own profile directory.

### 2. Credential storage

- API keys are encrypted with Windows DPAPI (CurrentUser) before writing to the app-local credential vault.
- SQLite stores a credential reference and metadata, never the plaintext API key.
- API key decryption occurs only inside the Rust backend.
- Account-list and model-list responses never return credentials.
- Removing an API account removes its encrypted vault file and database reference.
- DPAPI files are tied to the Windows user profile that encrypted them; copying app data to another Windows user does not make them decryptable.
- Non-Windows credential storage currently returns an explicit unsupported-platform error.

### 3. Model catalogue and API execution

- API account creation begins in pending_validation.
- connectivity_validate_api_account tests the credential against the provider model-list endpoint and persists returned model IDs.
- A successfully validated account becomes connected.
- The frontend can list models and enable/disable individual models.
- connectivity_generate requires an exact account ID, company/world ID and enabled model ID. The account must be connected and belong to that world.
- If an employee is supplied, the backend also checks the employee's explicit account grant and active status, then injects that employee's role, mission, instructions and relevant memory into the system context.
- Provider calls use fixed HTTPS endpoints through the Windows system curl executable. Credentials are passed through curl's stdin config, not command-line arguments.

Provider-specific API compatibility still needs live-account integration testing. The current model catalogue can contain models that are not suitable for chat generation (for example, embedding-only models); the UI must handle provider errors gracefully. More specialised provider adapters may be needed for model-specific token parameters and response formats.

### 4. Claude Code and Codex account isolation

Every CLI account receives a generated profile path under app-local data:

- Claude Code: CLAUDE_CONFIG_DIR=<isolated-profile>
- Codex: CODEX_HOME=<isolated-profile>

The backend:
- Creates a separate profile per named account.
- Starts the official CLI's login flow using that profile.
- Checks authentication against that exact profile.
- Launches tasks with the account-specific environment and working directory.
- Never changes global environment variables for the app or other running processes.

Do not make two accounts share a profile directory. Different accounts can be used by independent concurrent agent processes. Same-account concurrent runs have not yet been given a per-execution shadow-home overlay; prefer distinct accounts for simultaneous independent sessions until that is implemented.

### 5. Employee account permissions

Employees do not automatically inherit every connected account.

- The Director explicitly grants an account to an employee.
- A grant can be marked as that employee's default account.
- The database enforces at most one default account per employee in a world.
- Additional approved accounts can be granted as alternates.
- A grant can be revoked.
- Execution checks the employee is active and the account grant is valid in the same world.
- If a CLI execution omits account_id, the backend resolves the employee's connected default CLI account. Director-level execution must supply an explicit account.

This is the intended policy: default account plus explicitly approved alternatives, with execution-level account pinning. No automatic account rotation to evade quotas or provider terms.

### 6. Specialisation, delegation context and memory

Employee execution is no longer just a raw prompt pass-through.

Before running an employee task, the backend assembles:
- Employee name and specialisation/role
- Employee mission
- Employee operating instructions
- Assigned work title, acceptance criteria and original request (when a work ID is supplied)
- Relevant active memory for the employee, project and work

Memory scopes:
- employee: persistent context for that employee
- project: context for a project linked to the company
- work: context for a specific work item assigned to the employee

Memory is Director-curated in this phase. It is bounded in size and retrieved by scope. The backend supports creating, listing and archiving memory entries. Automatic memory extraction, summarisation, conflict resolution, decay and evaluation are future work.

### 7. CLI task execution and audit trail

The CLI execution command:
- Requires an existing working directory and canonicalises it.
- Uses only the installed Claude Code or Codex executable resolved by the existing trusted CLI locator.
- Supports read_only and workspace_write permission modes. There is no unrestricted bypass-permissions mode.
- Codex runs with an explicit sandbox and --ask-for-approval never; workspace-write remains sandboxed to the selected workspace.
- Claude uses its plan or acceptEdits permission mode.
- Captures bounded stdout/stderr, enforces a 30-minute process timeout and records the result.
- Persisted execution records include account, employee/work attribution, runtime, working directory, permission mode, status, timestamps, exit code and bounded output/error.
- Execution history can be queried per company/world.

Lifecycle phase 1: the database records the spawned process ID; Windows cancellation marks the execution cancelled and terminates the process tree with taskkill; an output-snapshot command reads the persisted result; migration 6 preserves history and introduces cancelled/interrupted states. Stdout and stderr are appended to SQLite as the process runs; the frontend can poll the scoped output snapshot. This is polling-based streaming, not a pushed event channel. Startup recovery converts any leftover queued/running rows to interrupted; it does not attempt to resume a process. Retry policy and per-execution shadow profile remain future work.

## Tauri command contract

All commands are registered in src-tauri/src/main.rs.

### Accounts and models

| Command | Arguments | Purpose |
|---|---|---|
| connectivity_accounts | world_id | List connected account metadata for a world |
| connectivity_add_api_account | world_id, provider_id, label, api_key | Encrypt and register an API key |
| connectivity_validate_api_account | account_id | Validate credential and sync models |
| connectivity_models | account_id | List model IDs, display names and enabled state |
| connectivity_set_model_enabled | account_id, model_id, enabled | Toggle a model's availability |
| connectivity_generate | world_id, account_id, model_id, system, prompt, employee_id?, work_id? | Generate with a specific API account/model |
| connectivity_remove_account | account_id | Remove account and its credential/profile |

Provider IDs: openai, anthropic, google, openrouter, groq, deepseek, mistral, xai.

### Claude Code and Codex

| Command | Arguments | Purpose |
|---|---|---|
| connectivity_create_cli_account | world_id, runtime, label | Create isolated profile (claude_code, codex or gemini) |
| connectivity_cli_login | account_id | Launch official sign-in for that profile |
| connectivity_cli_status | account_id | Check authentication for that exact profile |
| connectivity_run_cli | world_id, account_id?, employee_id?, work_id?, working_directory, prompt, permission_mode | Run a coding agent with pinned account and permissions |
| connectivity_execution_history | world_id, limit? | Retrieve recent execution records |
| connectivity_execution_output | world_id, execution_id | Read the latest persisted execution snapshot |
| connectivity_cancel_cli_execution | world_id, execution_id | Request cancellation of a running CLI process tree |

Permission values: read_only, workspace_write.

### Employee account grants

| Command | Arguments | Purpose |
|---|---|---|
| connectivity_grant_employee_account | world_id, employee_id, account_id, make_default | Grant account access and optionally set default |
| connectivity_revoke_employee_account | world_id, employee_id, account_id | Revoke access |
| connectivity_employee_accounts | world_id, employee_id | List approved accounts and default status |

### Employee memory

| Command | Arguments | Purpose |
|---|---|---|
| connectivity_save_employee_memory | world_id, employee_id, scope, project_id?, work_id?, title, content | Add curated memory |
| connectivity_employee_memory | world_id, employee_id, project_id?, work_id?, include_archived? | Read relevant memory |
| connectivity_archive_employee_memory | world_id, employee_id, memory_id | Archive a memory entry |

Memory limits: title up to 120 characters (current validation helper also imposes its 80-character safe-label limit); content up to 16,000 characters; execution context uses at most 20 entries and 24 KB of memory text.

## Database migrations and tables

- Migration 3 (connectivity.sql): provider_definitions, credential_vault_refs, provider_accounts, cli_environments, model_catalog.
- Migration 4 (connectivity_v4.sql): employee_account_grants, connectivity_executions.
- Migration 5 (connectivity_v5.sql): employee_memory.
- Migration 6 (connectivity_v6.sql): execution process IDs, output byte accounting, cancelled/interrupted states and active-execution index. Existing rows are preserved; stale running rows are converted to interrupted.

Existing databases migrate forward from their current user_version; fresh databases run all migrations in order.

## Security and operational boundaries

- No arbitrary shell executable, provider URL or CLI argument is accepted from the frontend.
- The only supported CLI runtimes are claude_code, codex and gemini.
- The frontend never receives API keys or decrypted credentials.
- Employee execution requires active employee status, same-world account grants and (when supplied) ready work owned by or assigned to that employee.
- Archived worlds are rejected for new employee account grants and employee execution.
- Working directories must exist and be folders.
- Agent output and error capture are bounded.
- No automatic subscription-account rotation, quota evasion or policy bypass.
- No claim is made that provider subscription usage limits are currently measurable.

## Known gaps — next backend phases

1. Usage and limit telemetry: provider-specific, sourced only from documented APIs/CLI interfaces. Do not invent hourly/weekly limits.
2. OAuth: add only official provider OAuth flows with PKCE, state validation, refresh-token rotation and secure vault storage. CLI login remains the correct real-account path for Claude Code and Codex today.
3. Execution lifecycle: streaming output, cancellation, durable process supervision/recovery, retries, concurrency reservations and per-execution shadow-home isolation.
4. Account policy: explicit API/CLI account defaults for each employee, capability matching, allowed-model policy and approval requirements.
5. Memory engine: automatic extraction from accepted work, summaries, provenance, memory conflicts, retention/decay and Director review.
6. Legacy migration: existing providers.rs in-memory (world_id, provider) sessions remain for older flows. Migrate callers to persistent account IDs, then remove the legacy one-account-per-provider path.
7. Provider adapters: live integration tests for each provider's model catalogue, chat request schema, errors, rate limits and usage endpoints.
8. Tests: add mock-provider contract tests, employee account policy tests, CLI argument/environment tests and migration tests for upgrading a real v3 database to v5.

## Frontend implementation notes for Codex

- Treat connectivity_accounts as the source of truth; do not store API secrets in frontend state beyond the add-key form submission.
- After connectivity_add_api_account, call connectivity_validate_api_account; show connected only after validation succeeds.
- Fetch models with connectivity_models; model enable/disable uses connectivity_set_model_enabled.
- For CLI accounts, create the account, launch login, then poll/call connectivity_cli_status until the account is authenticated or the user cancels the flow.
- Show account identity on every execution. Persist the selected account ID with the execution UI state; never silently switch accounts mid-run.
- For employees, show assigned accounts, one default, approved alternatives and revoke controls.
- Memory UI should make scope visible (employee, project, work) and support archive. Do not imply memory is automatically generated.
- Execution UI should expose working directory and permission mode, show status and output, and identify the exact account used.
- Do not show usage percentages or quota countdowns until a real telemetry source has been implemented.

## Execution lifecycle phase 1 (2026-12-12)

- Added migration 6 while preserving prior execution rows and indexes. Legacy `running` rows become `interrupted`; the new schema supports `cancelled` and stores the child PID.
- Added `connectivity_cancel_cli_execution` (Windows process-tree termination) and `connectivity_execution_output` (scoped execution snapshot).
- Completion updates cannot overwrite a cancellation accepted by the cancellation command.
- Stdout/stderr are persisted incrementally with bounded capture; the frontend polls the selected running execution snapshot. A pushed event stream is not implemented. The cancellation endpoint surfaces Windows process-tree termination failures; refresh history after any cancellation error.

## Verification from this backend pass

- Rust backend suite: **29 tests passed, 0 failed**.
- Windows DPAPI encryption/decryption round-trip: passed.
- Fresh database migration through user_version 5: passed.
- Memory-scope database constraints: passed.
- Employee account grant world isolation and single-default constraint: passed.
- Bounded process-output capture: passed.
- Frontend TypeScript + Vite production build: passed (the existing large WorkforceHall chunk warning remains).
- Targeted git diff whitespace check: passed. The repository contains other pre-existing uncommitted changes; this work was not committed.

Execution history responses now include account ID, employee ID, work ID, runtime, working directory and permission mode alongside status, exit code, output and error. This allows the frontend to show which brain/account actually performed each task.
