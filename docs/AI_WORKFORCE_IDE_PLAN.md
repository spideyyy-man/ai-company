# AI Company — Agent Workforce IDE: Product and Implementation Plan

Date: 2026-12-13 | Status: Direction confirmed; plan v1

## Current roadmap and implementation index

The historical plan below preserves the original product direction and earlier observations. For current priorities, dependencies, ownership, verification and release gates, use [PRODUCTION_ROADMAP.md](PRODUCTION_ROADMAP.md). Its NOW and POST labels govern planning, and current evidence is in the latest entries of [AGENTS_HANDOFF.md](../AGENTS_HANDOFF.md).

- Release preflight and reproducible source: REL-01 and REL-02.
- Backups, workspace trust and IDE workflows: DATA-01, SAFE-01 and IDE-01 through IDE-04.
- Company, workers, accounts and director: ORG-01, ORG-02, CONN-01 and WORK-01.
- Run evidence, approvals, recovery and budget visibility: RUN-01, RUN-02, REC-01 and BUD-01. See [EXECUTION_PRODUCTION.md](EXECUTION_PRODUCTION.md).
- Beginner experience, optional campus and performance: UX-01, WORLD-01 and PERF-01. See [WORKSPACE_EXPERIENCE.md](WORKSPACE_EXPERIENCE.md).
- Independent security and Windows release: SEC-01, REL-03 and REL-04.

Start with the release preflight, then secure source recovery and backup before data migration or release. A green build alone does not prove an end-to-end workflow, production readiness or autonomous execution.

## Product thesis
AI Company is an agent-workforce IDE, not a chat wrapper or a collection of prompt boxes. The user operates a persistent company with departments, specialised workers, connected tools/accounts, projects, assignments, execution policies and durable deliverables. The user delegates outcomes; the system coordinates workers and exposes control, evidence and progress.

Core promise: assign work to a workforce, supervise execution, inspect the work, and improve the organisation from measurable results.

## Product mental model
Company → Departments → Workers → Assignments → Execution runs → Deliverables → Evaluation.

A worker is a persistent organisational entity. An execution is a time-bounded attempt to complete an assignment. Do not conflate the two. Cross-cutting systems include projects, provider/CLI connections, permissions, company memory, audit trail, scheduling, notifications and human approvals.

## Primary operator journey
1. Select or create a company.
2. Configure purpose, operating rules and projects.
3. Create departments and define responsibility.
4. Hire workers with roles, skills, mission, instructions, memory and capacity.
5. Connect provider accounts and grant least-privilege access to workers.
6. Create work with outcome, context, acceptance criteria, priority and dependencies.
7. Assign one accountable owner; add collaborators/reviewers explicitly.
8. Validate readiness: worker active, access granted, runtime/model available, dependencies ready.
9. Start or schedul
e execution.
10. Follow status and elapsed time; inspect event timeline and worker activity.
11. Review deliverables against acceptance criteria; approve or request revision.
12. Close the assignment with a durable result and execution history.
13. Use history and evaluation to improve the organisation.

At every point the operator should know what needs attention, who owns it, what is running, what is blocked, what finished and what evidence supports the result.

## Navigation architecture
Keep company context persistent. Separate operations from organisation management and spatial exploration.
- Overview: company pulse, attention queue, active runs, recent deliverables and bottlenecks.
- Work: assignment intake, board/list, prioritisation, dependencies and ownership.
- Workforce: departments, workers, skills, capacity, memory and policies.
- Runs: live executions, history, timeline, logs/output, cancellation and retry.
- Connections: provider accounts, CLI runtimes, local models and access grants.
- 3D campus: optional spatial view of departments and workers; never required for core operation.
- Company settings: identity, purpose, policy, projects, lifecycle and audit.

Map current People, Departments, Work desk, Executions, 3D world and AI connections into this hierarchy incrementally. Preserve backend commands and existing behaviour.

## Unified Work and Runs experience
Work and Runs are distinct but linked views.

### Work
- Assignment states must map to actual persisted states; do not invent backend states.
- Each item shows outcome/title, accountable worker, department/project, priority, dependency state, due date 
if configured, current status and latest run.
- Detail shows brief, context, acceptance criteria, owner, collaborators, dependencies, decisions, deliverables and run history.
- Actions: create, assign/reassign, start, review, approve, request revision and cancel. Pause/intervention only if supported.
- Show readiness blockers before start.

### Runs
- Each run shows assignment, worker(s), runtime/provider/account, start/end, elapsed duration, terminal status, retry lineage and output availability.
- Running elapsed time is computed from start time and current time. Completed duration uses persisted start/end timestamps. Never fabricate duration.
- Show only event types actually persisted.
- Output viewer must identify bounded/truncated capture.
- Retry creates a new run linked to the same assignment and previous attempt; never overwrite historical evidence.
- Cancellation must distinguish request from confirmed process termination.

### Cross-links
- Assignment detail links to all runs.
- Run detail links to its assignment and worker profile.
- Worker profile links to current assignments and run history.
- Overview aggregates live work without becoming a second source of truth.

## Current implementation baseline (source inspected 2026-12-13)
Existing functionality to preserve:
- Company/world directory and editable settings in WorldDetails; create flow in Palace.
- Departments and employee/worker records in Workforce.
- Work desk and department intake in WorkDesk.
- ExecutionDesk starts assigned work for an employee using a connected CLI account.
- ExecutionHistory displays persisted run records, filters, output and cance
llation.
- Connections / AccountDirectory / TerminalAccounts manage provider and runtime connections.
- Employee access grants, memory, skills and policies exist.
- WorkforceHall is lazy-loaded and must remain optional to core operation.
- Rust/Tauri IPC and SQLite persistence underpin company, workforce, work and execution.

Gaps to verify before claiming orchestration:
- Whether a run supports multiple workers or only one selected employee.
- Whether assignment dependencies, handoffs, structured run events, approvals and durable deliverables are persisted.
- Polling/output snapshots are not equivalent to a live event stream.
- Work and execution are separate surfaces; active-run messaging is currently a small banner.
- Styling is inconsistent across Palace, Workforce, Connectivity and AccountDirectory.

## First delivery: visual and navigation foundation
Scope: company settings/create flow, navigation shell, Work and Runs entry points, responsive controls. Keep connection behaviour and IPC contracts stable.

### A. Company settings and creation
- Deliberate settings layout: identity, purpose/profile, appearance/accent, projects, lifecycle/history.
- Explicit Edit / Save / Cancel states, dirty-state protection, validation, pending feedback and recoverable errors.
- Create and edit forms share components/tokens.
- Prevent overflow with border-box sizing, min-width:0, width:100%, minmax(0,1fr), wrapping/truncation and viewport-contained dropdowns.
- Preserve revision/concurrency checks and IPC semantics.

### B. Shared visual system
- Central semantic tokens: canvas, surface, border, text, muted text, accent, danger, warnin
g, success, focus ring, spacing, radii, typography and motion.
- Premium technical-workspace aesthetic: calm graphite foundation, restrained neutral surfaces, one deliberate accent and disciplined density.
- Avoid random gradients, heavy glass effects, decorative borders, oversized cards and gratuitous hover animation.
- Standardise fields, selects, textareas, buttons, tabs, tables, dialogs and status states.
- Respect reduced motion and keyboard focus.

### C. Navigation
- Persistent company identity and clear primary navigation.
- Group Work and Runs separately from Workforce and Connections; keep 3D campus distinct.
- Preserve company/section context where safe.
- Show counts and attention indicators only when grounded in actual data.

### D. Work-to-run lifecycle
- Clear path from assignment creation to owner, readiness, start, live monitoring and review.
- Work detail surfaces latest run and all attempts.
- Runs surfaces originating assignment and worker.
- Correct elapsed time for running work and final duration for completed runs.
- Keep current execution semantics until backend verification supports more.

### E. Connections preservation
- No provider/CLI rewrite in the visual pass.
- Retain multi-account support, account selection, local model discovery, terminal clients and per-worker grants.
- Add regression coverage for navigation and account/access readiness.

## Structured assignments

In Work, record a title, brief, acceptance criteria and expected deliverable. Input references are optional. Priority can be low, normal or high. Priority describes the request and does not schedule a run. The existing owner and collaborator records continue to identify the people responsible.

A dependency must reach **accepted** before it clears. A missing or cancelled dependency still blocks the assignment. If the board and saved readiness disagree, refresh the board. The editor excludes the assignment itself and its dependents from the list of possible prerequisites. Readiness and run status remain separate.

SQLite schema 8 adds `palace_contract_revisions` with version 1 details keyed to the existing company, work and event revision. The current contract view selects the latest saved contract even if a subsequent work event changed only the workflow state. Legacy assignments retain their original records without generated criteria.

The manual rollback script `src-tauri/src/assignment_v8_down.sql` is for an offline backup. It rejects open structured work because schema 7 cannot enforce the dependency check. It archives revision rows as `palace_contract_revisions_v8_backup`. See the latest entries in `AGENTS_HANDOFF.md` for verification results and remaining work.

## Later capability roadmap — real orchestration
1. Structured assignment contract: brief, acceptance criteria, inputs, output schema, priority and dependencies.
2. Worker capability registry: skills, tools, model/runtime compatibility, permissions, capa
