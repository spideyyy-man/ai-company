# AI Company production roadmap

This is the execution backlog for the Windows, local-first AI workforce IDE. Treat it as the current roadmap. The product must work for someone with no coding experience, with a conventional interface for every essential action. The 3D campus is optional and represents saved, observable data. Do not infer activity from an animation.

## Current baseline and evidence

- React, TypeScript, Vite and React Three Fiber form the interface. The Tauri Rust backend uses SQLite, whose migration user_version reaches 12 in src-tauri/src/db.rs. Director history and project plans also create tables lazily outside that versioned migration path, so backup and schema inventory must include them. Tauri configuration targets a per-user NSIS installer, but a production installer and upgrade journey are not verified.
- Existing capabilities include company and department configuration, multiple company/project links, a project folder path, workers, access, skills text, structured assignments and dependency checks, scoped CLI run history, manual report permissions, human review and a local Ollama director. A saved project route can create an assignment for manual review and handoff.
- Disposable desktop tests exercised skills import and the local director with manually selected qwen3.5, a two-stage route and manual approvals. A separate seeded CLI output was submitted to review and survived restart. These do not establish autonomous multi-worker execution, provider quality or criterion satisfaction.
- The working tree contains extensive modified and untracked source, assets, tests and binaries. The regular launcher predates later work. An earlier standalone bundle does not include all current changes. A previous debug binary was overwritten during testing. Do not reset, clean, stage or commit without the authorization required by the current session. Never overwrite a launcher or create a release from an unverified tree.
- Database downgrades 10-12 are not validated. Any migration test uses copies. Design and test backup, restore and forward migration first. Do not point tests at production data. D: previously had about 486 MiB free, so preflight free space before builds and backups.
- The latest visual capture in docs/campus/bridge-oak-arrival.png remains stylized. A 24-callback sample is not a sustained frame-time benchmark. The 996.77 kB CampusSurface bundle warning is open.

## Product scope and dependencies

NOW means needed for the first supported release. POST means a later increment unless evidence shows it is essential. Dependencies indicate required capabilities, not permission to delete or replace existing work.

| ID | Priority | Depends on | Work packet and ownership |
| --- | --- | --- | --- |
| REL-01 | NOW | none | Read-only release preflight. Owner release tooling, tools/release-preflight.mjs and focused tests. Detect tree/release identity, required tool versions, available disk and packager inputs without printing secrets or running user projects. First implementable increment. |
| REL-02 | NOW | REL-01 | Reproducible source snapshot and build. Owner release/integrator. Inventory tracked and untracked dependencies, binaries and generated assets with provenance. Produce a reviewable recovery/export procedure before any staging or repository change. |
| DATA-01 | NOW | REL-01 | Backup, restore and migration safety. Owner backend/data. Transactional migrations, consistent SQLite backup including WAL, restore into a separate test profile, integrity and version checks. Existing 10-12 rollback is not verified. |
| SAFE-01 | NOW | DATA-01 | Workspace trust and capability boundaries. Owner backend/security and workspace UI. Explicit folder selection and canonical containment, symlink/junction handling, scoped read/write/terminal authority and visible effective access. Do not describe provider permissions as an OS sandbox without proof. |
| IDE-01 | NOW | SAFE-01 | Workspace explorer, file read/edit, save and dirty-state guard. Owner workspace frontend/backend. Binary/large-file errors, encoding and line endings, external modification conflicts, undo and safe writes. |
| IDE-02 | NOW | IDE-01 | Search and navigation. Owner workspace. Scoped text/path search, cancellation, result limits and permission-aware errors. Ignore rules and hidden files must be understandable. |
| IDE-03 | NOW | IDE-01, SAFE-01 | Change review and selective application. Owner workspace/backend. Show baseline and proposed diffs, additions/deletes, conflicts and binary limitations. A user chooses changes and can recover the previous version. Git is optional and no command may reset user work. |
| IDE-04 | NOW | SAFE-01 | Test and terminal experience. Owner workspace/backend. Explicit command and working directory, visible permissions, bounded output, cancellation with verified child termination, no silent background execution. Reuse existing run process handling after auditing differences. |
| ORG-01 | NOW | DATA-01 | Company, project and worker onboarding. Owner workforce UI/backend. Guide create company, link folder, create department and worker, connect runtime, assign scoped permissions and explain readiness. Empty states must work. |
| ORG-02 | NOW | ORG-01, SAFE-01 | Worker and skill configuration. Owner workforce/backend. Define role, responsibilities, tools and clear activity status. Imported skills remain editable snapshots until explicit reload. Show scope, source, precedence and size limits. |
| CONN-01 | NOW | ORG-01 | Provider and runtime setup. Owner connections/backend. Explicit account or supported CLI sign-in, honest availability/errors and credential storage. Verify actual provider policies and supported auth separately. No credentials in logs or tests. |
| WORK-01 | NOW | ORG-01 | Assignment and director flow. Owner Work/director. Preserve versioned contract, one owner, dependency gate and manual review. Extend persisted plan UI with clear preview and revision conflict handling. Make model use and project scope explicit. |
| RUN-01 | NOW | WORK-01, CONN-01 | Unified evidence ledger. Owner execution/backend. Link CLI and API attempts to exact assignment revision, worker, output, truncation and source. Succeeded execution is not accepted work. Preserve immutable attempts, retries and attribution. See docs/EXECUTION_PRODUCTION.md. |
| RUN-02 | NOW | RUN-01 | Review and approval. Owner execution/Work. Present output, criteria and supporting evidence, separate human decision from run status, reject stale or partial context honestly. Acceptance must not be auto-asserted by a model. |
| AUTO-01 | NOW for full product | RUN-02, SAFE-01, REC-01 | Real department handoffs and opt-in automation. Owner orchestration/backend. Persist state transitions and idempotency, enforce permissions and dependencies, show plan before effects, support stop and recovery. No simulated worker activity. |
| REC-01 | NOW | RUN-01, DATA-01 | Restart and fault recovery. Owner backend/reliability. Distinguish interrupted from completed, reconcile process identity before control, no unsafe automatic rerun. Provide operator recovery actions with durable evidence. |
| BUD-01 | NOW | CONN-01, RUN-01 | Cost and resource visibility. Owner execution/backend. Display provider usage only when returned or calculable from recorded rates. Configurable hard caps only where enforceable, otherwise label estimates and unavailable limits. |
| SEC-01 | NOW | SAFE-01, CONN-01 | Security review and abuse tests. Owner independent reviewer. Test company isolation, IPC authorization, credential redaction, prompt/skill trust boundaries, untrusted model output, path traversal and terminal escape. |
| UX-01 | NOW | ORG-01 through RUN-02 | Consistent first-run and accessibility. Owner design/frontend. Keyboard and screen-reader access, focus, feedback, responsive layout, meaningful error recovery and WebGL-free path. See docs/WORKSPACE_EXPERIENCE.md. |
| WORLD-01 | NOW for full product | UX-01, RUN-01 | Campus quality and true data. Owner 3D team. Retain walkable hierarchy and accessible alternatives; use real recorded status, never invented activity. Photorealistic architecture, assets, lighting and human representations require runtime visual review and measured device budgets. |
| PERF-01 | NOW | IDE-01, RUN-01 | Profile startup, app memory, main-thread responsiveness and 3D optional load on the target device. Owner performance/integration. Set budgets only after measured baselines, test repeated navigation and resource cleanup. |
| REL-03 | NOW | REL-02, DATA-01, SEC-01, UX-01, PERF-01 | Windows distribution and rollback. Owner release. Build a versioned reproducible installer, verify signing identity and checksums, install, upgrade, recovery and uninstall on clean accounts. Apply the current session authorization and applicable policy before public distribution. |
| REL-04 | NOW | REL-03 | Release candidate decision. Owner lead. Evidence matrix, known limitations, support/recovery instructions and independent acceptance. Release only after all NOW gates pass or a documented owner decision narrows public claims. |

## Acceptance gates by packet

- REL-01/02: a fresh machine or clean account gets actionable, redacted diagnostics. Missing tool, low disk, path with spaces, non-ASCII path, readonly workspace and dirty tree cases are exercised. Preflight does not mutate repo, credentials or workspace. Snapshot includes untracked files deliberately selected by the owner. Build twice from the same reviewed source and record identities and inputs.
- DATA-01: test upgrades from representative copies of each supported schema, interrupted migration, insufficient disk, corrupted backup, restore to a new profile and restart. Confirm no downgrade writes on live DB. Document retention and recovery responsibilities.
- SAFE-01: verify traversal, case-insensitivity, UNC paths, symbolic links and junctions, race/replacement, writes outside selected folder, and denied operation feedback. User-selected permission does not automatically grant unrelated folders or network.
- IDE-01/02: use a disposable project containing Unicode, CRLF, read-only, deleted, modified externally, large and binary files. Verify no silent overwrite, accurate dirty indicator, restart behavior, keyboard and 320/390/768/1366 layouts. Search does not traverse outside scope.
- IDE-03/04: test create/edit/delete proposal, conflicts and rollback after partial failure. Demonstrate command consent, denial, cancel failure, long output and process exit races with benign local commands. No arbitrary unreviewed automatic shell execution.
- ORG-01/02 and CONN-01: from a clean local profile, create two companies with separate workers and projects, configure imported instructions, grant/revoke account access, restart and verify isolation. Test invalid/unavailable credentials with disposable accounts, never print tokens. A first-time user can identify what is connected and what blocks execution.
- WORK-01 and RUN-01/02: create an assignment, satisfy a dependency, start an explicitly authorized run, observe persisted timestamps and output, inspect immutable provenance and human review, then accept or request changes. Test stale revisions, partial/truncated output, empty/error output, retries, cancellation, duplicate submit, blocked work and company leakage. Criterion evidence must be explicitly recorded or marked unavailable.
- AUTO-01: before enabling, prove multi-worker actions are real and independently observable. Test idempotency under duplicate messages, crash at each transition, permission revocation, cancellation and human takeover. A model proposal alone is not execution.
- REC-01 and BUD-01: simulate crash, restart, process already exited and PID reuse, provider outage, insufficient storage and budget unavailable. No false success, unknown charges or silent restart. Never claim a universal cost cap where no reliable usage exists.
- SEC-01: independent review covers authorization per IPC, private files and credential boundaries, untrusted instructions, prompt injection and redacted telemetry. Fix critical/high issues before release, with evidence and retest.
- UX-01/PERF-01/WORLD-01: inspect actual desktop and keyboard workflows. Include a user without coding experience. Measure frame pacing, memory and startup on named hardware and compare repeatable poses. Validate 3D traversal, company identity, data mapping, resource release and no-WebGL alternative. Explicitly document remaining visual gaps.
- REL-03/04: install on a clean Windows profile, connect an explicitly supported runtime, complete the first assignment and review, restart, upgrade from each supported release and recover from a backup. Verify installer identity, integrity, storage behavior and removal without deleting user data. Record the exact build and artifact hashes.

## Coordination and change safety

Each implementation agent reads AGENTS_HANDOFF.md and current status first, claims exact files there, then coordinates overlapping work. Supporting plans are docs/EXECUTION_PRODUCTION.md and docs/WORKSPACE_EXPERIENCE.md. Inspect current implementations and update this roadmap when evidence changes. Add migrations with explicit versioning and tests, preserve current records, and document recovery before applying any migration to an existing database.

Test with isolated profiles, fake or benign local processes and explicitly selected local models when appropriate. Never use real credentials or external actions in automated acceptance. Run relevant focused tests, production build and disposable desktop checks, then record exact commands, screenshots, known gaps and source revisions. Keep user data, current launcher, user binaries and unrelated changes untouched.

## Immediate sequence

1. Implement REL-01 read-only release preflight with focused tests and human-readable results. Inventory missing release inputs without inventing installation policy.
2. Close REL-02 and DATA-01 before a releasable build or changes to real databases. Validate the release source includes the untracked application code and assets.
3. Develop SAFE-01 and IDE-01 as a vertical slice with trust, editor, conflict protection and recoverable saves. Continue IDE-02 through IDE-04, ORG-01 and CONN-01 in coordinated slices.
4. Complete RUN-01 and RUN-02 using actual attempts and human review, then REC-01, BUD-01 and independent SEC-01. Expand automation only after its prerequisites are verified.
5. Improve WORLD-01 with a measured asset pipeline in parallel after defining its owner, while keeping the non-3D workflow operational. Complete UX-01, PERF-01 and release gates before any public distribution.

## Critical path and parallel tracks

```mermaid
flowchart LR
  A[REL-01 Preflight] --> B[REL-02 Source recovery]
  A --> C[DATA-01 Backup and restore]
  C --> D[SAFE-01 Workspace trust]
  D --> E[IDE-01 Editor]
  E --> F[IDE-02 Search]
  E --> G[IDE-03 Diff]
  D --> H[IDE-04 Terminal]
  C --> I[ORG-01 Onboarding]
  I --> J[CONN-01 Connections]
  I --> K[WORK-01 Assignments]
  J --> L[RUN-01 Evidence]
  K --> L
  L --> M[RUN-02 Human review]
  L --> N[REC-01 Recovery]
  N --> V[AUTO-01 Real handoffs]
  M --> V
  D --> V
  J --> O[BUD-01 Budgets]
  D --> P[SEC-01 Security]
  I --> Q[UX-01 Accessible experience]
  L --> R[WORLD-01 Photoreal world]
  E --> S[PERF-01 Performance]
  B --> T[REL-03 Installer]
  C --> T
  M --> T
  N --> T
  O --> T
  P --> T
  Q --> T
  R --> U[Full product release]
  S --> T
  V --> U
  T --> U
```

The photorealistic 3D pipeline is a parallel active track, not a deferred request. A functional preview may be assessed earlier if clearly labelled as a preview. The full product release requires WORLD-01 evidence and the operational gates. AUTO-01 follows evidence, recovery and workspace controls and must not be represented as shipped before verified. A functional preview may disclose manual delegation.

## Concrete work packets and handoff boundaries

Paths below are starting points confirmed in this checkout. Owners first inspect nearby code and coordinate exact edits. A proposed file name is marked new and can change if a closer existing module is found. Never treat this list as exclusive access to a file another active agent owns.

- REL-01: tools/release-preflight.mjs and tools/release-preflight.node-check.mjs. Inventory Node, npm, Rust, Tauri, packager inputs, free storage, source status and selected target paths read-only. Deliver a machine-readable and readable result with pass, warning or unavailable per check, and a usage note. Verify missing commands and errors by injected fixtures. Failure remains informational and never changes files.
- REL-02: README.md, docs/release/ (new), package-lock.json and git metadata inspection. Produce a manifest of source and assets including untracked dependencies, hashes, selected toolchain, build commands and excluded sensitive paths. Independently verify a recovery copy before any cleanup. Rollback means retaining the current working tree and restoring only from a verified separate snapshot.
- DATA-01: src-tauri/src/db.rs, schema SQL, src-tauri/src/main.rs, new backup module and e2e/ backup fixture. Design a consistent online backup, validate it in an isolated database, offer restore to a separate profile and expose version/integrity errors. Run old-version, interrupted and low-disk tests on copies. Rollback means restore the verified copy to a separate profile, not destructive downgrade of the live database.
- SAFE-01: src-tauri/src/company.rs, project_folder.sql, connectivity.rs and new workspace backend plus relevant settings components. Bind a project to a canonical root and explicit capabilities. Reject escapes through traversal, junction replacement or links. Deliver an access summary and operation audit tests. Rollback disables the new operation while retaining the chosen path and existing records.
- IDE-01: new workspace explorer/editor components and backend module, connected through src/main.tsx or the existing Palace/Workforce shell. Implement scoped list/read, text editing, version token, atomic save, conflict resolution and dirty navigation. Deliver a disposable file fixture and keyboard screenshots. Revert by disabling entry points, retaining files and user drafts.
- IDE-02: workspace module from IDE-01, new search UI and tests. Add bounded, cancellable path and content search rooted in the trusted folder. Confirm exclusions and stale-result handling. Revert by hiding search without changing workspace files.
- IDE-03: workspace module and new diff UI. Capture a baseline, show changes and conflicts, require explicit apply and record an undo/recovery copy. Exercise multiple edits, deletions, external modification and partial write failures. Revert by leaving proposals unapplied.
- IDE-04: src-tauri/src/connectivity.rs and a separately scoped terminal module, new terminal UI. Audit existing provider process lifecycle before reuse. Make command text, directory and capability visible, add cancellation and bounded streaming, with benign command tests and restart behavior. Revert by disabling terminal entry, never silently kill unrelated processes.
- ORG-01: src/components/Palace.tsx, WorldDetails.tsx, Workforce.tsx, CompanySwitcher.tsx and backend company/workforce modules. Guide through existing creation, folder linking, hiring and grants with a clear next step and accessible empty/error states. Deliver a clean-profile test from first launch to an assignment. Revert UI copy/navigation without deleting company data.
- ORG-02: src/components/EmployeeSkills.tsx, EmployeeAccess.tsx, OperatingInstructions.tsx, skillImport.ts and src-tauri/src/operating_instructions.rs. Explain configured role, access, imported snapshot and precedence. Test replacing source files after import, scope isolation and revocation. Revert new affordances without modifying stored skill text.
- CONN-01: src/components/Connections.tsx, AccountDirectory.tsx, TerminalAccounts.tsx, src-tauri/src/connectivity.rs and terminal_accounts.rs. Audit current CLI account support and provider login methods, then document precisely supported sign-ins, local prerequisites and recoverable failures. Test with fake executables and no real credentials. Revert an adapter without deleting accounts.
- WORK-01: src/components/WorkDesk.tsx, DirectorBrief.tsx, StagePlanner.tsx, AssignmentContract.tsx and src-tauri/src/director.rs, project_plan.rs, assignment.rs. Preserve versioned edits and reviews while improving explicit model/project selection and readiness. Verify selected local model only on disposable data. Revert new presentation without dropping plans or assignments.
- RUN-01: src-tauri/src/connectivity.rs, run_history.rs, execution_context_v12.sql, palace_work.rs and src/components/ExecutionHistory.tsx. Extend the current CLI output submission into a versioned ledger for all supported attempt types. Mark partial, missing and stale evidence. Deliver migration and rollback/restore plan, same-run duplicate and scope tests. Never auto-accept output.
- RUN-02: src/components/WorkDesk.tsx and src-tauri/src/palace_work.rs and policy modules. Show criterion-level human-entered evidence linked to a specific output, require an explicit approval decision and maintain history. Test permissions, conflicting revisions, missing evidence and failed transitions. Revert presentation without rewriting decision records.
- AUTO-01: new orchestrator module, project_plan.rs, palace_work.rs and approval UI. Only after earlier gates, add persistent state transitions and observable worker execution for explicitly authorized plans. Test idempotency, cancellation, restart, approval, crash and revocation. Disable new scheduling on rollback and retain complete history.
- REC-01: src-tauri/src/connectivity.rs, db.rs and run history UI. Distinguish stale process record, completed execution and interrupted work. Show recovery actions, with no automatic execution. Test PID reuse, termination failure, startup crash and retry. Rollback preserves run data and disables unsafe recovery action.
- BUD-01: connectivity.rs, provider adapters, run_history.rs and a new budget UI. Record returned usage and rates with provenance, show unavailable when unknown, enforce hard limits only for mechanisms that can enforce them. Test rate changes, no usage and concurrent requests. Revert new counters without changing credentials or historical output.
- SEC-01: src-tauri/capabilities, src-tauri/tauri.conf.json, all IPC handlers and workspace modules. Deliver an independent threat review and reproducible security tests, including untrusted prompts, credentials, authorization and selected-root containment. Fix critical issues and preserve regression evidence. A rejected or unsupported integration remains unavailable.
- UX-01: src/components/WorkspaceShell.css, CompanyControls.tsx, Palace.tsx and the new workspace components. Check first-run copy, focus order, form errors, contrast, screen-reader labels and narrow views. Deliver screenshots and keyboard walkthroughs across core routes. Revert individual styling changes without losing data.
- WORLD-01: src/components/WorkforceHall.tsx, OfficeWalk.tsx, CampusLandscape.tsx, EmployeeCharacter.tsx, src/scene and original assets under public/palace and tools. Build verified PBR asset pipeline with provenance, coherent architecture, realistic characters, believable surfaces and contact, navigation/collision and scoped activity. Deliver eye-level, close-up, overview and movement evidence on named hardware plus accessible non-3D parity. Roll back assets by switching to the prior version only after validating references.
- PERF-01: existing e2e/campus-visual.mjs and new reproducible performance harness, optional telemetry guarded against sensitive data. Capture cold/warm startup, long-session frame time, memory and repeated mount/unmount. Set device budgets from measurements and compare the same camera path. Revert costly effects independently and retain results.
- REL-03: src-tauri/tauri.conf.json, installer assets, docs/release and CI configuration after source and backup gates. Package a tested installer, identify hashes and signing status, run clean-profile install, upgrade, restore and uninstall tests. Rollback via tested backup and supported previous installer, never by untested DB downgrade.
- REL-04: AGENTS_HANDOFF.md and docs/release/release-evidence.md (new). Consolidate artifact hash, source manifest, test results, outstanding issues, supported-device/provider matrix and support guide. Label functional preview and full-product release independently. No gate passes on screenshots or build alone.

## Proposed targets and measurement

These are proposed acceptance targets for an initial supported Windows profile, not measured claims. Run an initial benchmark, record hardware, software, workloads and sampling before the lead confirms thresholds. Suggested starting criteria are zero unexplained data loss, zero cross-company disclosure, no unresolved critical security findings, successful restore from a verified backup, and all supported first-run and non-3D core paths passing on a clean account. Aim for 60 fps at 1080p on the named target GPU with 95th-percentile frame time at or below 22 ms during a reproducible walk. If hardware cannot meet this, measure and document practical quality modes, then revise the target with evidence. A single 24-frame callback sample is insufficient.

## Supported provider matrix and deferred IDE scope

Before release publish a row for each supported runtime containing name, version, local versus remote, supported account sign-in, key requirement if applicable, permissions, availability test, failure behavior, quotas/cost information and the exact verified workflow. Existing UI options are not proof that an account connection, billing limit or execution path is supported. No live credential belongs in acceptance fixtures. Verify official provider documentation before making current compatibility claims.

Initial release IDE scope is editing, project search, diff review and explicit test/terminal execution under trusted workspace boundaries. Language-server integration, semantic refactoring, full debugger, extensions and marketplace are POST unless separately accepted into NOW with measurable scope and a security review. This decision is a scope distinction, not a claim those capabilities exist.

## Risks, decisions and ten-phase traceability

| Area | Current evidence and risk | Required decision or mitigation |
| --- | --- | --- |
| Working tree and distribution | Main includes extensive untracked source and current launcher is older than verified desktop builds. | REL-02 inventory and verified snapshot precede packaging. |
| Data recovery | Schema reaches 12 and downgrade scripts 10-12 are not validated. | DATA-01 restore a copied backup before any migration or upgrade claim. |
| Source and output evidence | CLI submission has a fixture-tested review path, while API/CLI/snapshot records are not a unified verified deliverable. | RUN-01/02 preserve source, truncation, criteria evidence and human approval. |
| Real AI execution | Local director generation and manual staged snapshots passed in disposable data. Autonomous workers were not verified. | CONN-01 and AUTO-01 must demonstrate authorized real executions and recovery. |
| Workspace authority | Runtime read-only/workspace-write flags exist, but no OS sandbox guarantee has been demonstrated. | SAFE-01 review roots, processes and real permission boundaries. |
| Visual quality | Last eye-level view has stylized vegetation and people. | WORLD-01 original or licensed asset provenance, runtime visual gates and measured performance. |
| Process cancellation | Most recent full backend suite passed on this Windows session. | Reproduce in supported deployment environments and retain failure and race tests. |
| Resource constraints | D: previously had less than 0.5 GiB available. | REL-01 reports low space and selected target, never deletes files. |

The ten requested improvement areas map to source and backups (REL-01/02, DATA-01), workspace editing and tools (SAFE-01, IDE-01/04), company and workers (ORG-01/02), connections (CONN-01), director and plans (WORK-01), evidence and review (RUN-01/02), real handoffs (AUTO-01), recovery and budgets (REC-01/BUD-01), visual world (WORLD-01), and production validation/distribution (SEC-01, UX-01, PERF-01, REL-03/04). These mappings organize the promise. They do not assert completion.
