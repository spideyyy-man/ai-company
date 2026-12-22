# Execution production plan

This plan describes work still required for a reliable Windows, local-first release. It is not a claim that execution is autonomous or release-ready. The current director uses a selected local Ollama model to propose text. A person chooses owners, edits a project route, delegates, and reviews the result. Existing tests have exercised a local model and a manually approved two-stage snapshot route using disposable data. They have not proved unattended multi-agent work.

## Current ownership and entry points

| Area | Current files and entry points | Established behavior and gap |
|---|---|---|
| Director | `src-tauri/src/director.rs`, `src/components/DirectorBrief.tsx` | Scoped local conversation and manually reviewed proposals. Output is not proof of a viable plan or execution. |
| Plans and assignments | `src-tauri/src/project_plan.rs`, `palace_work.rs`, `assignment.rs`, `src/components/StagePlanner.tsx`, `WorkDesk.tsx` | Revisioned editable plan and explicit delegation through existing assignment model. Accepted stages transfer to a subsequent owner. |
| Worker execution | `src-tauri/src/connectivity.rs`, `ExecutionDesk.tsx` | Scoped CLI and API paths apply account grants and assignment checks. CLI attempts have a persisted lifecycle. API results and local snapshots do not yet share the CLI ledger. |
| History and review | `run_history.rs`, `ExecutionHistory.tsx`, `palace_work.rs` | Paged runs and manual review. A successful CLI run can be explicitly submitted as an artifact with its run ID and original assignment revision. Review is not a claim of success. |
| Grants and instructions | `employeeConnectivity.ts`, `EmployeeAccess.tsx`, `palace_policy.rs`, `operating_instructions.rs` | Per-worker account/report permissions and supplied instruction text. Imported skills are text snapshots, not executable skills. The artifact version budget is not a cost limit. |
| Storage | `src-tauri/src/db.rs`, migrations through `execution_context_v12.sql` | Schema 12 is recorded in the current implementation. Downgrades for versions 10–12 are not validated. Preserve a separate backup before migrations or restore testing. |

## Delivery order and acceptance

1. **Release baseline.** Preserve the original checkout and current binaries. Establish a reviewed, reproducible release commit containing required source, migrations, lockfiles and licensed assets. The preflight below flags the current dirty or untracked source and absent release evidence. Do not stage or commit user work without an agreed delivery action. Record exact source revision, toolchain, Windows version, artifact hash and installation test in the release record.

2. **One attempt ledger.** Extend the existing `connectivity_executions` and `execution_assignment_context` model rather than creating a competing history. Add a transactional migration and typed adapter field for API, CLI and local snapshot attempts. Save company, project, assignment revision, accountable owner, actual executor, permissions, runtime/model identity, start/end, outcome, output location and explicit truncation metadata. Handle legacy rows as unavailable, not inferred. Output must never imply criterion completion. Add API lifecycle persistence before offering API results as reviewed artifacts.

3. **Evidence and human decisions.** Link each delivery to one immutable attempt ID or a clearly labelled manually supplied artifact. Keep an audit record of the criteria at launch and later human decisions. Require an explicit reviewer note and decision per criterion, with missing or inconclusive evidence visible. Mark truncated capture incomplete throughout Runs and Work. CLI output currently uses the `[stdout truncated at 512 KiB]` marker and the review view warns about that marker. Replace this fragile text convention with persisted capture metadata in the ledger. Do not advance a stage merely because a process returned exit code zero.

4. **Capability and readiness.** Add stable capability records for explicit worker role, configured tools, runtime and account grants, and compatible model. Keep assessment scores distinct from executable permissions. Add a read-only readiness IPC returning structured blockers for active worker, scoped project and assignment, accepted dependencies, current revision, selected account/model, provider state, permitted directory and approval status. Recheck the same conditions inside the launch transaction; the UI is guidance, never the authority. Keep unknown provider health and costs as unknown.

5. **Execution control and automation.** Use a durable queue linked to an approved project plan revision. Define one accountable worker per step and explicit handoff prerequisites. Persist transitions and idempotency keys in SQLite before spawning. Give users pause/cancel/approval controls with truthful process state. Do not infer parallel work from a suggested plan. Start with one reviewed stage end to end, then expand to a bounded multi-stage run after real-provider acceptance and failure tests.

6. **Permissions and budgets.** Scope every read and mutation by company, linked project and employee grant. Store credentials in the existing vault, never in prompts, logs or fixtures. Require explicit directory selection and enforce directory boundaries for each adapter, including symlink and reparse-point escapes. Introduce persisted limits for run count, elapsed time and explicit provider cost ceilings where reliable cost data exists. Refuse unsupported hard cost guarantees instead of estimating silently. Atomically reserve budget at launch, reconcile actual usage on completion and surface unavailable pricing.

7. **Recovery and workspace review.** On restart, distinguish interrupted from running and avoid claiming a child stopped without confirming its state. Reconcile incomplete outputs and budget reservations. Resume only explicitly supported idempotent steps, with user-visible confirmation of uncertainty. Restrict write-capable execution to an approved project scope. Show a reviewable before/after change list with additions, edits and deletions before accepting a deliverable. Avoid following links outside the approved root or silently discarding user changes.

8. **Observable status.** Derive Work, Runs and 3D employee status from persisted transitions and actual process evidence. Make the non-3D controls complete. Include accessible failure and retry paths, stable company isolation, bounded output and resource cleanup. Delay event-driven 3D animation until its event source and ownership semantics are verified.

## Required tests

- Migration fixtures from every supported schema, backup/restore and rejection of unsupported future schemas. A failed migration must leave the prior database intact. Test explicit downgrade only where a validated script exists.
- Two companies sharing a project, independent unlink, cross-company read/write attempts, retired workers, revoked account/report grants, deleted projects and stale revisions. Verify no leakage in history, output, plan or skill instructions.
- Start, success, failure, timeout, cancellation failure/retry, natural exit race, duplicate launch and restart interruption. Use a harmless disposable process and a temporary database. Test API paths through a local fake server and a separately documented authorized live-provider acceptance before making provider claims.
- Criteria, delivery source, unchanged captured revision, empty output, 512 KiB truncation, duplicate submission, reviewer decisions and staged handoff. A successful process must remain unaccepted until explicit review. Test legacy rows without invented attribution.
- Budget reservations under concurrent requests, unavailable cost data, disconnected local model, replay after crash, symlink/junction boundary escapes, read-only mode and workspace diff accuracy. Assert operations stop at each unmet hard prerequisite.
- Native UI at desktop and narrow widths, keyboard access, first-run empty states, long labels, persisted restarts and optional WebGL fallback. Capture actual app evidence and record hardware and configuration for performance assertions.

## Read-only release preflight

Run `node tools/release-preflight.mjs` from the repository. It exits 1 on blockers and 0 only when its static checks find none. The check reads Git state without optional index writes, examines required sources and assets, and checks for `release-evidence.json`. It does not run tests, verify the truth of evidence or inspect credentials.

The evidence file is a release-time record, not user data. Its `commit` must equal the current Git commit. For each of `frontendTests`, `backendTests`, `desktopAcceptance`, `securityReview`, `migrationRestore` and `licenseReview`, provide an object with `status: "pass"` and a nonempty `reference` identifying the reviewed evidence. A missing or stale record fails closed. A passing preflight is a starting check, not independent release approval.

Run `node --test tools/release-preflight.node-check.mjs` for disposable fixture checks. The current checkout is expected to fail because required GLBs and application source are untracked, tracked source is modified, and the release evidence record does not exist. Do not interpret that as permission to stage or overwrite those changes.
