# Connectivity frontend implementation

AI Company uses React with TypeScript, Vite and Tauri. Palace selects a company, WorldDetails owns navigation, Workforce owns employee selection, WorkDesk owns assignments and Connections manages providers. The 3D hall shares saved company records with the management views. Existing changes and legacy providers must remain available.

## Implementation and acceptance

### Full directive audit and continuation

The existing React application uses local component state and a shared Tauri invocation wrapper. There is no routing library: Palace selects the world; WorldDetails owns company data; Workforce switches between People, Departments, Work desk, the 3D world and connections. Campus snapshots supply the existing employee/work records. All 18 registered connectivity commands already have entry points. Preserve the existing campus, report workflow and uncommitted changes.

Remaining frontend gaps found in the audit: compile-time command argument contracts; reusable feedback and confirmation presentation; account/model search for large catalogues; task state lost when Work desk unmounts; history coupled to the submission form; limited execution context in completed results; and inconsistent styling. Planned files: connectIpc.ts, connectivityTypes.ts, connectAccounts.ts, employeeConnectivity.ts, executionSession.ts, ConnectivityFeedback.tsx, AccountDirectory.tsx, EmployeeAccess.tsx, EmployeeMemory.tsx, ExecutionDesk.tsx, ExecutionHistory.tsx, Workforce.tsx and connectivity styling/tests. No new runtime dependencies are needed.

Backend limits are separate: the execution response omits timestamps, memory omits archive status, account removal has no atomic running-execution guard, history is limited to 100 recent records, and live authentication requires user-owned accounts. These are not grounds for inventing fields or successful execution results.

Design tokens for the management surfaces: graphite #101820, panel #17232d, border #344550, text #e7edf5, muted #a8b8c4 and active mint #9bcbb9. Use the requested Space Grotesk/Inter/IBM Plex Mono stacks with local system fallbacks. Left-aligned forms, readable record rows, bounded output and restrained focus/hover states support account and employee work; keep the campus styling intact.

|Phase|Owning surface|Backend operations and completion check|
|---|---|---|
|0|src/connectIpc.ts, existing pages|Shared desktop invocation, typed contracts, actionable asynchronous feedback.|
|1|Connections|List accounts, add named API accounts, validate, list and toggle discovered models, generate, remove. Create isolated CLI accounts, launch login and check status.|
|2|Workforce|List, grant, default and revoke same-world employee accounts.|
|3|Workforce, EmployeePolicy|Inspect role, mission, instructions and assigned work. Rust uses role as specialisation.|
|4|Workforce|Save, list and archive curated employee, project and work memories.|
|5|WorkDesk|Run an assigned brief with an explicitly selected authorised CLI account, directory and permission mode.|
|6|Executions / ExecutionHistory|Load real execution history, filter and inspect bounded output and errors.|
|7|Desktop acceptance|Verify isolated test company flows. Real provider validation and sign-in require personal credentials or browser consent.|

## Contract limits

The Rust execution response omits both timestamps even though the database records them. The memory response omits archive state, and the backend exposes creation and archiving only. Isolated employee execution supports Claude Code and Codex. Other terminal launchers open interactive device sessions. The backend now exposes cancellation and incrementally persisted execution-output snapshots. Execution History polls the opened running record and exposes a cancel action. This is polling-based streaming, not a pushed event channel; process resume remains unsupported.

## Command integration map

Arguments below use the camelCase names passed through Tauri IPC. connectivityTypes.ts binds argument and response types to the exact registered command name; connectIpc.ts is the sole Tauri import.

|Command|Arguments|Interface / response|
|---|---|---|
|connectivity_accounts|worldId|Provider directory, employee grants, execution account labels; ConnectedAccount[]|
|connectivity_add_api_account|worldId, providerId, label, apiKey|Named account form; account ID|
|connectivity_validate_api_account|accountId|Add-and-validate or revalidate; discovered ID list|
|connectivity_models|accountId|Searchable model catalogue; ID, name, enabled|
|connectivity_set_model_enabled|accountId, modelId, enabled|Model checkbox; void|
|connectivity_generate|worldId, accountId, modelId, system, prompt, employeeId, workId|Director prompt (null employee/work); output string|
|connectivity_create_cli_account|worldId, runtime, label|Isolated Codex / Claude Code profile; account ID|
|connectivity_cli_login|accountId|Official sign-in button; void|
|connectivity_cli_status|accountId|Check profile button; authenticated boolean|
|connectivity_remove_account|accountId|Confirmed removal; void|
|connectivity_employee_accounts|worldId, employeeId|People permissions and execution account choices; AccountGrant[]|
|connectivity_grant_employee_account|worldId, employeeId, accountId, makeDefault|Grant/default actions; void|
|connectivity_revoke_employee_account|worldId, employeeId, accountId|Confirmed revoke action; void|
|connectivity_save_employee_memory|worldId, employeeId, scope, projectId, workId, title, content|Create memory form; memory ID|
|connectivity_employee_memory|worldId, employeeId, projectId, workId, includeArchived|Scope and active/archive selector; MemoryRecord[]|
|connectivity_archive_employee_memory|worldId, employeeId, memoryId|Confirmed archive; void|
|connectivity_run_cli|worldId, employeeId, workId, accountId, workingDirectory, prompt, permissionMode|Work desk; Execution result|
|connectivity_execution_history|worldId, limit|Executions and pre-removal check; Execution[]|

## Continuation implementation status

- Phase 0: typed arguments/results for all connectivity commands, shared feedback/confirmation/empty components and scoped visual tokens added. Production build passed.
- Phase 1: named accounts, validated catalogues, model enable/disable, isolated CLI sign-in/check, Director generation and removal retained. Account/model search added. Controls lock during generation. Removal checks actual recent running records and locally submitted work. Production build passed. This UI guard is not an atomic backend concurrency reservation.
- Phase 2: existing world-scoped grants/default/revoke retained, with a refresh action and reusable confirmation. Revocation copy correctly explains it blocks future runs, not an already running process. Production build passed with phases 3–4.
- Phase 3: existing employee identity, job title/specialisation, mission, instructions, assigned work, account access, policy and memory retained. There is no separate specialisation field in the backend; role is authoritative.
- Phase 4: real scoped memory, active/archive distinctions, revision/time display and save/archive operations retained. Shared feedback, archive confirmation and form layout applied. No edit or restore operation is invented.
- Phase 5: company-scoped in-memory task session keeps the selected account, form draft, pending operation, identity, errors and result across view changes. Duplicate submissions are blocked synchronously. Revoked/unavailable selections are not silently replaced. Active runs remain visible in organisation navigation. This is navigation continuity, not durable recovery.
- Phase 6: dedicated Executions navigation, bounded recent history, employee/account/runtime/status filters, detail-on-demand output and complete available metadata. Running records are refreshed while visible. Start/completion fields explicitly say the backend does not supply them.
- Phase 7: 14 frontend tests and production build pass, including new tests for account pinning/duplicate prevention, cross-company session isolation, errors without invented records, and empty submissions. Desktop acceptance is being rerun against the new packaged build.

No runtime dependencies or backend contracts were changed. Requested fonts use the named font stacks with system fallbacks; font files are not bundled. The current desktop minimum width remains 860px; management forms also have a narrower-width layout.

## Acceptance completed 2026-12-12

- Frontend: 14 tests passed across 5 test files; TypeScript and production build passed.
- Backend: 29 Rust tests passed offline.
- Standalone desktop acceptance passed: company/project creation, hiring and activation, 3D navigation, local report generation, reviews, two-department handoffs and restart persistence.
- Connectivity desktop acceptance passed: eight providers, missing/rejected credentials, two isolated same-provider profiles, cancelled/confirmed removal, probation and unsigned-account grant restrictions, memory creation and archive confirmation/cancellation, employee/project scope separation, execution prerequisites and empty history.
- A second desktop launch verified profile removal and saved active/archived memories persist.
- API key input now clears before the backend request, including when credential validation rejects the submission. Empty trimmed task instructions and working directories are rejected before starting execution.
- Desktop acceptance waits for the WebView page to exist after the debugging endpoint connects. Account-form and terminal-client selectors distinguish their intended controls. The execution-draft persistence assertion uses the prompt textarea's stable `name` selector because its visible label is not consistently exposed by WebView2 accessibility lookup after remount.

Tests use isolated temporary company data and do not sign into personal accounts or send paid generation requests. Live provider generation and authenticated CLI execution remain unverified. The production build still reports the existing large 3D hall bundle warning.
