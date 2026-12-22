# Agents Handoff — AI Company
Last updated: 2026-12-15
Repository: `D:\spideyy\Software Development\AI Company`
Device: `HYATT-ADMIN`
Branch: `main` (verify before making changes)

## Purpose
This file is the shared source of truth for three ChatGPT work sessions collaborating on the AI Company frontend audit and remediation. Read this file before inspecting or editing the repository. Update the **Handoff Log** and **Current State** after meaningful work so the other sessions can continue without reconstructing chat history.

## Project objective
Bring the entire AI Company frontend to a reliable, coherent, production-quality standard. This includes every route and workflow, not only connectivity/execution, and explicitly includes the 3D office/workforce hall. Do not equate a successful build with a finished frontend.

## Collaboration protocol
1. One session acts as **Lead / Integrator** and owns the overall issue list, priorities, and final acceptance.
2. Other sessions should take clearly separated audit areas. Before editing, record the area and files they intend to touch in the Handoff Log.
3. Do not have two sessions edit the same files concurrently. Prefer independent review findings first; then assign isolated fixes.
4. Every finding must include: screen/workflow, reproducible steps, expected behaviour, actual behaviour, severity (P0–P3), evidence, and suggested fix.
5. Every fix must include changed files, tests run, results, and any remaining uncertainty.
6. Re-read this file and the current git status before starting. Preserve all pre-existing user changes.
7. Do not reset, clean, overwrite, stage, or commit unrelated work. Do not commit unless the user explicitly requests it.
8. Never claim a feature was tested unless it was actually exercised. Separate code-level confidence from live desktop/browser verification.

## Suggested division of labour
### Session A — Lead / Integrator (this ChatGPT session)
- Maintain this handoff file and the master issue register.
- Audit application architecture, route inventory, navigation, and cross-screen consistency.
- Coordinate assignments and resolve conflicting recommendations.
- Review fixes, run final integrated verification, and issue the readiness verdict.
- Avoid duplicating another session's assigned implementation work.

### Session B — UX / Visual / Accessibility audit
- Inspect all routes and screens visually at desktop and narrow viewport sizes.
- Audit hierarchy, typography, spacing, contrast, interaction feedback, empty/loading/error states, keyboard access, focus management, and responsive layouts.
- Inspect the 3D office from a usability and visual clarity perspective.
- Deliver a ranked findings report with screenshots/evidence and exact file/component references.
- Do not make broad redesign changes before coordinating file ownership.

### Session C — Functional / Performance / 3D audit
- Exercise every visible control and complete user workflows end-to-end.
- Focus on connectivity, accounts, employee access, memory, execution lifecycle, history, persistence, and error recovery.
- Audit the 3D scene's loading, navigation, hit targets, cleanup, memory, rendering cost, and bundle splitting.
- Identify dead controls, mocked behaviour, race conditions, state inconsistencies, and unverified integrations.
- Deliver reproducible findings and targeted tests. Coordinate before editing shared files.

These roles are suggestions; reassign them if the other sessions have stronger capabilities. The critical requirement is non-overlapping ownership and a single integration lead.

## Known repository and implementation context
The repository is a desktop application with a React/TypeScript/Vite frontend and a Rust/Tauri backend. Relevant areas include:
- `src/` — frontend source and components.
- `src-tauri/` — Rust backend, IPC commands, database and migrations.
- `e2e/` — end-to-end tests.
- `docs/` — implementation and backend documentation.
- `design-refs/` — design references.

Existing frontend areas/components previously identified:
- AccountDirectory
- EmployeeAccess
- EmployeeMemory
- ExecutionDesk
- ExecutionHistory
- 3D WorkforceHall / OfficeWalk
- Shared connectivity IPC and state infrastructure
- Dashboard, navigation, and other routes (inventory must be rediscovered from current source; this list is not exhaustive).

## Recent connectivity and execution lifecycle work
The following work was reported as implemented in the current repository during the 2026-12-12 session. Verify current files and git status before relying on it:
- Added SQLite migration v6 in `src-tauri/src/connectivity_v6.sql`.
- Execution records now support queued, running, succeeded, failed, timed_out, cancelled, and interrupted states.
- Added process ID and output byte metadata to execution records.
- Added CLI execution cancellation command; Windows process-tree termination uses taskkill.
- Added execution output snapshot retrieval and incremental stdout/stderr persistence with bounded capture.
- Startup marks leftover queued/running executions as interrupted.
- Execution History can refresh an opened running execution and expose cancellation.
- Execution Desk directs users to Execution History for output and cancellation.
- Updated connectivity and frontend implementation documentation.
- Rust test suite last reported: 29 passed, 0 failed.
- Frontend suite last reported: 14 passed, 0 failed.
- Production build last reported successful.
- `git diff --check` last reported clean apart from line-ending warnings.
- A prior E2E connectivity-directory test passed after fixing its task textarea selector.
- No live authenticated provider generation or real CLI cancellation was verified in a packaged desktop acceptance test.

Important known limitations / risks:
- Execution output refresh is polling-based, not push-streamed.
- Only the opened running execution is actively refreshed in the history UI.
- Process resume/recovery is not supported; interrupted executions are historical records.
- Cancellation failure handling and process-exit races deserve targeted tests.
- WorkforceHall bundle was previously about 968 KB minified / 263 KB gzip; investigate lazy loading and splitting.
- Responsive UX, accessibility, complete visual consistency, and the entire 3D office have NOT been comprehensively audited.

## Audit severity definitions
- **P0 — Critical:** data loss, security/privacy exposure, destructive incorrect behaviour, app unusable.
- **P1 — Major:** core workflow broken, misleading state, major navigation or reliability defect.
- **P2 — Moderate:** significant usability, accessibility, responsiveness, or performance problem.
- **P3 — Polish:** minor visual inconsistency or low-impact refinement.

## Required audit coverage
1. Route/screen/component inventory.
2. Navigation and application shell.
3. Dashboard and workforce/employee management.
4. Account directory and provider connectivity, including multiple profiles per provider.
5. Employee permissions and access restrictions.
6. Employee memory: create/edit/archive, scope isolation, persistence.
7. Execution desk: prerequisites, account/model selection, validation, busy states.
8. Execution history: all statuses, output, timestamps, duration, cancellation, restart behaviour.
9. 3D office/workforce hall: loading, controls, selection, readability, fallback, performance, cleanup.
10. Settings and every remaining discovered route.
11. Responsive behaviour, accessibility, error/empty/loading states.
12. Bundle/runtime performance and IPC/polling efficiency.

## Verification rules
Run only checks relevant to the files changed, then run the integrated suite before declaring completion:
- Frontend unit tests (discover exact package scripts first).
- TypeScript check and production build.
- Rust tests if backend code/contracts changed.
- E2E tests for the affected workflows.
- Manual/browser or packaged desktop checks for visual and real interaction claims.
Record exact commands and pass/fail counts. If the packaged desktop app, credentials, or a provider is unavailable, state that limitation explicitly.

## Current state
- Page review in progress. Keep the accepted assignment behavior and isolate all fixture data.
- Full frontend audit: **not yet completed**.
- Structured assignments passed focused tests and desktop acceptance. The separate Windows process cancellation check remains open. Company creation and settings, Work and Runs navigation, and the campus registers have separate evidence below.
- Current working tree: contains pre-existing modified/untracked work from ongoing development. Inspect `git status --short` before touching anything.
- No commit should be made without explicit user approval.

## Handoff Log
Append entries in this format:
`YYYY-MM-DD HH:MM IST | Session/Agent | Area owned | Files touched | Findings/fixes | Tests and results | Remaining work`

- 2026-12-12 | Lead | Initial handoff created | `AGENTS_HANDOFF.md` | Captured known repository context, execution lifecycle work, risks, audit coverage, collaboration rules, and proposed work split | No repository code changed by this handoff | Full frontend audit and verification remain open

## Instructions for the next session
Start by reading this file, then inspect `git status --short`, package scripts, route definitions, and the actual source tree. Do not assume the known component list is complete. First produce an evidence-based inventory and findings; then coordinate ownership before implementing overlapping changes.

### Handoff Log continuation — Session C audit checkpoint 01

2026-12-12 18:13 IST | Functional audit | Execution history, cancellation and polling | AGENTS_HANDOFF.md append only | Lead owns remediation assignment and final acceptance. Audit session claims no source files. | npm.cmd test passed 14/14 across five files. | Findings below are source-verified. Packaged cancellation and process-failure paths were not exercised.

**Current state update for Lead.** Branch main contains existing tracked modifications and untracked files. Existing navigation includes 3D world, Departments, People, Work desk, AI connections and Executions. The hall is already lazy-loaded (Workforce.tsx:18). Full-route and visual acceptance remain open.

|Severity and workflow|Reproduction and expectation|Observed source behaviour and evidence|Suggested fix|
|---|---|---|---|
|P1 — Cancel a running CLI task|In a disposable test, make process termination fail and request cancellation. Expect the task to remain visibly unconfirmed until termination is verified.|connectivity.rs:1105 persists cancelled before taskkill starts at line 1116. Failure returns an error without reverting the terminal status. ExecutionHistory.tsx:90 only exposes Cancel for running rows. A live process could lose its visible stop action.|Track cancellation requested separately, reconcile against observed process exit, and test failure plus natural-exit races.|
|P2 — Inspect an empty live output panel|Open a running execution before its first output arrives. Expect guidance matching incremental snapshots.|ExecutionHistory.tsx:16 says output appears on completion. Lines 40–43 already request snapshots for the opened running record.|Use “Waiting for output” and retain the distinct completed-empty message.|
|P2 — Monitor a long-running execution|Open one running row and leave History visible. Expect only changing data to refresh on the three-second interval.|ExecutionHistory.tsx:35–42 reloads the latest 100 records, all account labels and the selected snapshot every poll. The list query itself selects output/error, including completed rows. Transfer cost depends on history size and has not been benchmarked.|Cache labels, poll active records and refresh list metadata on transitions. Measure payload sizes with a populated disposable database.|

Lead coordination request: assign source ownership before remediation. No shared source edits, reset, staging or commit performed by this audit pass.


# ACTIVE ENGINEERING MISSION — EXECUTE, DO NOT JUST AUDIT
Updated: 2026-12-12

This section supersedes the earlier generic suggested division of labour. The goal is to deliver tested code changes. A report without reproducible evidence and implemented fixes is an incomplete assignment.

## Shared start protocol — mandatory for all three sessions
1. Read this entire handoff.
2. Run `git status --short` and record the result. Do not clean or reset the tree.
3. Inspect `package.json`, route/navigation entry points, and relevant source before editing.
4. Record your ownership in the Handoff Log before modifying files.
5. Do not edit files owned by another session. If a cross-boundary change is essential, log the request and coordinate first.
6. Make small, coherent changes. Run the narrowest relevant tests after each meaningful change.
7. Update the issue register and Handoff Log with exact files, commands, results, and unresolved risks.
8. Do not stage or commit. Do not claim visual/manual validation unless you actually used the running app.

## Mission A — Lead session (this account): product integrity, core workflows, integration
**Objective:** Prove that the product's primary workflows work from user action through persisted backend state, then integrate the other agents' work without regressions.

**Primary ownership:**
- `src/api.ts`, `src/main.tsx`, `src/connectIpc.ts`, `src/connectivityTypes.ts`, `src/employeeConnectivity.ts`
- `src/components/AccountDirectory.tsx`
- `src/components/EmployeeAccess.tsx`
- `src/components/EmployeeMemory.tsx`
- `src/components/ExecutionDesk.tsx`
- `src/components/ExecutionHistory.tsx`
- Relevant backend and E2E tests under `src-tauri/` and `e2e/`

**Hard tasks:**
1. Build a route/screen and primary-workflow inventory from the actual source. Identify every path into the core workflows.
2. Exercise the full account lifecycle: connect, invalid credentials, multiple profiles per provider, select account, disconnect, restart persistence. Confirm UI state matches SQLite/backend state.
3. Exercise employee access and memory lifecycle: grant/deny, scope isolation, create/edit/archive, cancel, reload, restart. Look for privilege leaks and stale UI state.
4. Exercise execution end-to-end: missing prerequisites, provider/account/model selection, queued/running, incremental output, success/failure/timeout, cancellation, cancellation failure, restart/interrupted. Add regression tests for every defect found.
5. Investigate execution race conditions: process exits before PID persistence; cancellation races with completion; output arrives after terminal state; duplicate cancel; app closes during execution. Fix only with tests.
6. Inspect IPC error handling and user-facing recovery. No swallowed errors, fake success, stale state, or controls that appear active but do nothing.
7. Integrate the visual and 3D agents' changes. Run the complete test/build suite and inspect the final diff for unintended changes.

**Acceptance criteria:**
- Every core workflow has a reproducible test or documented manual acceptance path.
- Backend and frontend agree on execution state and persisted account/memory state.
- No P0/P1 issue remains open without an explicit blocker and rationale.
- Frontend tests, TypeScript, production build, Rust tests (when backend changed), and relevant E2E tests are reported with exact results.
- No unrelated user work is staged, reverted, or committed.

**Do not:** perform a broad redesign of shared CSS or rewrite the 3D scene. Those belong to other missions.

## Mission B — Plus account 2: visual UX, responsive design, accessibility
**Objective:** Make the whole product visually coherent and easy to operate. Do not stop at a critique—implement the highest-impact fixes in your owned files.

**Primary ownership:**
- `src/style.css`
- `src/components/AccountDirectory.css`
- `src/components/Connectivity.css`
- `src/components/Workforce.css`
- `src/components/Palace.css`
- Visual-only changes in page/component TSX after checking with Mission A if the same TSX file is shared.
- Do not edit `OfficeWalk.tsx`, `WorkforceHall.tsx`, `OfficeRoom.tsx`, `OfficePrimitives.tsx`, `src/scene/*`, IPC contracts, or Rust files.

**Hard tasks:**
1. Create a screen-by-screen visual inventory using actual running-app screenshots. Cover every route, not only the dashboard.
2. Identify and fix inconsistent typography, spacing, density, colour tokens, borders, radii, alignment, hierarchy, and action priority.
3. Test desktop and narrow viewport widths. Fix overflow, clipped dialogs, unusable tables, broken navigation, and controls that become unreachable.
4. Audit keyboard navigation, visible focus, semantic labels, contrast, dialog focus/escape behaviour, and reduced-motion preferences. Implement fixes where within ownership.
5. Standardise loading, empty, success, warning, and error presentation. Avoid fake skeletons or decorative status indicators.
6. Remove abrupt transitions, excessive hover animation, inconsistent durations, and layout shifts. Motion must communicate state, not decorate every element.
7. Preserve the product's existing identity; do not introduce a new colour system or wholesale redesign without a documented reason.

**Acceptance criteria:**
- Every route has before/after evidence or a clear reason no change was needed.
- All primary controls remain visible and usable at desktop and narrow viewport sizes.
- Keyboard focus is visible and logical; dialogs and forms are operable without a mouse.
- No CSS regressions in the 3D office (coordinate any shared global style changes with Mission C).
- Report exact files changed and test/build results. Include screenshots or reproducible descriptions for visual claims.

## Mission C — Plus account 3: 3D office, rendering performance, runtime stability
**Objective:** Turn the 3D office/workforce hall into a performant, reliable, understandable feature on ordinary hardware. This is an engineering task, not an invitation to add visual effects.

**Primary ownership:**
- `src/components/WorkforceHall.tsx`
- `src/components/OfficeWalk.tsx`
- `src/components/OfficeRoom.tsx`
- `src/components/OfficePrimitives.tsx`
- `src/components/EmployeeCharacter.tsx`
- `src/components/CampusGardens.tsx`
- `src/components/CampusLandscape.tsx`
- `src/components/CampusMap.tsx`
- `src/components/CampusSurface.tsx`
- `src/components/CompanyAreas.tsx`
- `src/components/Palace.tsx` (3D scene logic only; coordinate CSS with Mission B)
- `src/components/AtriumDetails.tsx`, `src/components/WorldDetails.tsx`, `src/components/OfficeFinish.tsx`
- `src/scene/*`
- 3D-specific tests and performance documentation.

**Hard tasks:**
1. Map the complete 3D scene graph, route entry, asset loading, camera controls, interaction handlers, and state ownership.
2. Reproduce and measure initial load time, bundle contribution, frame rate where tooling allows, memory growth, and navigation responsiveness. Record hardware/environment and measurement method.
3. Address the previously observed WorkforceHall chunk (~968 KB minified / ~263 KB gzip): evaluate lazy loading, route-level splitting, dynamic imports, dependency duplication, and asset compression. Show before/after build output.
4. Inspect scene complexity, geometry/material reuse, texture sizes, draw calls where measurable, unnecessary re-renders, animation loops, event listeners, and disposal/cleanup.
5. Test camera movement, map/room transitions, selection hitboxes, employee status visibility, scene fallback, repeated mount/unmount, and window resize.
6. Ensure critical employee/workforce information has a usable non-3D or accessible alternative. Do not make important actions discoverable only by clicking tiny 3D objects.
7. Fix the most severe performance and usability issues. Avoid adding visual complexity until performance and interaction are stable.

**Acceptance criteria:**
- Before/after bundle measurements are recorded.
- No unbounded animation loop, leaked listener, or growing resource leak remains in inspected paths.
- Scene loads and remains navigable after repeated route entry/exit and viewport resize.
- Core employee/workforce information is accessible without relying exclusively on 3D hit targets.
- 3D-specific tests or a precise manual acceptance checklist are provided.
- Mission B is consulted before modifying shared global styles.

## Shared issue register — maintain in this file
Use one row per issue. Do not duplicate the same defect under multiple names.

| ID | Severity | Area / screen | Reproduction + evidence | Owner | Status | Fix / verification |
|---|---|---|---|---|---|---|
| AIC-001 | P2 | WorkforceHall bundle | Previously measured ~968 KB minified / ~263 KB gzip; remeasure current build | Mission C | Open | Baseline and post-fix build output |
| AIC-002 | P1 | Execution cancellation | Prior taskkill failure marked a live execution cancelled | Functional implementation | Fixed | Windows tests cover failed stop, successful retry, duplicate stop and prior natural exit. Desktop history verifies rejected stop remains actionable. |
| AIC-003 | P2 | Responsive/accessibility | Full route audit not yet performed | Mission B | Open | Screenshot and keyboard evidence per route |

Add findings only after reproducing them. Change status to Fixed only when the fix is verified.

## Definition of done — applies to every mission
A mission is not complete when the code merely compiles. It is complete when:
- its owned surface has been inspected in the running application;
- findings have been prioritised and actionable defects fixed;
- tests or manual acceptance evidence prove the fix;
- no known regression was introduced;
- exact limitations and unverified conditions are documented;
- the Handoff Log has a final summary.

## First tasks to execute now
- **Mission A:** capture clean baseline status/test results, then audit and test execution cancellation races and account/memory persistence.
- **Mission B:** launch the app, capture all route screenshots at desktop and narrow widths, then fix the three most severe cross-screen visual/accessibility defects.
- **Mission C:** capture baseline Vite bundle output and profile WorkforceHall load/mount/unmount behaviour, then implement a measurable bundle/performance improvement.

No agent should wait for the others to finish their entire audit. Work in parallel only within the ownership boundaries above. Reconcile and integrate through this file.


# EXECUTION PROMPT — AUTONOMOUS PRODUCT IMPROVEMENT
This instruction supersedes the earlier narrow mission boundaries, screenshot requirements, and audit-first workflow.

You have broad authority to inspect, decide, implement, refactor, and improve the AI Company application. Do not wait for a predefined list of tiny tasks. Understand the product and make the engineering and product decisions needed to move it forward.

## Objective
Turn the current experimental AI Company application into a substantially more capable, coherent, usable, and reliable product. Prioritise real functionality and meaningful product improvements over process, paperwork, or cosmetic audit activity.

## How to work
- Start by understanding the existing application, its architecture, current state, and unfinished areas.
- Identify the highest-value improvements yourself. Do not wait for the user to specify every feature or implementation detail.
- Execute end-to-end: design the approach, implement it, connect it to real state/backend behaviour, test it, fix regressions, and continue to the next valuable task.
- You have discretion over which components, workflows, architecture, and product features to improve.
- Do not spend time producing screenshot inventories, lengthy audit reports, or ceremonial checklists. Use visual inspection only when it is genuinely needed to solve a concrete UI problem.
- Do not over-prioritise hypothetical security concerns for this experimental project. Apply sensible engineering hygiene, but focus on product capability, usability, and working functionality.
- Do not introduce fake data, fake success states, or decorative controls in place of real functionality.
- Prefer complete workflows and integrated features over isolated polish.
- Keep the application lightweight and responsive. Measure performance when making performance-related changes.
- Add tests for meaningful logic and regressions. Run relevant tests and builds; do not claim success without execution.
- Make reasonable decisions independently. Ask the user only when a decision is genuinely irreversible, requires credentials/permissions, risks data loss, or changes the product direction materially.

## Repository collaboration
- The agents may choose their own implementation areas and are not restricted to the earlier suggested mission boundaries.
- Before substantial edits, briefly announce intended files/area in the Handoff Log so concurrent agents can avoid colliding edits.
- If another agent is already changing the same files, coordinate or choose a different valuable task; do not overwrite their work.
- Preserve all existing user changes. Never reset or clean the working tree.
- Do not stage or commit unless the user explicitly asks.
- Update the Handoff Log with concise facts: what was built, files changed, tests run/results, and what should happen next. Avoid long status essays.

## Definition of useful progress
A task is complete when it creates a working improvement that can be exercised, the relevant tests/build pass, and the handoff log explains the result. If blocked, move to another valuable task and record the blocker briefly.

**Start implementing now. Do not stop after planning or reporting findings.**

- 2026-12-12 18:29 IST | Functional implementation | Execution lifecycle and history | src-tauri/src/connectivity.rs, src/components/ExecutionHistory.tsx, src/connectivityTypes.ts, src/connectIpc.ts | Claimed AIC-002 and associated history data/feedback improvements. Working tree already has tracked and untracked changes on main. | Verification pending | Keeping 3D and shared styling outside this change.

- 2026-12-12 18:42 IST | Functional implementation | Execution history desktop acceptance | e2e/connectivity-directory.mjs | Extending the existing disposable-database test with a seeded execution record and real IPC/UI assertions. | In progress | This fixture does not execute a provider task.

- 2026-12-12 18:48 IST | Functional implementation | Execution lifecycle and history | src-tauri/src/connectivity.rs, src/components/ExecutionHistory.tsx, src/connectivityTypes.ts, e2e/connectivity-directory.mjs | The worker confirms process exit before persisting cancellation. Failed stops remain retryable. The backend blocks account removal while a queued or running task uses the account. History polls metadata and loads output only for the opened execution. Timestamps and duration come from SQLite. | cargo test --offline --manifest-path src-tauri/Cargo.toml 32 passed, including real Windows termination of a benign child after an injected stop failure. npm.cmd test 14 passed. npm.cmd run build passed with the existing 968.24 kB WorkforceHall chunk warning. node --check passed for the updated E2E script. | Desktop acceptance is being rerun with the embedded frontend. Live authenticated provider runs remain unverified.

- 2026-12-12 18:52 IST | Functional implementation | Execution lifecycle desktop acceptance | AGENTS_HANDOFF.md | Embedded debug desktop build and all connectivity acceptance scenarios passed. The execution fixture verifies metadata-only history, a visible rejected cancellation with retry enabled, incremental output and persisted duration. Existing account, memory, permission and restart scenarios passed. | cargo build --offline --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml passed. node e2e/connectivity-directory.mjs passed. git diff --check reported no whitespace errors and emitted existing line-ending warnings. | Live provider-authenticated task runs and termination remain unverified. The test fixture uses a temporary database and the Windows Rust test uses a benign child. The updated executable is src-tauri/target/debug/ai-company.exe.


# PRODUCT EXPANSION MISSION — MULTI-COMPANY WORLDS + TRUE 360° 3D EXPERIENCE
Updated: 2026-12-12
Priority: High. This is an explicit product requirement, not optional ideation.

## Instruction to the next agent
When the user says **"check handoff for the next instruction"**, do not ask them to repeat the requirements or merely summarise this file. Read this entire handoff, inspect the current repository state, identify the highest-priority unfinished requirement in this mission and execute it end-to-end. Continue autonomously through the next tasks until a genuine human decision, credential, permission, destructive action, or material product-direction choice is required. Update this handoff with progress and the next concrete task before stopping.

This mission is additive to the existing AI Company product objective. Preserve existing working features and user changes. Do not blindly rewrite the app or replace its current technology stack.

## Product vision
AI Company must support multiple independent companies/worlds that the user can enter, leave, switch between, and operate without losing context. Each company should feel like its own persistent organisation and explorable 3D workplace. The 3D environment must provide genuine camera freedom and meaningful navigation—not a static room with a few location buttons presented as a 360 experience.

## 1. Multi-company registry and persistent navigation
- Build on the existing authoritative `palace_worlds` registry and world IDs. Do not create a second company registry.
- Provide a clear company switcher that remains reachable from inside a company, including from the main 3D experience. The user must not need to back out through several screens to change companies.
- The switcher should expose the current company, other available companies, archived companies where appropriate, and a clear create-company action.
- Switching companies must update the complete application context: company identity, departments, employees, projects, tasks, memory, activity, settings, 3D environment and any company-scoped resources.
- Persist the last active company across app restart. Provide a predictable fallback if that company is archived, deleted, or inaccessible.
- Make the active company unmistakable in the shell and 3D world. Avoid ambiguous data or actions that silently operate on the wrong company.
- Provide useful empty states for a newly created company rather than showing another company's records or generic fake data.
- Ensure company-specific operations always carry the correct world/company ID through frontend state, IPC commands, backend queries and persistence.
- Audit and close cross-company data leakage. A company must never see, mutate, or accidentally inherit another company's employees, projects, tasks, memory, execution history, settings or private operational data unless an explicit shared resource feature is designed and permissioned.
- Define and test lifecycle behaviour for create, rename/edit, switch, archive, restore and removal (if removal is supported). Preserve historical records safely.

### Acceptance criteria
1. Create at least two companies with different names, departments, employees and projects.
2. Switch between them repeatedly; every visible company-scoped screen and the 3D world must show the selected company's data only.
3. Create/edit data in Company A, switch to B, restart the app, return to A and verify persistence and isolation.
4. Archive/restore a company and verify switcher behaviour and last-active-company fallback.
5. Automated tests cover company ID propagation and cross-company read/write isolation for core entities.
6. There is a fast, obvious route to switch companies from the primary application shell and from the 3D experience.

## 2. Guided company creation
- Make company creation a guided, low-friction flow rather than a bare name field.
- Collect only essential information first: company name and a short description/type. Allow optional configuration later.
- Offer sensible starting templates/presets for common organisational shapes, but make every generated department, role or employee structure editable.
- Explain what will be created before confirming. Never create misleading fake employees, fake activity or fake operational metrics.
- After creation, take the user directly into the new company's world with a useful first-run experience and clear next steps.
- Support editing company profile and structure later without losing existing records.

### Acceptance criteria
A first-time user can create a company, enter it, understand how to add its first department/employee/project, and return to the company switcher without confusion. Creation errors must be recoverable and must not leave a half-created company.

## 3. Genuine 360° camera and navigation system
Implement distinct camera modes with controls appropriate to each mode. Do not label a fixed camera or a single horizontal look control as a complete 360° experience.

### Required modes
- **First-person / walk mode:** immersive eye-level movement through the environment; full horizontal 360° look, useful vertical look, collision-aware movement and clear movement hints.
- **Orbit / inspection mode:** orbit around a selected building, room, employee or object; smooth zoom in/out, pan, rotate and reset-view controls. Preserve a sensible target and prevent the camera from clipping through geometry.
- **Cinematic / overview mode:** a deliberate high-level view of the campus/company layout with smooth transitions to selected destinations. This is for orientation, not a substitute for free navigation.
- Make camera mode switching explicit and reversible. Preserve or sensibly restore the user's previous view when changing modes.
- Support mouse and keyboard controls; where practical, support touch input without breaking desktop behaviour.
- Add clear on-screen controls/help, a reset camera action, and sensible defaults. Avoid hidden gestures as the only way to navigate.
- Clamp vertical pitch only enough to prevent disorientation; horizontal rotation must complete a full 360° continuously.
- Handle window resize, focus loss, pointer-lock exit, repeated mounting/unmounting and route transitions without stuck input or leaked listeners.

### Acceptance criteria
- In walk mode, the user can look completely around, look up/down comfortably and move through the intended navigable space.
- In orbit mode, the user can rotate around, pan and zoom a selected target smoothly and reset to a useful view.
- Camera transitions do not jump, invert controls, lose the target or trap the user.
- Camera controls work after repeated entry/exit and viewport resize.
- A non-3D route or equivalent accessible UI exposes the same essential company/employee information and actions.

## 4. A genuinely explorable campus and distinct department interiors
- Evolve the current workforce hall into a coherent campus with a clear spatial layout and understandable destinations.
- Provide distinct, recognisable interiors for the departments that actually exist in the active company. Each interior should have a reason to exist and relevant interactions—not merely a recoloured copy of the same room.
- The campus overview/map must show the user's position, available destinations, selected department and clear navigation affordances.
- Allow navigation from the overview into a department, between departments, back to the campus and to the company hub.
- Department interiors should reflect real department data and available actions. Do not fabricate operational activity to make rooms look busy.
- Keep transitions smooth and provide loading/fallback states if a room or its assets are unavailable.
- Use shared reusable scene primitives and data-driven layouts where appropriate, but maintain distinct visual identity and functional purpose per department.
- Keep the environment performant on the project's ordinary supported hardware. Avoid adding high-poly assets, oversized textures, heavy post-processing or unnecessary animation without measurement.

### Acceptance criteria
- Every configured department has a reachable destination or an explicit, understandable unavailable state.
- Users can navigate campus → department → campus and switch companies without losing their place or ending in the wrong world.
- Department labels, navigation and employee information remain readable and usable.
- Repeated navigation does not create duplicate canvases, listeners, animation loops or retained GPU resources.

## 5. Interactive objects must perform real actions
- Make interactive objects discoverable through clear affordances, hover/focus feedback and contextual labels.
- Each object must map to a real, documented action or a useful information view—for example opening a department, viewing an employee, inspecting a project, or opening a relevant operational screen.
- Route actions through the existing application state and backend contracts. Respect company scope and permission checks.
- Show pending, success and error states honestly. Never display a success animation if the underlying operation failed.
- Provide equivalent accessible controls outside the 3D canvas for important actions. Do not make tiny hit targets the only entry point.

## 6. Operational company overview
- Provide a useful company-level overview grounded in persisted data: departments, employees, projects, tasks and genuinely available execution/activity indicators.
- Every metric must have a defined source, scope and calculation. If data is absent, show an honest empty or not-yet-configured state.
- Allow navigation from an overview item into the corresponding department, employee, project or task.
- Do not build a decorative dashboard full of invented numbers.

## 7. Architecture, performance and quality constraints
- Inspect and extend existing architecture before adding abstractions. Reuse the existing world registry, IPC patterns, database migrations and React Three Fiber/Three.js stack.
- Define one explicit active-company context and ensure it is the source of truth across routes and the 3D scene.
- Avoid duplicating company state in unrelated components. Handle stale asynchronous responses when the user switches companies mid-request.
- Scope database queries and mutations by company/world ID. Add migration and regression tests only where needed.
- Keep 3D scenes lazy-loaded and split by route/room where that materially reduces initial load. Measure before/after bundle sizes and runtime performance.
- Clean up Three.js resources, event listeners, subscriptions, controls and animation loops on unmount.
- Keep 3D optional: users must still be able to use the company product if WebGL is unavailable or disabled.
- Do not regress account connectivity, employee access/memory, execution lifecycle/history, or existing company workflows.

## 8. Required implementation order
Work in vertical slices and keep the application usable after each slice:
1. Inspect current company registry, world context, routes, database schema, IPC contracts and existing 3D navigation. Record what already works; do not duplicate it.
2. Complete persistent active-company context and global company switching.
3. Prove company data isolation with backend and frontend regression tests.
4. Complete guided company creation and first-run experience.
5. Implement and test the distinct camera modes and robust camera lifecycle.
6. Build campus navigation and data-driven department interiors incrementally.
7. Connect interactive objects and company overview to real persisted operations.
8. Profile performance, fix regressions, and run integrated verification.

If dependencies or current architecture require a different order, explain the reason in the Handoff Log and preserve the isolation/switching work as a prerequisite for company-specific 3D behaviour.

## 9. Evidence and completion reporting
For every slice, record:
- Requirement IDs: use prefix `WORLD-` and unique sequential IDs.
- Status: Not started / In progress / Implemented / Verified / Blocked.
- Exact files and database/IPC contracts changed.
- Tests added and exact commands/results.
- Manual acceptance steps actually performed.
- Performance measurements before and after when relevant.
- Known limitations and the next task.

Never mark a requirement Verified solely because TypeScript compiles or the app builds. Do not claim a real 360° camera, company isolation, or explorable department interiors without exercising the behaviour.

## 10. Initial requirement register
| ID | Requirement | Priority | Status |
|---|---|---|---|
| WORLD-001 | Persistent global company switcher accessible inside the application and 3D world | P1 | Verified in desktop shell and expanded campus toolbar with WebGL disabled |
| WORLD-002 | One authoritative active-company context across routes, IPC and 3D | P1 | Verified for registry selection, company remount and sampled routes |
| WORLD-003 | Company-scoped data isolation for employees, departments, projects, tasks, memory and execution data | P0 | Implemented. Tested projects, departments, roster, execution history and existing scoped backend guards. Full matrix remains open. |
| WORLD-004 | Active company persistence and archived-company fallback | P1 | Verified restart persistence, archive fallback and restore |
| WORLD-005 | Guided company creation, editable presets and first-run flow | P2 | Verified Product Studio and Business Operations creation, preset preview and first-run guidance. Empty preset remains available. |
| WORLD-006 | First-person 360° walk camera with robust movement and pitch | P1 | Partial. The 19:57 Edge check exercised full yaw and pitch. Pointer-lock recovery and touch remain open. |
| WORLD-007 | Orbit camera with rotate, pan, zoom and reset | P1 | Inspect mode exists. The 19:57 check verified orbit, walk pose restoration and reset. Recheck pan and zoom independently. |
| WORLD-008 | Cinematic campus overview and smooth destination transitions | P2 | Overview mode and routed travel exist. See the 19:57 overview capture and lakeside test. Cross-floor transitions need separate evidence. |
| WORLD-009 | Campus map/navigation with position and department destinations | P1 | Live position and heading verified at 23:19. Dense maps and floor changes require separate checks. |
| WORLD-010 | Distinct, data-driven department interiors | P1 | Partial. OfficeRoom already renders role-specific equipment and real assignments. Distinct interior layouts remain open. |
| WORLD-011 | Interactive 3D objects connected to real operations and permissions | P1 | Desktop selected a physical employee station and work board. Further object and permission coverage remains open. |
| WORLD-012 | Company overview grounded in persisted data | P2 | Partial. Campus shows scoped department, employee and assignment counts. Company overview remains open. |
| WORLD-013 | WebGL fallback, accessible non-3D alternatives and resource cleanup | P1 | Desktop verified the keyboard fallback hierarchy with WebGL disabled. Long-run resource checks remain open. |
| WORLD-014 | 3D bundle/runtime performance budget and measured improvements | P1 | Partial. CampusSurface-DWex1t7H.js 991.63 kB minified / 268.71 kB gzip still warns. Sky at arrival used 359 calls and 135,410 triangles. Frame callback spacing is not a GPU budget. |

## 11. Next action
The next agent must inspect the current implementation against WORLD-001 through WORLD-014, update statuses based on source and runtime evidence, then start with the highest-priority incomplete vertical slice. Do not stop after producing a gap report. Implement, test, update this file, and leave the next exact task ready for the following agent.

- 2026-12-12 19:13 IST | Functional implementation | WORLD-001/002/004, first isolation checks for WORLD-003 | src/components/Palace.tsx, src/components/CompanySwitcher.tsx, src/components/WorkforceHall.tsx (expanded toolbar only), affected desktop acceptance scripts | Main contains existing tracked and untracked changes. Reusing palace_worlds and keying all company views by the selected registry ID. | In progress | Camera controls and scene rendering outside this slice.

- 2026-12-12 19:20 IST | Functional implementation | WORLD-005 company creation | src/components/Palace.tsx, src-tauri/src/main.rs, e2e/connectivity-directory.mjs | Adding selectable starting departments, creation preview and first-run guidance through the existing atomic registry operation. | In progress | Existing callers retain Product Studio as the default.

- 2026-12-12 19:22 IST | Functional implementation | WORLD-003 project ownership | src-tauri/src/db.rs, src-tauri/src/company_project_scope.sql, src-tauri/src/palace.rs, schema version assertions in src-tauri/src/connectivity.rs, e2e/connectivity-directory.mjs | Existing project associations were exclusive while attached but unassigning a project made it discoverable in other companies. Implementing durable ownership so the originating company can reassign it safely. | In progress | Legacy projects without attributable ownership remain stored.

- 2026-12-12 19:27 IST | Functional implementation | WORLD-001–005 | src/components/Palace.tsx, CompanySwitcher.tsx, WorkforceHall.tsx, src-tauri/src/main.rs, db.rs, palace.rs, company_project_scope.sql, connectivity.rs, e2e/connectivity-directory.mjs, standalone.mjs, campus-visual.mjs | Active company is derived from the existing registry by ID and remembered in the WebView profile. Missing and archived remembered IDs fall back to the directory. Company creation supports Product Studio, Business Operations and Empty Company. SQLite v7 preserves project ownership after unassignment and recovers attributable legacy ownership. Ambiguous legacy projects remain stored and outside company pickers. | npm.cmd test 14 passed. npm.cmd run build passed. cargo test --offline --manifest-path src-tauri/Cargo.toml 33 passed. Both desktop suites passed. The expanded switcher ran with WebGL disabled. The standalone suite exercised live WebGL movement, travel and employee selection. Root executable updated and hash matched against the tested build. Previous executable backed up as AI Company.before-world-switcher-20261212-192624.exe. | Next exact task: take coordinated ownership of OfficeWalk and WorkforceHall camera handling for WORLD-006 through WORLD-008. Introduce explicit walk, orbit and overview modes and verify 360° rotation, vertical look, zoom, pan, reset, focus loss and repeated route entry. No camera-mode changes were made in this slice.
- 2026-12-12 19:34 IST | 3D implementation | WORLD-006/008/010/014 realism and traversal | tools/build_campus.py, public/palace/campus-kit.glb, CampusLandscape, CampusGardens, CampusSurface, CampusAssets, OfficeWalk, WorkforceHall and focused scene tests | Replacing prominent low-poly skyline and landscaping with Blender-authored terrain and props. Existing operational routes and world IDs remain authoritative. | In progress | Reviewing real WebGL captures.

- 2026-12-12 19:57 IST | 3D implementation | WORLD-006 to WORLD-008, WORLD-010 and WORLD-014 | tools/build_campus.py, public/palace/campus-kit.glb, CampusAssets.tsx, CampusLandscape.tsx, CampusGardens.tsx, CampusSurface.tsx, OfficeWalk.tsx, OfficeRoom.tsx, WorkforceHall.tsx, officeLayout.ts and tests, e2e/campus-visual.mjs, e2e/standalone.mjs | Added original Blender terrain, alder and pine models, benches and bollards. Improved lake outline and reflection, foliage, glass fronts, shadows and timber bridge rendering. Walk, inspect and overview controls are functional. Updated the normal launcher and retained AI Company.before-realism-20261212-195554.exe. | Blender 5.3 game QA passed for all five assets. The terrain extends below grade intentionally. Tree roots extend less than 4 mm below their origins. GLB is 1,263,212 bytes. Production build and 15 frontend tests passed. Headless Edge WebGL verified full horizontal rotation, pitch, orbit, restored walk pose, camera reset and lakeside travel. The sampled walk frame reported 105,601 triangles and 342 draw calls. WorkforceHall changed from 968.26 kB minified / 263.36 kB gzip to 1,045.18 kB / 285.39 kB. Both desktop suites passed with the final build, including the embedded kit and WebGL fallback. Final captures are docs/campus/realism-walk.png, realism-overview.png, and realism-lakeside.png. | Physical-GPU frame timing, pointer-lock recovery and touch navigation are unverified. Art remains game-styled, especially characters and distant foliage.
- 2026-12-12 23:19 IST | 3D implementation | WORLD-009 | CampusMap.tsx, OfficeWalk.tsx, WorkforceHall.tsx, Workforce.css, officeLayout.ts and test, e2e/campus-visual.mjs | Live walking position and heading marker, map destinations projected from scene coordinates, keyboard dismissal and focus return. | npm.cmd test passed 16 tests. Production build, live WebGL walkthrough and embedded desktop build passed. Launcher updated and verified by hash. Backup: AI Company.before-live-map-20261212-231934.exe. | Dense multi-department map layouts remain unverified.


# NEXT BIG MISSION — BUILD THE COMPLETE COMPANY WORLD
Updated: 2026-12-12 23:30 IST
Priority: P0 product-defining experience
Mission type: Major 3D product transformation. This is the next primary engineering mission after the recent campus/camera work.

## The product requirement in one sentence
Replace the current "3D campus with a workforce hall" experience with a persistent, explorable, realistic company world in which the user can see the company as a complete place, enter its building, explore its floors and departments, enter a department, see its actual employees working there, select an employee, and inspect that employee's real role, work, projects, status and activity.

This is not a request to add more trees, props, or visual polish to the existing hall. It is a request to build a coherent spatial representation of the organisation, from company-level geography down to individual employees and their work.

## 0. Mandatory start instruction
When the user says "check handoff for the next instruction", read this entire handoff and continue this mission from its latest recorded checkpoint. Do not ask the user to repeat the vision. Do not respond with a plan alone. Inspect the actual implementation, identify the next incomplete vertical slice, implement it, test it, update this handoff and continue.

Before editing:
1. Read the whole handoff and the relevant 3D/company docs.
2. Inspect git status and preserve every existing user/agent change.
3. Inspect the latest real scene, not just source code: launch the current app or its supported WebGL test harness and inspect screenshots/camera paths.
4. Map current scene components, world/company data, department/employee records, scene coordinates and navigation contracts.
5. Record ownership and files in the Handoff Log. Coordinate before touching files another active agent owns.
6. Do not stage, commit, reset or clean the working tree.

## 1. Experience architecture — a navigable hierarchy, not one room
Build the world as a clear hierarchy of spatial levels. Every level must have a meaningful visual identity, useful information, navigation and a direct connection to real persisted data.

| Level | What the user sees | What entering it reveals |
|---|---|---|
| L0 — Company world / world directory | All available companies as distinct, recognisable places in a world overview | Select a company, inspect its identity and enter its property |
| L1 — Company property / campus | The selected company's full property: headquarters, buildings, grounds, entrances and shared facilities | Enter the headquarters or another real company building |
| L2 — Company building | A navigable building with a recognisable entrance, lobby, floors, lifts/stairs and directory | Choose a floor or department |
| L3 — Floor / department zone | A spatial floor plan with distinct department zones, signage and real team counts | Enter a department workspace |
| L4 — Department interior | A recognisable working space with its actual team, manager/lead if assigned, work areas and real projects | Select an employee, project, task or team operation |
| L5 — Employee / work object | A clear employee identity and contextual detail view; relevant desk/workstation or work object | Inspect the employee's real profile, permissions, assignments, memory and activity, or open the corresponding operational screen |

Do not create six disconnected scenes that merely look like separate pages. The user must understand where they are, how the current location belongs to the company, and how to move up/down the hierarchy.

The hierarchy must be data-driven. A company with one department and two employees should render a sensible small organisation. A company with many departments, multiple buildings or no employees must also render correctly. Never hardcode one demo company's layout as the only possible company.

## 2. L0 — World directory: see all companies as places
Transform the company/world selection experience into a visual world directory:
- Present every active company as a distinct building, campus, property or clearly differentiated world location in a shared overview.
- Each company location must be labelled with its real company name and a short, grounded description.
- Provide useful visual differentiation based on the company's profile/type and optional brand/accent settings. Do not use arbitrary random colours or randomly generated building styles on every launch.
- Company locations must be selectable with both direct 3D interaction and an accessible list/switcher.
- Hover/focus/selection must communicate which company is targeted. A company inspection panel should show only real company information and real aggregate counts.
- Selecting a company should transition into that company's property/campus. Provide an obvious return-to-world action.
- Keep archived companies out of the active world by default, but provide a deliberate archived-company route through the directory/switcher.
- Persist a stable spatial identity/layout for each company. The same company must not randomly move or change building every time the app starts.
- The world overview must remain useful when there is one company, many companies, or no companies.

Acceptance:
- Create two or more companies and see each represented separately.
- Select each company from the 3D world and from the accessible list; verify the selected company context and its data are correct.
- Restart the app and verify company placement/identity is stable.
- Empty and archived states are understandable.

## 3. L1 — Company property: the company must feel like a real place
Each company should own a coherent property/campus:
- A recognisable main headquarters building with an identifiable entrance and exterior identity.
- A navigable property boundary and sensible circulation: entrance, pedestrian paths, landscaping, parking/service access where appropriate, and shared outdoor areas.
- Company signage should use the actual company name and optional logo/accent if available.
- The exterior should communicate scale and function without becoming a decorative model disconnected from the app.
- Provide a clear front entrance and a visible route into the building.
- If the company has multiple real buildings or facilities in its data model, represent them as separate buildings. If not, do not invent a multi-building organisation; provide a coherent headquarters with configurable future expansion.
- Company profile settings should control appropriate visual properties (name, identity, type/preset) in a deterministic way.
- Show useful real company summary information at the entrance or property overview: departments, employees, projects and active work counts, each with a clear source and empty state.
- Keep the current landscape kit and existing improvements where useful; improve or replace pieces based on scene quality, not for novelty.

Acceptance:
- From the company world, the user can enter the selected company's property and identify its headquarters.
- The company name and identity are visible in-world and match the selected registry record.
- The exterior and entrance remain navigable, readable and performant.

## 4. L2 — Building architecture and navigation
The headquarters must be a building the user can enter and navigate, not a shell with a teleport button:
- Design a coherent building layout with exterior, entrance, lobby/reception, visible circulation and floor destinations.
- Provide multiple floors when appropriate. The building architecture should support floor expansion without rewriting the scene.
- Include stairs/elevator as understandable navigation elements. The user can walk between floors or use a clear accessible floor selector.
- Use a building directory in the lobby that lists actual configured departments and their floor/location.
- Each department destination should be physically understandable: signage, doors/thresholds, floor position and route.
- Ensure walls, doors, stairs, lifts, floor slabs and room connections are spatially consistent. Avoid impossible corridors, blocked doors, floating furniture or teleporting through walls.
- Implement collision/occlusion boundaries and sensible walkable surfaces. Prevent users from clipping through the building or becoming trapped.
- Add a map/minimap/floor plan appropriate to the current building level. Clearly mark the user's position, destination and floor.
- Use seamless or short, intentional transitions where loading a different floor/scene is necessary. Never hide a broken spatial connection behind a teleport that appears to be walking.

Acceptance:
- User can enter from outside, reach the lobby, choose a floor and arrive at the correct department zone.
- The directory matches the active company's actual departments.
- Repeated floor changes and route entry/exit do not leak scene resources or lose company context.

## 5. L3 — Departments as real spaces within the building
Every configured department must have its own location and recognisable workspace:
- Department spaces must be distinct through layout, function, equipment, signage and work zones—not simply identical rooms with different wall colours.
- Department type can inform a default layout, but actual department name, description, members and assignments must come from the selected company's data.
- Support custom department names and types. Unknown/custom types should use a clean, neutral adaptable layout rather than failing or being mislabeled.
- Show the real department name at the entrance and within the space.
- Show the actual number of assigned employees and projects/tasks using the current scoped records.
- Where a manager/lead is explicitly assigned, show that person as the lead. Never infer leadership from a person's name or position in an array.
- Department navigation must work from the lobby directory, campus map, floor map and adjacent department route.
- Each department should contain functional interaction points appropriate to its data: team directory, project board, task board, meeting area, equipment or relevant operational panels.
- Do not add all of these as decorative props. Each visible interactive point must open a real action or data view.
- A department with no employees or projects should show a deliberate empty state and a useful next action.
- A department with a large team should use sensible spatial grouping, seating/work zones and a searchable roster rather than placing every avatar in one unreadable cluster.

Suggested default spatial language (adapt to actual department type):
| Department type | Visual/workspace cues | Useful real interactions |
|---|---|---|
| Engineering / Development | Engineering floor, collaboration tables, focused workstations, technical display surfaces | Employee profiles, projects, assigned tasks, execution workspace |
| Design / Creative | Studio tables, review wall, visual presentation area | Team roster, design projects, review items |
| Operations | Operations work area, planning board, shared coordination zone | Operational tasks, project status, team overview |
| Marketing / Sales | Campaign/revenue planning area, presentation and collaboration zone | Campaign/project records, assignments, employee profiles |
| Finance / Administration | Quiet workstations, records/approval area | Relevant tasks, approvals or finance records only if implemented |
| HR / People | People/team workspace, meeting space | Employee directory, access and people workflows |
| Custom / unknown | Flexible neutral office layout | Real department directory and supported data only |

These are layout suggestions, not permission to invent department features or data.

Acceptance:
- Every configured department is reachable and visually distinguishable.
- The department name, member count, roster and assignments are correct for the active company.
- Department selection and employee selection work with mouse/keyboard and have accessible alternatives.
- Empty, small and large departments all have usable layouts.

## 6. L4 — Employees must exist inside the organisation
Employees must be represented as people belonging to real departments, not a list floating over a generic hall:
- Render employee avatars/characters or clear person representations inside their assigned department workspace.
- Use consistent visual identity for each employee across department views, employee profile views and company navigation. Do not randomly regenerate an employee's appearance every render or restart.
- Use an employee's persisted display name, role/title, department assignment and avatar/photo where supplied.
- If no photo/avatar is supplied, use a tasteful, consistent generated visual identity based on a stable employee identifier. Avoid stereotypes or sensitive-trait inference. The fallback identity must be stable.
- Place employees in meaningful work zones/workstations. Seating/standing placement must be deterministic and avoid overlap, blocked paths and inaccessible controls.
- Show readable name labels on selection/nearby focus, not a wall of permanently overlapping labels.
- Use a clear selection outline/indicator and an employee information panel. Selection must not require a tiny hit target.
- Show manager/lead status only when supported by explicit persisted fields.
- Distinguish active, idle, unavailable or working states only when those states exist in the actual data model. Do not simulate fake activity or imply an employee is working because an animation is playing.
- Animation should be subtle and non-deceptive. Idle animation is visual ambience, not proof of real-time activity.
- For large teams, support pagination, search, filters and a roster panel with camera focus on the selected person.
- When an employee is selected, offer useful actions that actually exist: open profile, view assigned work, open permissions/access, inspect memory (respect permissions), or navigate to relevant operational pages.
- Employees with no department assignment must appear in a clearly separate unassigned roster/workspace area, not be silently assigned to a random department.
- If an employee is deleted/archived or reassigned while the scene is open, refresh or safely invalidate the representation.

Acceptance:
- Department avatar count and roster exactly match the scoped persisted employee membership.
- Selecting any employee opens the correct person's real profile and work context.
- Reassigning an employee moves the representation to the correct department after refresh; no duplicate or stale avatar remains.
- Missing avatar/photo never breaks the scene.
- Employee details remain accessible without relying on 3D selection.

## 7. L5 — Employee desks, projects and work objects
Make the lowest level of the world useful:
- Each employee/workstation may expose assigned projects/tasks only when backed by real assignments.
- A desk/workstation selection must identify its owner if one is assigned; unassigned/shared desks must be labelled accurately.
- A project board must show real project names, progress/status only when available, and navigation to the actual project record.
- A task board must show actual assigned/open tasks and their true status.
- A meeting room or shared area may expose a team view or relevant workflow, but must not pretend a meeting is happening unless the system has a real meeting/activity record.
- Do not put fake documents, fabricated metrics, invented charts or fake notifications on screens.
- Context panels should be concise and readable. Deep details should open existing application screens rather than cramming a full application UI into a 3D object.
- Every action must pass through existing frontend state, IPC and backend permission/scope checks.

Acceptance:
- Clicking a desk, employee or work board opens the correct persisted entity.
- All displayed work belongs to the active company and correct employee/department.
- A missing or deleted record produces a graceful fallback, not a broken 3D scene.

## 8. Spatial data model and persistence
Do not hardcode the whole world in JSX or tie department coordinates to array order.
- Define a typed spatial layout model that maps company → property/buildings → floors → department zones → work areas/workstations → employee placements.
- Use stable entity IDs as keys and links to existing company, department, employee, project and task IDs.
- Keep spatial metadata separate from core business records where appropriate. A layout configuration should not become a duplicate source of truth for employee or department data.
- Persist stable building/floor/department layout choices where user customisation is supported. If no customisation exists yet, deterministic generated placement from stable IDs is acceptable for the first version.
- Define versioned layout data with validation and sensible defaults. Invalid/missing layout data must fall back to a safe default layout.
- Ensure schema and IPC changes are backwards compatible or migrated safely.
- Handle live data changes and stale asynchronous responses. If the active company changes while a request is in flight, never paint the old company's data into the new company's scene.
- Ensure all scene queries are company-scoped and permission-aware.
- Keep one authoritative mapping from business entity ID to scene object; avoid maintaining separate inconsistent employee/department registries in the renderer.

Acceptance:
- Layout remains stable across restart.
- Adding a department/employee creates a valid place/representation without hardcoded per-record JSX.
- Reassigning or removing entities updates the scene correctly.
- Invalid/missing layout metadata does not prevent entering a company.

## 9. Visual direction — realistic, coherent, premium
Target a believable architectural world, not a toy diorama and not an over-stylised sci-fi game:
- Build a coherent architectural language: realistic scale, believable proportions, physically plausible materials, sensible lighting, shadows and reflections.
- Company exterior, lobby, corridors, floor plates and offices must feel like parts of the same building.
- Use high-quality but restrained materials: concrete, glass, timber, metal, fabric, flooring, painted surfaces and greenery where appropriate.
- Use natural daylight and a consistent interior lighting system. Avoid overblown bloom, neon outlines everywhere, excessive saturation, random gradients and shiny plastic materials.
- Make the building legible at a distance and detailed at close range. Use level-of-detail and sensible draw-distance strategies.
- Provide depth and visual landmarks so the user understands location and orientation.
- Avoid repetitive cloned rooms, obvious repeated props, floating objects, intersecting geometry, broken UVs, texture stretching, impossible stairs and doors, z-fighting and abrupt scene transitions.
- Use original Blender-authored assets or appropriately licensed assets. Do not download or embed assets without checking licensing and size.
- Prefer reusable modular architecture pieces, but vary layout and composition so the world does not look procedurally stamped.
- Characters should be proportionate and visually consistent with the environment. Avoid mixing photoreal architecture with crude low-poly people.
- Keep labels and UI overlays visually integrated but highly readable. Never sacrifice readability to visual realism.
- Do not chase photorealism at the expense of load time, frame rate, navigation or actual functionality.

## 10. Navigation and interaction contract
At every level, the user must always know:
- Which company they are in.
- Which building/floor/department they are in.
- How to go one level deeper.
- How to go one level up.
- How to switch to another company.
- How to open the equivalent non-3D data view.

Required controls:
- Persistent breadcrumb: World → Company → Building → Floor → Department → Employee (only show levels that apply).
- Context-aware back/up action.
- Searchable company/department/employee directory.
- Destination/floor map with current position and selected destination.
- Clear hover, focus, selected and disabled states.
- Walk/orbit/overview camera modes remain available where useful; preserve the work already completed for WORLD-006 to WORLD-009.
- A "focus selected" action to frame a company/building/department/employee.
- Reset camera and return-to-company/world actions.
- Keyboard-operable equivalents for all essential interactions.
- WebGL fallback that exposes the same company hierarchy as conventional accessible UI.

Avoid overloading the screen with permanent panels. Use contextual information panels that can collapse, and preserve a clean unobstructed view of the world.

## 11. Realism and data integrity — non-negotiable rules
- The scene is a visual representation of the actual product database, not an imaginary company simulation.
- Never fabricate employee names, departments, projects, tasks, status counts, company metrics, conversations or activity.
- Never use hardcoded demo employees as fallback in a real company.
- Never infer role, seniority, gender, personality, activity or reporting structure from a name or avatar.
- Never imply live presence or active work from decorative character animation.
- Empty company, empty department and unassigned employee cases must be first-class supported states.
- Every displayed number must have a clear source and calculation.
- Company isolation and existing permission rules apply at every spatial level and every interaction.
- 3D must be optional. The same data and actions remain available if WebGL is unavailable.

## 12. Performance and technical constraints
- Keep the existing React + TypeScript + Vite + Tauri + React Three Fiber/Three.js architecture unless a measured technical reason proves a targeted change is necessary.
- Keep 3D entry lazy-loaded. Split world directory, campus, building/floor and heavy assets where useful; avoid creating a huge initial app bundle.
- Use instancing or shared geometry/materials for repeated architectural props and employee representations where appropriate.
- Use texture atlases/compressed textures and sensible texture dimensions. Avoid large uncompressed image payloads.
- Use frustum culling, LOD and visibility management for large buildings/teams.
- Avoid unnecessary React state updates for per-frame camera/animation values; use refs and the existing frame loop appropriately.
- Clean up geometries, materials, textures, render targets, controls, listeners and subscriptions.
- Test repeated enter/exit, company switching, floor switching, department switching, resize and WebGL context loss/recovery where supported.
- Measure current baseline and each major slice: bundle size, GLB/asset bytes, load time, draw calls/triangles where available, FPS/frame time on available hardware, and memory/resource behaviour.
- Set realistic performance budgets based on measured target hardware; do not invent benchmark results.
- If a detailed world cannot fit into one scene efficiently, use intentional level/zone streaming while preserving the illusion of one coherent place.

## 13. Required phased delivery — build a complete vertical slice, then expand
Do not attempt to model an entire city and every department at once. Deliver a polished, end-to-end representative path first, then generalise it.

### Phase 1 — World hierarchy and architecture foundation
- Inspect and document current scene graph and data contracts.
- Create the world hierarchy and breadcrumb/navigation state.
- Make company directory → company property → headquarters entrance a working path.
- Implement stable scene identity/layout from real company records.
- Add tests for company selection, context isolation and navigation state.

### Phase 2 — Enterable headquarters and floor navigation
- Build a believable headquarters exterior, entrance, lobby and floor directory.
- Implement walkable building geometry, doors, stairs/elevator or accessible floor selector.
- Make lobby → floor → department navigation real.
- Add collision, route and map updates.
- Test movement and camera transitions in the actual WebGL runtime.

### Phase 3 — One fully realised department
- Choose one existing department from actual test data; do not invent a department if none exists.
- Build a distinct, detailed workspace with real department name, roster, work areas and actual project/task links.
- Implement employee placement and stable avatars.
- Select an employee and open the real profile/details panel.
- Prove data correctness through a test with multiple employees and multiple departments.
- Treat this as the quality benchmark for future department templates.

### Phase 4 — Generalise all department types
- Build data-driven layouts for supported department categories.
- Support custom/unknown departments and empty/small/large team cases.
- Implement department directory, floor plan and search.
- Verify employee reassignment, department edits and company switching.

### Phase 5 — Employee workspaces and operational objects
- Connect desks, boards, meeting areas and other useful objects to real projects/tasks/employee operations.
- Ensure permissions and company scope are preserved.
- Add non-3D equivalents and regression tests.

### Phase 6 — Full visual and runtime quality
- Improve exterior/interior materials, lighting, character quality and scene composition.
- Add LOD/asset streaming/performance improvements based on profiling.
- Test the entire hierarchy from world to employee and back.
- Capture real screenshots/video evidence for every hierarchy level.
- Run full relevant frontend, Rust, E2E and desktop acceptance suites.

A phase may be split into smaller tasks, but do not mark it complete until its acceptance criteria are actually met.

## 14. Requirement register for this mission
Use unique IDs with prefix REALWORLD-. Keep status evidence-based.

| ID | Requirement | Priority | Evidence and outstanding work |
|---|---|---|---|
| REALWORLD-001 | Shared world directory representing all companies as stable, selectable places | P1 | Desktop verified two active properties, isolation and stable plot IDs across restart. |
| REALWORLD-002 | Company property/campus with identifiable headquarters and entrance | P1 | Verified HQ entrance and company identification on the isolated desktop route. See eng13-desktop-entrance.png. |
| REALWORLD-003 | Enterable headquarters with lobby and coherent building navigation | P0 | Verified bidirectional keyboard entry and exit, glass collision and lobby directory on desktop. See eng13-desktop-lobby.png. |
| REALWORLD-004 | Building floors, directory and accessible vertical navigation | P1 | Browser fixture repeated four gallery visits with the same geometry, texture and draw counts. Persisted desktop travel and keyboard-only testing remain separate. |
| REALWORLD-005 | Department zones spatially mapped to real departments | P0 | planHeadquarters maps real IDs to floors. CampusMap and OfficeWalk receive the current level. Recheck movement and collisions per level. |
| REALWORLD-006 | Distinct, data-driven department interiors | P0 | Chrome fixture verified two Backend Engineering stations and the scoped desk. Other department layouts and visual quality remain open. |
| REALWORLD-007 | Stable employee representations inside their actual department | P0 | OfficeRoom uses employeeLook(person.id) for appearance and filters the roster by department. Recheck reassignment and stability after restart. |
| REALWORLD-008 | Employee selection opens the correct persisted employee profile and work | P0 | Verified Mira via physical desktop workstation and profile. Browser checked scoped assignment and return. Reassignment testing remains open. |
| REALWORLD-009 | Workstations, project/task objects connected to real records | P1 | EngineeringBoard displays up to three real open assignments and links to the department desk. Individual project and task navigation needs verification. |
| REALWORLD-010 | Typed, stable, versioned spatial layout model | P1 | Property v1 maps companies by creation time and ID. HQ v2 assigns two departments on the ground floor and up to four per additional level. Test additions, removals and restarts. |
| REALWORLD-011 | Breadcrumb, directory, floor map and up/down navigation at every level | P1 | Chrome fixture returned from employee to department, lobby and World. Both active plot IDs reappeared. Recheck the map marker at each level. |
| REALWORLD-012 | Empty, unassigned, custom and large-company cases | P1 | Empty department and empty lobby states exist. Unassigned employees, custom department edits and scale need runtime checks. |
| REALWORLD-013 | Believable architectural realism and consistent character quality | P1 | Partial. Directional daylight and water improved. See eng13-sky-lake.png for unresolved polygon foliage and shoreline. Employee realism remains open. |
| REALWORLD-014 | Data integrity, company isolation and permissions at every spatial level | P0 | Two isolated desktop test companies, a scoped department desk, employee filtering and empty company passed. Full permission matrix remains open. |
| REALWORLD-015 | Accessible non-3D equivalent and WebGL fallback | P1 | Verified company to lobby to department to employee by keyboard with WebGL disabled. Full action parity remains open. |
| REALWORLD-016 | Measured performance, streaming/LOD and resource cleanup | P1 | Partial. Four gallery visits each showed 388 geometries, 18 textures, 110 calls, 86,028 triangles. See the December 13 landscape comparison below for camera-specific costs. Total GPU memory and prolonged use remain open. |

## 15. Definition of done — the full user journey
The mission is not complete until a tester can perform this journey from a clean app launch using real persisted records:

1. Open the world directory and see at least two different companies.
2. Select Company A and see its identifiable property/headquarters.
3. Walk through the actual entrance into the lobby.
4. Inspect the company directory and choose a real department.
5. Navigate to the correct floor/zone and enter that department's distinct workspace.
6. See the correct real employees represented in that department.
7. Select an employee and inspect the correct persisted identity, role, department and actual assigned work.
8. Open a project/task or employee operational view and return to the employee/department.
9. Navigate back to the lobby, exit to the company property and return to the world directory.
10. Enter Company B and prove that no Company A information or scene objects remain.
11. Restart the application and verify the active company and stable spatial identity persist.
12. Repeat the essential hierarchy through the non-3D fallback.

A screenshot of a pretty building is not completion. A static mock-up, disconnected scene, hardcoded demo data, teleport-only navigation or generic employee list is not completion.

## 16. Immediate next task for the agent
Start with a focused evidence-based inspection of the latest 23:19 campus-map checkpoint and current working tree. Then implement **Phase 1 and the beginning of Phase 2 as one working vertical slice: world directory → selected company property → walkable headquarters entrance → lobby directory**. Reuse the existing company registry and active-company context. Do not begin by modelling dozens of department rooms. Once the entrance/lobby path is working and tested, continue with floor navigation and one fully realised real department.

Before stopping, update the REALWORLD register, WORLD register where relevant, Handoff Log, test evidence, screenshots and exact next task. Continue autonomously; do not ask the user to restate this mission.


# VISUAL QUALITY OVERRIDE — OPTION A: PHOTOREALISTIC, BEST-IN-CLASS WORLD
Updated: 2026-12-12 23:35 IST
Priority: Applies to every REALWORLD phase and every future 3D implementation decision.
User's explicit visual direction: **A — Photorealistic.** This supersedes any softer "premium realistic" or "slightly stylised" visual direction elsewhere in this handoff.

## 1. Non-negotiable target
The target is a photorealistic, high-end architectural and workplace environment: the company world should look and feel like a real place captured by a high-quality real-time architectural visualisation or a premium modern game engine.

Do not default to low-poly, cartoon, toy-like, flat-shaded, visibly procedural, plastic-looking or deliberately simplified game art. Do not mix photorealistic architecture with crude low-poly people, furniture or vegetation. Do not claim the result is photorealistic merely because it has shadows, reflections or detailed textures.

The quality target applies consistently to:
- World/company overview and company properties.
- Headquarters exterior, building facade, entrance and surrounding grounds.
- Lobby, reception, corridors, stairs, lifts and floors.
- Department interiors, furniture, equipment and work zones.
- Employee characters, clothing, faces, proportions, hair and animation.
- Workstations, screens, desks, meeting spaces and contextual objects.
- Lighting, reflections, shadows, materials, environmental details and transitions.

## 2. Reference quality and art direction
Use the visual quality of premium real-time architectural visualisation and photorealistic interactive environments as the bar. Build a coherent contemporary architectural language with believable scale and physical construction.

### Exterior
- Physically plausible building massing, proportions, facade systems, glass thickness, mullions, frames, cladding, rooflines, entrances and structural supports.
- Realistic glazing with controlled reflections, interior visibility, appropriate roughness and believable transparency. Avoid mirror-like black glass everywhere.
- Believable ground contact, curbs, paving, drainage, steps, ramps, road surfaces, planting beds, landscape transitions and building foundations.
- High-quality landscape assets with varied scale and species, natural distribution and correct contact shadows. Avoid repeated identical trees, obvious copy-paste placement or floating vegetation.
- Company signage must use the actual persisted company identity and be correctly integrated into the architecture.

### Interior architecture
- Realistic room dimensions, ceiling heights, wall thickness, floor construction, door frames, handles, glazing, partitions, acoustic treatment and lighting fixtures.
- Believable furniture scale and arrangement: chairs must meet desks, monitors must sit on desks, doors must open into usable clearance, corridors must remain navigable.
- Realistic material response across timber, concrete, stone, metal, glass, painted drywall, fabric, carpet and flooring. Materials must have appropriate roughness, normal detail, texture scale and wear.
- Functional-looking lighting with plausible fixture placement and balanced indirect illumination. No uniform glowing surfaces pretending to be lighting.
- Avoid empty oversized rooms, repetitive prefab layouts, excessive decoration and prop clutter.

### People and characters
- Employee representations must be high-quality human characters with realistic body proportions, convincing clothing, natural posture and appropriate visual detail.
- Do not use primitive capsules, blocky low-poly figures, emoji, flat billboards or crude mannequins as the final employee representation.
- Character identity and appearance must remain stable for each employee across sessions and departments.
- Use realistic animation quality for idle, walking, sitting, standing, turning and interacting where those animations are implemented. Avoid exaggerated loops, robotic movement, foot sliding and characters moving through furniture.
- If full realistic human characters cannot be rendered efficiently on the target device, implement a carefully optimised character pipeline with LODs and controlled visible counts. Do not silently downgrade the visual target to cartoon characters.
- Never infer sensitive traits or personal appearance from employee names or other personal data. Use supplied approved avatar assets or neutral, user-configurable fictional representations when no image exists. Do not fabricate a real person's likeness.

## 3. Rendering, lighting and material quality
- Use a physically based rendering workflow with consistent colour management, physically plausible material values and high-quality environment lighting.
- Use high-quality shadowing, ambient occlusion, reflections and indirect lighting where supported. Select techniques based on measured performance and visual improvement, not effects count.
- Use realistic exposure and tone mapping. Avoid crushed blacks, blown-out windows, oversaturated greens, neon edge effects, excessive bloom and arbitrary cinematic filters.
- Reflections must match the environment and object materials. Avoid fake reflection planes that visibly break when the camera moves.
- Use normal/roughness/metalness maps appropriately. Ensure textures have correct physical scale and no visible stretching, tiling seams or inconsistent texel density.
- Use contact shadows and ground contact to prevent furniture, people and props from appearing to float.
- Use depth and atmospheric perspective where it improves the exterior view, without fogging the interior or hiding scene defects.
- All transitions between exterior, lobby, floors and department interiors must preserve lighting and material continuity.

## 4. Asset creation and quality pipeline
- Treat Blender as a first-class production tool for original architectural modules, furniture, props, environment assets and optimisation.
- Establish reusable, dimensionally consistent modular kits for building shells, facades, doors, windows, floors, stairs, ceilings, corridors, office partitions and furniture.
- Create a small number of excellent reusable assets before producing large quantities of mediocre assets.
- Use high-quality licensed assets only when licensing and redistribution rights are clear. Prefer original assets for core identity-defining elements.
- Export to runtime formats such as GLB/glTF with validated scale, transforms, normals, UVs, materials, texture references and collision meshes.
- Establish automated asset validation: file size, texture dimensions, missing materials, invalid geometry, bounds, scale, draw-call impact and duplicate assets.
- Use high-quality source assets and appropriate runtime LODs. Do not destroy close-up visual quality merely to reduce file size; use distance-based detail levels.
- Use texture atlases, mesh instancing, mesh compression, texture compression and shared materials where they preserve the visual target.
- Store asset provenance, source file, license (when applicable), dimensions, export settings and optimisation notes.
- Do not use random internet images as textures without checking rights and visual consistency.

## 5. Real-time performance without sacrificing the target
Photorealistic is the quality target; careless performance is not an acceptable trade-off. Engineer a scalable rendering pipeline rather than replacing realism with low-quality assets.

- Profile the actual supported Windows hardware and establish a measured baseline before choosing rendering techniques.
- Use LODs for buildings, furniture, vegetation and characters; high detail close to the camera, optimised representations at distance.
- Use occlusion/frustum culling, instancing, batching, compressed textures, asset streaming and zone-based loading.
- Load the world overview first; stream the selected company property, building floors and department interiors as the user approaches or enters them.
- Avoid loading all buildings, all employees and every interior at full detail simultaneously.
- Release unused scene resources when leaving a company/zone. Test repeated transitions for GPU and memory growth.
- Offer practical quality levels if required by device capability, but preserve the photorealistic art direction at every level. Lower settings should adjust resolution, shadow quality, LOD distances, reflections and visible density—not swap the world for cartoon assets.
- Make quality settings understandable and persistent. Choose a sensible automatic default based on measured capability, with user override.
- Set performance budgets from real profiling. Do not invent FPS, GPU or memory claims.
- If a specific photorealistic technique is unsupported or too expensive in the current Three.js/WebGL/Tauri stack, document the limitation, benchmark alternatives and implement the highest-quality feasible solution. Do not silently pretend the current renderer can match an offline path tracer or Unreal Engine feature set.

## 6. Visual acceptance gates
A scene cannot pass the photorealistic gate just because it loads or looks detailed in one screenshot.

For each major environment (company exterior, lobby, floor/corridor, department, employee close-up), inspect:
1. Wide establishing view.
2. Eye-level walk-through view.
3. Close-up material/prop view.
4. Daylight and interior lighting consistency.
5. Character scale and interaction quality.
6. Movement through doorways, corridors and around furniture.
7. Real-time performance during movement and camera rotation.
8. Company-specific signage and data labels.
9. Visual consistency between connected zones.
10. High/medium/low quality settings if those settings are provided.

Reject and fix:
- Low-poly or primitive final employee characters.
- Plastic-looking or flat materials.
- Repeated identical trees, furniture or office layouts that expose procedural cloning.
- Floating objects, intersecting geometry, broken UVs, incorrect scale or impossible architecture.
- Dark interiors with unreadable data panels or overbright windows.
- Fake reflections, visibly incorrect shadows or abrupt lighting changes.
- Unconvincing door, stair, lift, corridor and floor connections.
- A photorealistic exterior connected to a crude low-quality interior.
- A high-quality still screenshot with poor real-time movement, frame pacing or interaction.

Capture genuine runtime screenshots for all key levels and record the tested device, rendering settings and measured performance. Keep visual evidence in the repository's documented evidence location.

## 7. Technology decision rule
Do not change the rendering engine merely because another engine can produce better screenshots. First assess the current React Three Fiber/Three.js/Tauri implementation and measure the gap.

If the current stack cannot meet the visual and performance requirements, the agent must present a short evidence-based technical decision record comparing viable options (including the cost of migration, integration with React/Tauri/business data, packaging, asset pipeline, hardware requirements and maintenance). Continue with the best achievable implementation in the current stack while the decision is evaluated. Do not perform a wholesale engine migration without explicit user approval.

## 8. Required additions to the REALWORLD acceptance criteria
Treat these as mandatory cross-cutting requirements:
- REALWORLD-VIS-001: Photorealistic, coherent architectural quality across exterior and interior.
- REALWORLD-VIS-002: High-quality, proportionate and visually consistent human character pipeline.
- REALWORLD-VIS-003: Physically based materials, realistic lighting, shadows and reflections.
- REALWORLD-VIS-004: Blender/source-asset pipeline with validated exports and provenance.
- REALWORLD-VIS-005: LOD, culling, instancing, streaming and resource lifecycle preserve real-time performance.
- REALWORLD-VIS-006: Runtime visual acceptance evidence for every hierarchy level and camera mode.
- REALWORLD-VIS-007: Quality settings scale rendering cost without changing the art direction to cartoon/low-poly.
- REALWORLD-VIS-008: Current engine capability gap is measured; any engine migration requires an evidence-based decision and explicit approval.

All eight begin as **Not started / Unverified** until the agent inspects the current implementation. Do not claim existing campus assets satisfy the new photorealistic target without visual review.

## 9. Immediate direction
The next agent must retain the previously defined REALWORLD implementation order, but every new asset and environment must now follow this photorealistic target from the beginning. Do not build a low-poly placeholder world with a promise to replace it later. Build one complete representative path to the highest feasible quality, validate it in the running application, then generalise the production pipeline to the remaining buildings, departments and employees.

User explicitly chose Option A — photorealistic — and wants the best visual quality. This is a confirmed product decision, not an open question.

- 2026-12-12 23:33 IST | REALWORLD-001/002/003/005/010/011/014/015 | Coordinated claim after inspecting main (pre-existing tracked and untracked changes), handoff, docs and live baseline. District owns Palace.tsx, new world directory components, styles and layout/tests. Headquarters owns WorkforceHall, OfficeWalk, officeLayout, CampusMap, HQ modules, assets, tools and associated scene components, styles and tests. Verification owns AGENTS_HANDOFF.md, e2e scripts, docs/campus evidence, builds and launcher. | Existing headless Edge arrival shows an open walkway between pavilions without an HQ entrance. | In progress.
- REALWORLD scope clarification | District also owns CompanySwitcher.tsx and reserves OfficeRoom.tsx after directory acceptance. Headquarters coordinates any OfficeRoom needs with District.
- REALWORLD scope clarification | Headquarters also owns passing scoped project counts through Workforce.tsx and WorldDetails.tsx, CampusAssets/Gardens/Landscape integration and Headquarters.css.
- REALWORLD-006/009 | District expands into OfficeRoom.tsx with EngineeringBoard and departmentWork.ts plus unit tests for the scoped engineering work board after initial acceptance.

- 2026-12-13 00:35 IST | Continuation ownership on main | Existing tracked and untracked changes preserved. Audit owns AGENTS_HANDOFF.md and its WORLD/REALWORLD registers. Runtime verification owns WebGL baseline, builds, desktop acceptance and docs/campus evidence. Floor navigation owns src/scene layout and tests, WorkforceHall, OfficeWalk, CampusMap, LobbyDirectory and related HQ styling. Engineering journey owns OfficeRoom, EngineeringBoard, departmentWork and associated tests. Verification owns e2e/world-journey.mjs and e2e/standalone.mjs. Coordinate any cross-file work with the lead. | Ground floor labels are fixed in LobbyDirectory and WorkforceHall. Prior directory and HQ changes exist in source, with verification pending. | Recheck the entrance, floor and employee paths against live records.
- Verification scope | The Engineering journey test agent owns e2e/world-journey.mjs and e2e/campus-visual.mjs for the scoped WebGL walkthrough. Desktop verification retains e2e/standalone.mjs.
- Desktop verification scope | Handoff agent owns e2e/standalone.mjs startup safety guards and the isolated debug build and run.
- REALWORLD-008/012/015 | Engineering owns non-3D roster search, pagination and profile return in Workforce.tsx, StationRoster.tsx, stationPage.ts and stationPage.test.ts. Device owns WorkforceHall integration. No duplicate scene edits.
- 2026-12-13 00:39 IST | Baseline verification | npm.cmd test passed 24/24 in 8 files. node node_modules/typescript/bin/tsc --noEmit passed. node e2e/campus-visual.mjs stopped at Edge startup (Crashpad named pipe). Chrome loaded the existing dist bundle using the campus-visual fixture and reported 135,932 triangles and 560 draw calls at arrival. This is a browser fixture measurement before the floor changes, not a desktop persistence test or frame-rate result. The device event ledger was outside the writable workspace. Progress is recorded here.

- 2026-12-13 10:30 IST | Resumed after device disconnect | Same ownership as above. Main has existing tracked and untracked changes. Rechecked HQ layout, lift, lobby, department work counts, station roster, profile return and the opt-in --engineering walkthrough in source. No new captures appeared in docs/campus during the disconnect. | Pending integrated verification. The 00:39 results apply only to the baseline.
- 2026-12-13 | Floor checks | src/scene/officeLayout.ts, src/scene/headquarters.test.ts, UpperGallery.tsx, WorkforceHall.tsx, LobbyDirectory.tsx, CampusMap.tsx, OfficeWalk.tsx, ReviewWalk.tsx and HQ styling | Added level-specific routing and collision bounds, scoped department counts, instanced inactive floors and recovery when rooms resize. Ran .\node_modules\.bin\vitest.cmd run src/scene/headquarters.test.ts --maxWorkers=1 --minWorkers=1. Passed 6/6 including layouts with 0–47 departments and upper-floor return routes. These are geometry tests.
- 2026-12-13 | Desktop test isolation | e2e/standalone.mjs checks the canonical debug path and build marker before launch and a populated fixture database before UI changes. node --check e2e/standalone.mjs, guard-order assertion, rejected release E2E_EXE override and git diff --check -- e2e/standalone.mjs passed with line-ending warnings only. These checks do not establish desktop acceptance.
- 2026-12-13 | Integration | npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 29/29 in nine files before the last rendering updates. npm.cmd run build passed after those changes, including TypeScript and 1,667 modules in the Vite build. CampusSurface-D4rmLeNS.js produced a size warning at 988.70 kB minified / 267.55 kB gzip.
- Baseline walkthrough | Chrome, Iris Xe D3D11, 972×453 canvas in a 1034×597 viewport. Synthetic W input produced 74 recorded position changes from z=27.92 to 10.40 across the lobby threshold. See docs/campus/aic-baseline-arrival.png and docs/campus/aic-baseline-lobby.png. These captures predate the upper gallery.
- Runtime verification scope | Engineering walkthrough agent owns public/favicon.ico from src-tauri/icons/icon.ico and docs/campus/eng13-*.png.
- Desktop follow-up | e2e/standalone.mjs now isolates CODEX_HOME and removes inherited Codex and OpenAI API keys for the CLI status check. The previous debug executable predates the new frontend. With 1.13 GB RAM available after browser shutdown and the debug target missing deps and .fingerprint, the desktop agent deferred the rebuild and standalone run. No new desktop acceptance result.
- 2026-12-13 10:36 IST | Post-build regression | npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 29/29 in nine files, 12.66 s. Applies to the source built at 10:32, before the next visual changes.

### 2026-12-13 — Engineering walkthrough

Chrome DevTools exercised DOM controls on an isolated browser fixture with WorkforceHall-Dm9TimbF.js. Company counts appeared, the lobby led to Floor 1 and Backend Engineering, and the department showed two stations. Searching for Mira opened her profile with “Verify API contract”. Back to Backend Engineering restored dept2. The department desk excluded “Review typography”. Returning to the lobby closed the desk. Opening World unmounted the hall and mounted the directory canvas. The check ended before plot flags reappeared. It did not exercise physical 3D hit targets or persisted records. The fixture server initially omitted campus-arrival.webp and the favicon.

The related changes are in src/components/OfficeRoom.tsx, departmentWork.ts and its tests, StationRoster.tsx, stationPage.ts and its tests, Workforce.tsx and WorkforceHall.tsx. The opt-in walkthrough lives in e2e/campus-visual.mjs and e2e/world-journey.mjs. The Chrome check is separate from the Edge Playwright command.

Evidence in docs/campus includes eng13-gallery.png, eng13-engineering.png, eng13-roster.png, eng13-profile.png and eng13-desk.png. Initial review found clipped upper signage, singular labels rendered as “1 projects” and “1 employees”, and stylised employees and foliage. The arrival image already existed in source and dist. public/favicon.ico matches src-tauri/icons/icon.ico byte for byte.

- Visual follow-up ownership | Engineering owns countLabel.ts, Workforce.tsx, Workforce.css and StationRoster.tsx for labels and contrast. Coordinate count-only changes in WorldDirectory.tsx, WorkforceHall.tsx and LobbyDirectory.tsx with the lead.
- Visual fixes | All seven files above received count or contrast changes. Node checks passed 15 cases covering zero, one and two across five nouns. The gallery agent moved upper signs 1.38 m farther back, docked the directory below the scene on narrow screens and added wrapping. git diff --check passed for tracked changes. Recheck the 940 px view after rebuilding.
- 2026-12-13 10:40 IST | After visual fixes | npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 29/29 in nine files (22.99 s). npm.cmd run build passed including TypeScript and Vite (1,668 modules, 30.41 s). The built favicon matched public/favicon.ico. The current hall is WorkforceHall-DiftpDBs.js. The CampusSurface size warning remains, see WORLD-014.
- Final Chrome rerun | WorkforceHall-DiftpDBs.js at 940 px viewport width passed the same Engineering, profile and desk path. Both signs were readable, the directory docked below the scene, singular labels were correct and the roster search had a visible outline. The desk closed, the hall unmounted and both active company plots (test and test-2) reappeared. The arrival image and favicon returned HTTP 200. No console errors, four THREE.Clock deprecation warnings. All five eng13 captures above were refreshed with this build. The figures and foliage remain stylised. Browser fixture and temporary server closed.

**Next task** — Build a fresh isolated debug desktop executable with the current frontend, run node e2e/standalone.mjs and check the full two-company route, restart persistence and non-WebGL equivalent. Recheck physical station selection, repeated floor changes and resource use before expanding department layouts. Photorealistic characters, lighting, quality settings and every REALWORLD-VIS acceptance gate remain open.

### 2026-12-13 10:55 IST — Visual asset integration

The integration team owns the cloud-rendered artwork and its application surfaces. Verification owns the browser captures and runtime checks. Documentation owns this handoff and provenance notes. Record artwork separately from actual runtime captures. Keep all company names, department signs, staffing counts and work data connected to the existing application. The desktop checks above remain open.

- Verification owns the sky fixture in e2e/campus-visual.mjs and evidence files matching docs/campus/eng13-sky*.png.
- 2026-12-13 | Resumed verification on main with pre-existing changes preserved. desktop_check owns isolated desktop build, e2e/standalone.mjs and e2e/connectivity-directory.mjs. browser_test owns frontend build, e2e/campus-visual.mjs, e2e/world-journey.mjs and runtime captures. record owns handoff, provenance and visual integration review. No new desktop acceptance claimed yet.
- 2026-12-13 11:08 IST | record owns CampusGardens.tsx, CampusSurface.tsx and new CampusDaylight module/tests. No new sky asset or source changes found on recheck. Implementing a continuous original procedural cloud field for sky and water, with no remote textures.

### 2026-12-13 — Daylight and desktop verification

- REALWORLD-VIS-003/004 | CampusDaylight.tsx replaces the painted gradient in CampusGardens.tsx. CampusSurface.tsx samples the same two layers of procedural cloud cover for lake reflections. Both use the scene sun direction. No cloud-rendered artwork appeared in the repository. See docs/campus/ASSET_SOURCES.md for provenance and limits. npm.cmd test -- src/components/CampusDaylight.test.ts --maxWorkers=1 --minWorkers=1 passed 2/2 for coverage, cache reuse, periodic edges and shading. git diff --check returned line-ending warnings only. Visual acceptance remains open.
- REALWORLD-008/014/015 | desktop_check added executable and SQLite safeguards and CODEX_HOME isolation to e2e/connectivity-directory.mjs and a physical station click to e2e/standalone.mjs. Both scripts passed node --check. The isolated desktop build was compiling when this entry was written.

- Browser integration | The initial daylight build passed 31 frontend tests. The lake showed conspicuous parallel bands at eye level. CampusSurface.tsx now uses crossing ripples sampled from the existing cloud texture with mipmaps and distance fade. The final npm.cmd run build passed (WorkforceHall-BgKzPBjR.js). node e2e/campus-visual.mjs --sky passed on Iris Xe ANGLE, 1184 × 533. The arrival changed from 359 calls and 137,606 triangles to 359 and 135,410. Median and P95 frame callback spacing were both 17 ms over 24 samples. This is not a GPU frame-time measurement. See docs/campus/eng13-sky-arrival.png, eng13-sky-tilt.png, eng13-sky-turn1.png through eng13-sky-turn4.png and eng13-sky-lake.png. Final eye-level review confirmed the regular bands are gone.
- REALWORLD-VIS-001/003/005/006 remain partial. The frozen build retains solid faceted trees and angular near-shore rocks. CampusLandscape.tsx lines 16–35, 72–75 and 103 reuse a seven-sided crown for both shapes. CampusGardens.tsx uses flat-shaded cypresses. Existing project GLBs include ficus, astrolabe, campus-kit and headquarters. No additional licensed realistic landscape kit was identified. Next visual action after desktop checks is to build original Blender shoreline stone variants and open tree canopies with separate close and distant meshes, instance them in place of nearby crown geometry and compare the same arrival and lake poses, contact shadows, draw counts and movement cost. Keep the existing lake contour and walk clearance.
- Final browser checks | npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 31/31 in 10 files (41.59 s). node e2e/campus-visual.mjs --engineering passed against WorkforceHall-BgKzPBjR.js. The fixture selected both stations via canvas hit testing, searched the roster, opened Mira and her scoped Verify API contract work, returned to the lobby and restored both active company plots. Captures in docs/campus use the prefix eng13-webgl- and filenames directory, upper-gallery, engineering, selected-station, engineering-roster, engineering-profile and engineering-desk with .png extension. This confirms browser interaction only. Desktop acceptance is still pending compilation.
- Shoreline candidate | browser_test owns tools/build_shoreline.py and docs/campus/shoreline/ only for original asset development. Frozen runtime, public assets and dist stay untouched during desktop compilation.

### 2026-12-13 11:40 IST — Desktop acceptance and launcher

- desktop_check | With CARGO_PROFILE_DEV_DEBUG=0 and CARGO_INCREMENTAL=0, cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml passed in 30m23s. Embedded WorkforceHall-BgKzPBjR.js confirmed. node e2e/standalone.mjs passed 97 movement samples across the entrance in both directions, glass collision, physical station selection, scoped work board, two persisted companies and restart. Seven matching captures are docs/campus/eng13-desktop-{properties,entrance,lobby,employee-room,lakeside,operations,review-room}.png. The data was created in a disposable desktop profile.
- node e2e/connectivity-directory.mjs passed keyboard navigation without WebGL from company through lobby and department to employee, restart, archive/restore, memory and account isolation, execution metadata and retry. Node issued an experimental SQLite warning. Production user data was not exercised.
- Root AI Company.exe now matches the tested desktop build SHA256 2F26BB87CC57E935FCEE21E1854091BCD244ADB8A581D6FB25440FFA56CBD037. The previous version is AI Company.before-headquarters-20261213-114007.exe.
- Asset candidate only | blender -b --factory-startup -t 1 --python-exit-code 1 -P tools/build_shoreline.py -- --review produced docs/campus/shoreline/shoreline.glb, qa.json, wire.png, solid.png and random.png. All six pieces passed Blender game QA after underside overlap correction. The 78,564-byte joined cluster has one primitive and 2,160 triangles. It is not in the tested launcher.
- Next task | Compare the candidate with the shipped shoreline in an isolated WebGL build. Instance close stones at the existing bank, retain distant geometry, verify contact from both shore and overview and measure resource cost before promoting it. Continue foliage and character realism separately. The photorealistic visual gates remain open.

### 2026-12-13 — Landscape and station integration
- After confirming branch main, current handoff and existing changes, browser_test owns CampusLandscape.tsx, CampusGardens.tsx, CampusAssets.tsx, ShorelineKit.tsx, tools/build_shoreline.py, tools/build_canopy.py, docs/campus/shoreline/ and public/palace/{shoreline,canopy}.glb. record owns EmployeeCharacter.tsx, OfficeRoom.tsx, OfficeFinish.tsx, StationKit.tsx, tools/build_station.py, public/palace/station.glb and docs/campus/STATION_ASSETS.md. desktop_check owns e2e scripts, integrated builds, runtime screenshots, register, handoff and launcher updates after checks. First compare candidates in an isolated build. Preserve the tested launcher until visual and desktop verification.

### 2026-12-13 — Resumed landscape and station review

- REALWORLD-VIS-001/003/004/005/006 and REALWORLD-016 remain open. Landscape owns the shoreline comparison and canopy integration. Station owns desk and employee presentation. Verification owns isolated builds, browser evidence and measurements. Audit owns this handoff and register for the resumed work.
- Baseline is the 11:40 tested desktop launcher and the procedural CampusDaylight scene. At resume, no cloud-generated sky texture was present. Compare the candidate at matched arrival, shore and overview viewpoints and retain the lake contour and walking clearance. Keep the verified launcher intact pending visual and desktop checks.
- Asset sources and export settings are in docs/campus/ASSET_SOURCES.md. ChatGPT generated the office carpet from text. OfficeFinish.tsx applies its 768 × 768 WebP to the live room floor and keeps a canvas fallback. The sky and lake remain procedural. StationKit.tsx combines the 15 station furniture meshes into a shared mesh, keeping the display separate. This implementation supersedes the planned station.glb export.
- The candidate tree uses tools/build_canopy.py for a direct GLB export with four near-tree instances. The first comparison uses ?canopy=1. ShorelineKit.test.js passed 1/1 with a single Vitest worker against the six-stone cluster, checking grounding, bank contact, walk clearance and triangle budget at 0, 1, 12 and 60 employees. This is geometry evidence only.
- OpenAlder loaded through GLTFLoader with 3,080 triangles and vertex colours. The merged station has 1,636 triangles and 215,952 bytes of shared vertex attributes per room. Its footprint is 1.27 × 0.68 m. Carpet scale and mirrored edges passed five room-width checks.
- Isolated comparison | Chrome DevTools local fixture, 849 × 448 canvas. The Edge launch failed at the named pipe. WorkforceHall-BgKzPBjR.js was the baseline. WorkforceHall-BdLXF1yv.js with ?canopy=1 loaded the candidate tree, shoreline and carpet over HTTP 200. See docs/campus/eng13-{before,candidate}-{lake,contact,overview}.png and eng13-candidate-arrival.png.

| Matched view | Baseline draw calls | Candidate draw calls | Baseline triangles | Candidate triangles |
|---|---:|---:|---:|---:|
| Lake | 18 | 18 | 64,416 | 80,200 |
| Overview | 360 | 302 | 130,682 | 141,058 |

The median and 95th percentile callback spacing were both 17 ms over 24 samples in each view and build. These samples measure callback timing only. The candidate increases visible triangles in both views. The measurements apply to this joint comparison and do not isolate individual asset costs. A later change capped open distant and fallback rocks with five triangles apiece.

- Frontend promotion | public/palace/shoreline.glb matches the reviewed Blender export byte for byte. ShorelineKit.test.js now reads the public asset. Nearby procedural stones taper within a 2.5 m radius. The four new alders now load by default. A missing model or ?canopy=0 retains the original trees. The baseline launcher remains separate.
- Engineering review | docs/campus/eng13-station-review.png shows the brass monitor mounts and graphite supports. The cloud-generated carpet returned HTTP 200. This view recorded 173 calls and 103,534 triangles. Synthetic canvas events reached Mira, Lin and Lin's profile, with two setPointerCapture errors caused by an inactive synthetic pointer ID. This run does not verify native pointer capture. The room label subsequently moved to the bottom centre.
- 16:19 IST | All 33 frontend tests passed in 12 files (76.40 s), including station geometry and shoreline asset checks.
- Final frontend build | npm.cmd run build passed, 1,672 modules. WorkforceHall-oJbAEy_O.js and CampusSurface-Dua33xvN.js are the confirmed bundles. CampusSurface still triggers a size warning at 996.77 kB minified / 270.01 kB gzip.
- 16:25 IST | Final default Chrome fixture, 849 × 448 WebGL canvas. The two GLBs and the office carpet returned HTTP 200. Both canopy and shoreline flags were active. The centred badge cleared the stations. Native DevTools clicks, positioned with temporary pointer-transparent anchors, selected Mira with the assigned work “Verify API contract” and Lin marked available. No console errors. Two THREE.Clock deprecation warnings. See docs/campus/eng13-final-arrival.png, eng13-final-lake.png and eng13-final-stations.png.

| Populated fixture view | Draw calls | Triangles | Median callback interval | P95 callback interval |
|---|---:|---:|---:|---:|
| Initial arrival | 326 | 153,846 | 17 ms | 2,233 ms |
| Lake after load | 18 | 80,530 | 17 ms | 17 ms |
| Department after load | 173 | 103,864 | 17 ms | 17 ms |

Each view sampled 24 intervals. The arrival showed a long startup stall. These brief samples do not establish sustained GPU performance. The root AI Company.exe remains the 11:40 version without the afternoon changes.

**Next task** — Profile repeated cold and warm arrivals. Measure asset decoding, shader compilation and main-thread work before choosing a fix. Recheck the lake and department after loading. Build a fresh isolated desktop executable and rerun e2e/standalone.mjs and e2e/connectivity-directory.mjs against disposable data before considering a launcher update. Keep the current launcher and backup intact during verification.

### 2026-12-13 — Workforce IDE phase 1
- Main has existing tracked and untracked changes. Reviewed docs/AI_WORKFORCE_IDE_PLAN.md, current implementation and prior acceptance. record owns company settings, WorldDetails.tsx and dedicated components/tests. browser_test owns Palace, CompanySwitcher, shared visual tokens, CSS, form controls and creation tests. desktop_check owns e2e scripts, builds, isolated runtime acceptance, docs evidence, registers and this handoff. Preserve the root launcher and previous work. Further phases await coordination.

### 2026-12-13 19:09 IST — Workforce IDE phase 1 accepted
- IDE-001/002 | Palace.tsx, Palace.css, CompanyControls.tsx, CompanySwitcher.tsx, companyDraft.ts and test, style.css, WorldDetails.tsx, ProfileEditor.tsx, CompanySettings.css, companyProfile.ts and test. Shared creation and editing controls, keyboard focus, cancel and navigation guards, validation and pending feedback, revision comparison and explicit recovery. IPC unchanged. Browser tests caught the split Company label on narrow screens and the team revised the settings grid.
- Verification | e2e/company-settings.mjs, desktopFixture.mjs, connectivity-directory.mjs, world-journey.mjs. npm.cmd run build passed 1,677 modules (index-Dh0TminG.js, WorkforceHall-pH_LJUNC.js, CampusSurface-CeRPZWji.js warning 996.77 kB). npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 40/40 in 14 files. git diff --check passed with CRLF warnings. node e2e/company-settings.mjs passed 320, 390, 768 and 1366 px including 100-character unbroken name, validation, draft discard, project protection, focus, pending save navigation, simulated failure and concurrent edits.
- Desktop | With CARGO_PROFILE_DEV_DEBUG=0 and CARGO_INCREMENTAL=0, cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml passed in 86 seconds. node e2e/company-settings.mjs --desktop passed real SQLite conflict, three exact revisions and restart. node e2e/connectivity-directory.mjs passed scoped profiles, permissions, memory, history, fallback route, switch, archive/restore. Isolated local profiles only. No authenticated run.
- Campus | node e2e/campus-visual.mjs --engineering passed physical station hits, scoped profile, desk and return. The initial four-tick check saw texture fluctuation 19/17/17/19. Sampling at least ten ticks with four stable repeats yielded 19/19/19/17 textures, 340 geometries and 111 calls per visit. Long-run resource use remains unproven. Captures in docs/workforce-ide/phase1 include 1366-edit.png, 390-edit.png, 320-company.png, desktop-saved.png, desktop-conflict.png and campus.png. No launcher change.

### 2026-12-13 — Workforce IDE phase 2
- Integration ownership | record owns Workforce.tsx, WorkDesk, worker profiles, linking navigation and related modules/tests. browser_test owns scoped execution-history pagination backend, connectIpc, ExecutionHistory, timing and related tests. desktop_check owns e2e scripts, integrated builds, verification, docs and handoff. Preserve all other changes and the existing root launcher. Verify assignment, attempts, worker and return routes, durations, >100 records, company isolation and persistence.
- Phase 2 clarification | record additionally owns ExecutionDesk.tsx, WorkNavigation.tsx, WorkNavigation.css and assignmentLinks.ts/tests. browser_test owns ExecutionHistory.css, runHistory helpers/tests, connectivityTypes.ts, src-tauri/src/main.rs, connectivity.rs and new scoped run history module/tests. desktop_check owns new e2e/work-runs.mjs and navigation selectors.
- 2026-12-14 | Resume after interruption | Rechecked current main and the saved plan. Prior Phase 2 ownership continues unchanged. E2E work now covers handoffs among Work, Runs and profiles, 106 fixture attempts across five pages, two-company scope and disposable desktop restart. Production data, launcher and backups remain untouched.

### 2026-12-14 | Workforce IDE phase 2 | integrated verification
- Work and Runs now link assignment, attempted runs, owner and executing employee with return routes. Fixed duplicate profile sections on return and a missing employee link when owner equals executor. Same-second attempts show IDs. A worker's unsubmitted work draft survives the round trip.
- PASS `npm.cmd test -- --maxWorkers=1 --minWorkers=1` (46/46, 16 files), `npm.cmd run build` (1,682 modules, index-BPTJrX12.js), `git diff --check`. Rust agent reports 35/35. With CARGO_PROFILE_DEV_DEBUG=0 and CARGO_INCREMENTAL=0, `cargo test -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml` and `cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml`. Existing warnings cover a 996.77 kB campus chunk, deprecated Three CJS and experimental Node SQLite.
- PASS `node e2e/work-runs.mjs` on disposable WebView2/SQLite. Real IPC creates two companies, active employees, projects and work. Only run records and terminal transition are fixtures. Verified 106 attempts (105 tied), 5 pages, no gaps, duplicates or foreign reads, oldest/latest, return links, advancing elapsed, persisted 34 s duration after restart. Images in docs/workforce-ide/phase2/{assignment,employee,live-run}.png and corresponding -390.png. Fixture assignment readiness is independent of simulated run state. No provider invoked.
- PASS `node e2e/company-settings.mjs` (1366, 390, 320, 768), `node e2e/company-settings.mjs --desktop`, `node e2e/connectivity-directory.mjs` (8 providers, credentials/permissions, memory, history, restart and keyboard). Also passed `node e2e/standalone.mjs` on preceding build before run links and ID refinement, and `node e2e/campus-visual.mjs --engineering` (both stations, scoped employee work, lobby return, 111 draw calls and 97,838 triangles).
- Next candidate per docs/AI_WORKFORCE_IDE_PLAN.md is the structured assignment contract. Agree ownership with lead before starting. Launcher, user companies, credentials and backups untouched. No staging or commits.

## 2026-12-14 — NEXT IMPLEMENTATION: STRUCTURED ASSIGNMENT CONTRACT

This is the next bounded milestone after verified Phase 1 Company Settings and Phase 2 Work/Runs integration. Audit current code and docs before editing. Extend existing assignment/task models; do not create a parallel model.

### Objective and scope
Make assignments precise, testable, persistent work orders with unambiguous expectations.
1. Trace current assignment creation, persistence, ownership, execution-context construction, dependencies, and Work/Runs navigation. Record existing capabilities and gaps.
2. Define a versioned, backward-compatible contract. Add only missing fields/capabilities: objective/brief; testable acceptance criteria; input/context references; expected deliverable; priority using existing conventions; dependency links with blocked/ready evaluation; one accountable owner and optional collaborators. Add due dates/constraints only if enforceable.
3. Implement create/edit/detail flows with existing design-system components. Validate required fields. Distinguish assignment readiness from run status. Prevent execution while required dependencies are unresolved. Pass saved brief, criteria, inputs, and deliverable expectations into worker execution context.
4. Preserve company/workspace scope, permissions, revision/concurrency behavior, history, and Work ↔ Runs ↔ employee/worker traceability. Use additive, reversible SQLite migrations if needed. Legacy assignments remain readable and usable; never invent missing criteria or claim acceptance.

5. Add focused tests for legacy compatibility, validation, persistence, dependency readiness/cycles, permission and company isolation, concurrent edits/revisions, execution-context contents, and navigation. Run relevant frontend/Rust suites, production build, and disposable desktop/E2E checks. Report exact commands and pass/fail counts; fix regressions before completion.

### Boundaries
- Preserve all user changes, untracked files, assets, backups, and executable artifacts. Do not reset, clean, overwrite unrelated work, stage, or commit.
- Do not modify Quick Launcher or other repositories. Do not use production data, real provider credentials, or live external actions in tests.
- Do not build a speculative scheduler/orchestrator in this milestone. Keep scope to the assignment contract and integration.
- Update this handoff and relevant plan/docs with decisions, migrations, test evidence, known gaps, and the exact next task.

### Completion gate and next milestone
Complete only when requirements persist, validate, remain backward-compatible, gate execution correctly, reach worker context, and pass tests/E2E. Next candidate: worker capability registry plus execution-readiness evaluation; audit current implementation before proposing changes.

### 2026-12-14 | Structured assignment contract | ownership and baseline
- Main contains tracked and untracked user changes. contract_backend owns Rust, SQLite migrations and Rust tests. contract_ui owns TS, CSS, IPC clients and frontend tests. contract_qa owns e2e, isolated builds, test captures, docs and handoff. Preserve production data, launchers and prior artifacts.
- WorkDesk delegates company work, palace_work persists owners, contributors, department stages, delivery versions and revision events. WorkNavigation links work, attempts and employees. Connectivity validates assignment scope and calls build_employee_context. Structured criteria, deliverable expectations, editable references and inter-assignment readiness need a persisted contract with dependency checks at the execution boundary.

### 2026-12-15 | Structured assignment contract resumed
- Existing implementation and tests were present in the working tree. Backend owns Rust and SQLite integration, rust_tests handles regression coverage, creation reviews the user interface, verify handles isolated acceptance, and handoff_review maintains this log and the plan. Preserve all existing launchers, backups and user data.
- Source review | The existing schema 8 migration and version 1 details extend work events. Prerequisites must be distinct, in the same company and acyclic, with at most 32 links. Only accepted prerequisites count as satisfied. Snapshots, model drafts and the API and CLI paths apply the dependency gate. Legacy work can still omit contract details.
- Corrections | Structured API and CLI starts now require the current revision. The API context uses a line break between sections, stage titles reject embedded NULs, and editing preserves prerequisites that cannot be selected. The editor distinguishes blocked work from the status of a run. See docs/AI_WORKFORCE_IDE_PLAN.md for schema and rollback notes.
- Frontend | `npm.cmd test -- --maxWorkers=1 --minWorkers=1` passed 54/54 across 17 files, including 8 contract tests.
- Production frontend | `npm.cmd run build` passed with 1,685 modules and index-CS2Eg3YP.js. The CampusSurface bundle still warns at 996.77 kB.
- Rust | Both Cargo commands used `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_INCREMENTAL=0`. `cargo test -v -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml -- --test-threads=1` passed 41/42, including all seven assignment tests in src-tauri/src/assignment_tests.rs. New coverage includes migration downgrade and restoration, dependencies and routed revision checks. The existing Windows process cancellation test failed in isolation too. A separate `tasklist` query returned the same credentials error. Keep the test and safeguards intact and rerun in an environment with working process queries.
- Desktop build | `cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml` passed in 2m15s. Debug SHA256 4687E21A5C90AD64102B0351E54D553358FD3E8940320C7515B3723B11ABBDAA. Previous debug binary was copied to `%TEMP%\ai-company-debug-before-v8-302c5cd9-4e75-4c0d-a9b9-9d6a79bbfbc2.exe`. The root launcher remains unchanged.
- Resumed desktop verification on main. `desktop_check` owns the isolated rerun and `e2e/assignment-contract.mjs`. `record_check` owns the acceptance record in `AGENTS_HANDOFF.md`. Keep the existing launcher and all unrelated changes intact.
- Desktop acceptance | `node e2e/assignment-contract.mjs` exited 0. All six groups passed across three isolated launches. The fixture verified denial then an explicit report permission grant, legacy persistence, validation, ownership, company isolation, dependency blocking and cycle rejection, cancellation of edits, stale revision rejection, employee links to Work and Runs, and approval unblocking the local project snapshot. Restart retained the contract, dependency completion and review artifact. Viewport bounds passed at 1280 and 390 px. The sandbox cleared the temporary captures on exit. This run did not exercise live providers or change the root launcher.
- Next | Recheck the separate process cancellation test in a Windows session with working process queries. Before implementing a worker capability registry, audit the current capability and execution-readiness checks. Keep scheduling outside this milestone.

### 2026-12-15 | Page review and interface improvements
- User priority | Review the current screens and improve usability. Preserve the root launcher and existing work. No live account access or commits.
- Ownership | navigation handles the shared shell and directory. setup handles creation and settings. people handles People and Departments. operations handles Work and Runs. visualqa owns isolated verification. pages handles this record and AI connections (AccountDirectory.tsx, AccountDirectory.css and Connections.tsx).
- Connections | The 1280 px baseline wrapped eight providers across a seven-plus-one grid and made the active provider difficult to identify. The updated grid uses four or two columns, a visible check mark for the selected provider and a compact refresh action. Device clients and legacy report keys now sit under a secondary heading. No requests, credentials or account permissions changed.
- Baseline | The earlier phase 1 desktop settings capture put camera controls above the form. The setup preview repeated its select value. Phase 2 employee and assignment captures show nested borders around repeated run rows. Run output follows a long metadata block. These are historical screenshots in docs/workforce-ide/phase1 and phase2. The pre-redesign layout also put project ownership before department creation and lacked a filtered People empty state.
- Resumed review | The original 20 captures remain in `docs/page-review/before`. The interface now separates Settings from the active tab, uses named starting structures, surfaces People and department actions, places assignments before the execution forms and moves run output above detailed metadata. `pagecheck` handles build and isolated desktop checks. `reviewnow` owns this log. Preserve the root launcher.
- Verification | 54/54 frontend tests passed. After compacting the narrow header, the production frontend (`index-DyZLp9yA.js`, 1,687 modules) and isolated debug desktop builds passed. The 996.77 kB 3D bundle warning remains. `node e2e/page-review.mjs after` produced 20 matching desktop and narrow captures in `docs/page-review/after` with no horizontal document overflow. At 390 px, Work fell from 4,119 to 3,026 px in height, People from 1,666 to 844 px and AI connections from 2,547 to 1,356 px with fixture data.
- Company setup | `node e2e/company-settings.mjs --desktop` passed validation, creation, cancellation, navigation, conflict recovery, saving, restart and revision history. The first WebView restart timed out. Allowing two seconds for profile release resolved it on the final build. The regular launcher remains unchanged.
- Populated history | `node e2e/work-runs.mjs` exited 0 on the rebuilt desktop app. The test isolated two companies, verified 106 attempts across five pages, checked ties and navigation between work, employee and run history, observed live elapsed time and confirmed the final duration after restart. Six desktop and 390 px fixtures are in `docs/page-review/populated`. No live provider was called.

### Continuation - Shared projects and delegation
- User direction | Support projects connected to multiple companies, multiple projects per company, direct department work on an existing project or folder, a project-wide delegator, an IT company default, and optional custom company and department instructions and supplied agent skills. The ten previously discussed improvements remain in scope; report each increment and unverified item honestly.
- Ownership | data_model handles project association persistence and backend compatibility, interface handles project/company controls, delegator handles project-aware request flow, and audit2 maintains this handoff. Preserve existing data and unrelated working changes. Use disposable test data and avoid live providers in automated tests.
- Initial audit | `palace_world_projects` currently keys links by `project_id`. `company_areas` also keys by `project_id`, so shared projects need company-scoped rules and a review of all existing scope checks. Existing employee skill checks are scored assessments and do not by themselves load user-supplied agent skills. The assignment contract has revision and dependency gates. Run records, API responses, and snapshot-based briefs are not yet a single verified delivery record. Existing root launcher predates the current frontend.
- Shared projects | Schema 9 rebuilds `palace_world_projects` and `company_areas` with composite company/project keys while retaining prior associations and metadata. Company-specific unlinking preserves the global project and affects pending work only for that company. Snapshot task counts use company scope. Seeded v8 migration and reopen at v9 passed. The optional `company_project_v9_down.sql` rejects rollback while projects remain shared, then restores v8 structures for exclusive links. The v8 downgrade rejects a v9 database. Back up data before any manual rollback.
- Delegator | `DirectorBrief.tsx` prepares an editable assignment from the instruction and a selected or uniquely matched project. It suggests an available employee by local name/role matching and capacity. It does not call a model, carry on a conversation, start an agent, or automatically build a project plan. Actual folder binding, custom company/department prompts, installable skill instructions and the remaining ten improvement areas remain open unless separately recorded as verified.
- Verification | `npm.cmd test -- --maxWorkers=1 --minWorkers=1` passed 54/54. `npm.cmd run build` passed (1,687 modules, existing 996.77 kB 3D chunk warning). Rust suite passed 42/43; the existing Windows process cancellation test still fails with the environment's process-query credentials error. The isolated debug build passed. `node e2e/shared-project.mjs` passed sharing, restart and independent unlink using disposable data, with no provider calls. The regular launcher remains unchanged.
- Repository | The original branch could not be committed because its `.git` directory was read-only and automatic escalation was rejected. The prior verified bundle commit `f1e7ab4` was created separately and did not advance the original branch. Current continuation changes remain in the working tree. Do not assume the bundle contains these newer changes.
- Next | Finish and verify real project folder binding and company/department prompt and agent skill configuration, then implement a conversational delegator with explicit project context, persisted plans and real worker execution. Continue with the previously requested execution ledger, quality evidence, readiness, safe recovery, budgets, workspace review and event-driven 3D phases. Re-run the Windows cancellation test in a session with working process queries.

### Continuation - Project context and director foundations
- Added linked project folder configuration, company and department instruction and supplied skill text settings, a professional IT starting template, project-scoped local director history and conversation, and assignment revision attribution in execution records. The director uses local Ollama. Supplied skill text is injected as instructions; installed skill discovery or automatic skill execution is not implemented.
- Verification: `npm.cmd test -- --maxWorkers=1 --minWorkers=1` passed 54/54. `npm.cmd run build` passed; existing 996.77 kB CampusSurface warning remains. `cargo test -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml -- --test-threads=1` passed 48/49. The existing Windows process cancellation test still fails with the Windows credentials error. The debug desktop build passed with `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_INCREMENTAL=0`.
- Disposable native tests: `node e2e/shared-project.mjs` passed shared links, restart and independent unlink. `node e2e/director-configuration.mjs` passed folder binding, company instruction and supplied skill text round-trip, and empty director history through Tauri IPC. It did not exercise UI clicks or call a model. No live Ollama conversation or provider was tested.
- Schema now reaches version 12. Earlier downgrade scripts reject newer schemas. No downgrade scripts for versions 10-12 exist; preserve a backup and do not downgrade these databases without a separately validated migration. Original branch remains uncommitted, prior verified bundle excludes these changes, and regular launcher is unchanged.
- Still open: full autonomous multi-department execution, persisted editable project plans, end-to-end quality verification, actionable approvals, meaningful budgets, resumable recovery, workspace diff review, event-driven 3D and full UI/model acceptance. This continuation does not complete the ten-phase roadmap.
- Architecture | Owning director.rs, DirectorBrief.tsx and narrow registration, visibility and worldId edits in main.rs, palace_local.rs and WorkDesk.tsx for local project conversations.
- Director update | director.rs, DirectorBrief.tsx, WorkDesk.tsx, palace_local.rs and main.rs now support optional local Ollama conversation with scoped instruction context, persistent company/project/department history and editable handoff. Unlink cascades to that company/project conversation. IT company is the create default. TypeScript and focused Rust director_history_scopes_revisions_and_unlink passed. No live Ollama exercised. Director plans are text proposals requiring review and manual delegation.

### Current handoff - what was added and what comes next

This section summarizes the preceding continuation. Its test results are inherited from the recorded runs above, not a new test run.

- Project relationships: a project can link to multiple companies, with company-scoped work areas and independent unlinking. A linked company can save an existing local project folder. That machine-local path is shared by companies linked to the project, and selecting it for a run is explicit.
- Company setup: the default professional IT template includes Project Management, Frontend Development, Backend, Bug Fixes, Quality Assurance and DevOps. Company and department instructions and supplied skill text are stored with revision checks and included in CLI and API worker context. Pasted instructions are supported; discovering or loading skill files and folders is not implemented.
- Director and work: an optional local Ollama conversation saves scoped history and can prepare an editable brief. Department intake allows explicit project selection and department-scoped employee suggestions. Proposed handoffs are reviewed and delegated manually. Live model generation and the new UI journey have not been verified end to end.
- Run evidence: new CLI assignment runs retain the company, project and assignment revision, title and criteria at launch. Runs indicate changed revisions or missing legacy attribution. API results, CLI runs and snapshot approvals are not yet a unified verified deliverable, and the revision record alone does not prove acceptance criteria were met.
- Recorded verification: 54/54 frontend tests and the production frontend build passed; Rust passed 48/49, with the existing Windows process-cancellation test failing on a process-query credentials error. The debug build passed. Isolated native IPC checks covered shared-project restart/unlink, folder binding, saved company instructions and skill text, and empty director history. They did not call a live model or exercise the new screens by clicking.
- Database and delivery: schema version is 12. Older downgrade scripts reject newer schemas, and no validated downgrade scripts exist for versions 10-12. Preserve a backup before migration or recovery work. The regular launcher remains unchanged. The original branch remains uncommitted; the separately verified earlier bundle does not contain these later changes.
- Next work: verify director generation with an explicitly selected local model and the actual UI using disposable company data. Implement user-provided skill-file/folder loading and test scoping. Build persisted editable project plans and real, observable department handoffs. Unify CLI/API attempts with reviewable outputs and criterion evidence, then add readiness, approvals, budgets, safe restart recovery, workspace diffs and event-driven 3D status. Test each feature before claiming the ten-phase roadmap complete. Retest Windows cancellation in a session with working process queries.
- Device reporting: the device-wide activity reporter could not append its start event because access to its event ledger was denied. This handoff records the documentation update instead.

- 2026-12-18 | verification2 | Verification, E2E, screenshots and handoff | AGENTS_HANDOFF.md and e2e test fixtures only | Coordinated source ownership: skills_impl owns OperatingInstructions.tsx, skillImport.ts and tests, and scoped operating_instructions.rs tests; director_impl owns director.rs, DirectorBrief.tsx, ProjectPlan.tsx, WorkDesk.tsx and director registrations. Preserve existing changes, use disposable data and local provider only. | Baseline and acceptance pending. | No commits or launcher changes.
- 2026-12-18 | verification2 | Ownership correction | AGENTS_HANDOFF.md | director_impl additionally owns StagePlanner.tsx, palace_work.rs, assignment.rs, project_plan.rs and AssignmentContract.tsx; ProjectPlan.tsx removed from scope. | Frontend baseline 54/54 passed. | Integrated verification pending.
- 2026-12-18 | verification2 | Baseline and ownership | AGENTS_HANDOFF.md, e2e/skills-acceptance.mjs | director_impl also owns palace_work_tests.rs. Created disposable desktop skill acceptance fixture. | npm.cmd test -- --maxWorkers=1 --minWorkers=1: 54/54; cargo test -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml -- --test-threads=1: 49/49, including failed cancellation retry and natural exit. | Integrated build and UI runs pending.
- 2026-12-18 | verification2 | Integrated verification | e2e/skills-acceptance.mjs, e2e/director-acceptance.mjs, docs/director-skills-acceptance/*.png, AGENTS_HANDOFF.md | Disposable WebView2 skill acceptance passed file import, folder SKILL.md selection, explicit save, company and department isolation and desktop restart. Screenshots preserved in docs/director-skills-acceptance. Director acceptance remains incomplete: the desktop UI displayed its director panel and project selector, but the Playwright fixture failed to locate the correct scoped select; no local generation or plan UI acceptance was established. The fixture is retained for follow-up. | npm.cmd test -- --maxWorkers=1 --minWorkers=1: 59/59; npm.cmd run build: passed, existing CampusSurface 996.77 kB warning; CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml: passed; same environment cargo test -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml -- --test-threads=1: 51/51 including Windows failed cancellation retry and natural-exit tests. node e2e/skills-acceptance.mjs passed. | Ollama was started locally for testing; qwen3.5:2b-q4_K_M was available but no generation completed. Native debug executable was rebuilt without retaining a copy of the immediately previous executable; the regular launcher was not changed. Existing working-tree changes were preserved; no stage or commit. Director model, saved plan and handoff UI require retest.
- 2026-12-18 | Director acceptance follow-up | This supersedes the earlier unresolved Director selector entry. Scoped the project and model selectors to the open Director panel in e2e/director-acceptance.mjs. After earlier timing and selector failures, the final node e2e/director-acceptance.mjs exited 0 using disposable debug WebView2 data and explicitly selected local qwen3.5:2b-q4_K_M. Confirmed persisted reply, user-confirmed transfer to the route objective, two stages saved, restart, revision 2 edit and delegation, one matching board assignment, both owners in order, first review note inside the second snapshot and accepted state with both stages done. Screenshots in docs/workforce-ide/director are director-conversation.png, director-plan.png and director-approved.png. Owners and tasks were chosen manually. Review used local project snapshots with explicit fixture report permissions. This does not prove autonomous worker execution or model proposal quality.
- Project plan scope | StagePlanner, DirectorBrief, WorkDesk and AssignmentContract use project_plan.rs, palace_work.rs, assignment.rs and main.rs registrations. One editable route per company/project link with revision checks. Unlinking removes that draft. Repeated delegation of the same revision reuses its assignment. node node_modules/typescript/bin/tsc --noEmit passed and cargo test -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml project_plan -- --test-threads=1 passed 1/1 including palace_work_tests.rs cross-company scope, stale edits, repeated dispatch and transfer. No regular launcher changes, staging or commit.

- 2026-12-18 | Integration ownership | integration owns e2e scripts, documentation, handoff, isolated builds and visual/runtime evidence. realism owns 3D scene components, original assets and tools. operations owns connectivity.rs, palace_work.rs, main.rs, ExecutionHistory.tsx, WorkDesk.tsx, associated types and tests. Coordinate cross-boundary edits. Existing tracked and untracked work on main preserved. No staging, commits or launcher changes.

- 2026-12-18 | integration | Baseline and candidate | e2e/campus-visual.mjs, docs/campus/bridge-oak-arrival.png | Previous visual fixture returned an array for get_instructions causing a blank app. Updated fixture to match current IPC. Realism adjusted CampusLandscape bridge material, preserving geometry. npm.cmd run build passed 1689 modules, npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 59/59. node e2e/campus-visual.mjs --sky passed rotation, tilt and lake; 301 calls, 146116 triangles and 17/17ms median/P95 callback intervals over 24 samples at 1208x533 on Intel Iris Xe (not GPU timings). Engineering walkthrough passed after fixture correction before final material tweak. Original baseline captures existed only in earlier docs. The final view remains stylized with repeated planks; photorealism unverified. An isolated C: desktop build is compiling to preserve prior debug executable. e2e/run-review.mjs added and syntax checked, desktop execution pending. No regular launcher changes or commits.

- 2026-12-18 | integration | Native review acceptance | e2e/desktopFixture.mjs, e2e/run-review.mjs | Isolated C: target debug build passed with CARGO_TARGET_DIR=C:\Users\GOD\Documents\Codex\ai-company-e2e-target, CARGO_PROFILE_DEV_DEBUG=0, CARGO_INCREMENTAL=0, cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml (34m23s). E2E_EXE pointed at that fixed isolated path. node e2e/run-review.mjs passed real WebView2 UI submit, cross-company denial, output/source provenance, duplicate rejection and restart persistence using disposable fixture records. Initial attempt failed on stale UI after IPC setup; page reload resolved fixture. No provider executed. Existing debug binary and launcher were preserved. D: had approximately 486 MiB free during checks. Re-run suite if source changes. Next: review truncated output handling, live provider run, criterion evidence, operational recovery and photorealism.

- 2026-12-18 | Production roadmap ownership | integration owns AGENTS_HANDOFF.md, docs/AI_WORKFORCE_IDE_PLAN.md and docs/PRODUCTION_ROADMAP.md. operations owns docs/EXECUTION_PRODUCTION.md and release preflight implementation. realism owns docs/WORKSPACE_EXPERIENCE.md. Scope is Windows local-first workforce IDE, optional 3D, first-run workflow and honest execution. Agents coordinate boundaries. Existing main changes and binaries remain intact.

### Production implementation mission and execution instructions

The user wants a complete Windows local-first AI workforce IDE for a first-time operator and a photorealistic 3D company. Treat [docs/PRODUCTION_ROADMAP.md](docs/PRODUCTION_ROADMAP.md) as the current backlog. The existing [workforce plan](docs/AI_WORKFORCE_IDE_PLAN.md) retains historical notes and now has an index. [Execution production](docs/EXECUTION_PRODUCTION.md) and [workspace experience](docs/WORKSPACE_EXPERIENCE.md) provide subsystem detail. Read current source and this log before editing. Preserve existing user data, the uncommitted working tree, launchers and backups. Coordinate file ownership and record exact results.

The first supported end-to-end journey is create or select a company, link a project folder, create a department and worker, select an actual supported account and model, grant scoped access, create an assignment with acceptance criteria, inspect readiness, explicitly run it, view a persisted attempt, review evidence, and accept or request changes. Every meaningful activity must be backed by records or observed process state. The director produces a proposal, and manual approvals remain necessary until real orchestration has been implemented and tested.

**Immediate continuation and file boundaries**

1. REL-01: operations owns tools/release-preflight.mjs, its test and docs/EXECUTION_PRODUCTION.md. Current preflight checks Git/source/evidence without writes. It reported 154 blockers for the current checkout and 2/2 fixture tests passed. It does not run tests, validate the truth of evidence, inspect credentials, check toolchain versions or free storage. Extend it with non-mutating, redacted Windows toolchain and selected-drive capacity checks. Test missing commands, low disk, read-only paths and names with spaces. Distinguish missing prerequisites from unavailable probes. Keep the report usable on the current dirty tree. Do not create release-evidence.json just to make it pass.
2. REL-02 and DATA-01: release and backend owners coordinate README.md, docs/release, src-tauri/src/db.rs and migrations. Inventory tracked and untracked application source, assets, tests, dependencies and artifact provenance without copying secrets. Verify a recovery snapshot separately. Design consistent SQLite backup and restore into a disposable profile, including WAL, corruption, insufficient disk, interruption and schema 10-12 upgrade tests. Do not apply unvalidated downgrade scripts to user data. The current regular launcher is older than later verified debug builds.
3. SAFE-01 and IDE-01 through IDE-04: workspace owner starts with a trusted, canonical company/project root and explicit capabilities, then ships file tree, editor and conflict-safe save. Add scoped search, reviewable diffs and explicit terminal/test execution as separate vertical slices. Test Windows junctions, UNC and case, external edits, encoding, long paths, binary/large files, cancel and missing permissions. The current provider read-only/workspace-write flags do not establish an OS sandbox.
4. ORG-01/02, CONN-01 and WORK-01: workforce owner uses existing Palace, Workforce, EmployeeAccess, OperatingInstructions, DirectorBrief, StagePlanner and assignment model. Build a clear beginner workflow and preserve imported skill snapshots, project scope, revision checks and manual approvals. Verify supported login methods with current primary documentation. A UI option does not prove support. Real account tests require authorized disposable credentials and must never expose them.
5. RUN-01/02, REC-01 and BUD-01: execution owner extends connectivity.rs, run_history.rs, palace_work.rs, ExecutionHistory.tsx and WorkDesk.tsx with immutable attempt attribution, persisted truncation state and explicit criterion evidence. The seeded desktop CLI submission passed with foreign-company and duplicate denial and restart, but it did not invoke a provider or prove criteria. The current output truncation marker is text, not robust metadata. Add structured metadata, test API/local/CLI paths, stale revisions, denied reports, cancellation and recovery. Budget caps must be labelled unavailable where not enforceable.
6. AUTO-01 is required for the full product and follows RUN-02, SAFE-01 and recovery. A functional preview can explicitly disclose manual delegation. Only run real workers under explicit scoped authority, preserve idempotent state and show real handoff evidence. Never imply a plan or animation proves autonomous execution. Test crash, duplicate command, denied access, cancellation, human intervention and restart before claiming it works.
7. WORLD-01 and PERF-01 run in parallel with named 3D ownership. Full product release requires coherent photoreal architecture, materials, lighting, plausible people, movement, collision, company-specific data, and non-3D parity. Inspect actual eye-level, close-up and overview captures and measure sustained performance on named hardware. Existing bridge material is a small improvement and the scene is still stylized. A functional preview may be labelled as such, but cannot satisfy the full visual gate.
8. UX-01, SEC-01, REL-03 and REL-04 require keyboard/screen-reader testing, independent security review, clean-profile installation/upgrade/restore, reproducible source and artifact identity, and a support/rollback guide. Build success alone is insufficient. Language servers, debugger and extensions are later scope unless explicitly included with their own security and acceptance work.

**Verification and release rules**

Run focused tests after each change, then frontend tests and production build, Rust tests for backend changes and disposable desktop acceptance for affected paths. Record exact command, exit status, counts, profile and source/build identity. Use no production database, real credentials or external actions in automated tests. Capture actual runtime images for visual claims. Treat suggested 1080p/60 fps and frame-time targets in the roadmap as proposals until a sustained named-device benchmark is taken. Never infer a release-ready artifact from a preflight flag or stale launcher. Stop at a genuine permission, technical or human decision blocker and record remaining work.

Latest verified context: frontend 59/59 and integrated build passed, backend 51/51 passed before the latest truncation notice, local director acceptance used manually reviewed qwen3.5 and manual approvals, and isolated CLI review acceptance used seeded output. The preflight currently reports blockers. The complete product and photorealistic goal are not complete.

Next agent: inspect current git status and exact code, rerun node --test tools/release-preflight.node-check.mjs and node tools/release-preflight.mjs, extend REL-01 only after coordinating with operations, then begin REL-02/DATA-01 and the SAFE-01/IDE-01 vertical slice in independently owned files. Update this handoff and roadmap after each verified increment.

### Production roadmap and preflight verification update

This entry supersedes earlier preflight counts and test filenames in the production mission above. The complete backlog is docs/PRODUCTION_ROADMAP.md. Supporting plans docs/EXECUTION_PRODUCTION.md and docs/WORKSPACE_EXPERIENCE.md are planning documents, not evidence that proposed features exist. The photorealistic world and real worker automation are required for the full product, while an earlier manual functional preview must be labelled as such. Targets in the roadmap are proposals, not benchmark results.

- Current schema verified from src-tauri/src/db.rs: migration user_version reaches 12. director.rs and project_plan.rs also create their tables lazily, so backup and schema inventory must include those tables.
- The release preflight checks source tracking and cited evidence without writing. node tools/release-preflight.mjs exited 1 and reported 155 blockers, including untracked required assets, changed or untracked release files and missing release-evidence.json. Do not create fake evidence or interpret the count as permission to stage user work. Toolchain and disk checks remain future REL-01 work.
- node --test tools/release-preflight.node-check.mjs passed 4/4. The first filename ended in .test.mjs, so Vitest discovered a Node test and the first full suite failed despite 60 individual tests passing. Renaming the Node-only test fixed discovery.
- Final npm.cmd test -- --maxWorkers=1 --minWorkers=1 passed 60/60 in 18 files. npm.cmd run build passed with 1,689 modules, including a 996.77 kB CampusSurface warning. The existing Three CJS deprecation and Node SQLite experimental warnings remain.

### 2026-12-18 - Release preflight and backup prototype continuation

- REL-01 | `tools/release-preflight.mjs` now probes fixed tool versions, selected-drive free space and directory access without writing. It distinguishes missing commands from unavailable probes and redacts paths. The 2 GiB free-space threshold is advisory. The access check does not prove that every required write will succeed. `node --test tools/release-preflight.node-check.mjs` passed 6/6. `node tools/release-preflight.mjs` exited 1 with 156 source/evidence blockers in the existing dirty checkout. The live probes reported Node 22.23.4, npm 10.9.9, Rust and Cargo 1.100.0, Git 2.51.2 and approximately 16,942 MiB free on D:. No evidence file was fabricated. Frontend and desktop checks were not rerun for the preflight-only change.
- DATA-01 | `src-tauri/src/backup_snapshot.rs` contains an unexposed prototype using SQLite's online backup API, integrity checks, a temporary file and no-overwrite publication. The app Cargo test could not start because access to an existing C: build lock was denied. An independent minimal disposable Rust crate referencing the exact production module with matching dependencies compiled and ran `cargo test -j 1 --offline -- --test-threads=1`: after replacing the Windows hard-link publication that failed with access denied (os error 5) with no-overwrite MoveFileW publication, both module tests passed (2/2). This verifies the module in isolation only. Full app integration and restore remain untested, as do interruption and insufficient-space acceptance. No production database was touched.
- Preserve the original working tree, regular launcher and backups. Continue by verifying the backup prototype in an accessible build target and designing isolated restore and migration tests. The full product remains unfinished.
- CARGO_TARGET_DIR=C:\Users\GOD\Documents\Codex\ai-company-e2e-target with CARGO_PROFILE_DEV_DEBUG=0 and CARGO_INCREMENTAL=0, cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml passed in 1m42s. With E2E_EXE set to that fixed isolated executable, node e2e/run-review.mjs passed. It verified visible truncated-output warning, review submission, source provenance, foreign-company denial, duplicate rejection and persistence after restart using seeded output. No live provider ran. Current debug and normal launcher remained intact.
- Existing truncation warning detects a literal marker in captured CLI output. It is not durable truncation metadata and may not distinguish a naturally occurring identical suffix. RUN-01 must address this.

### Recovery and workspace continuation

- `backup_snapshot.rs` now includes registered backup and recovery-copy commands, and `DatabaseRecovery.tsx` is integrated into settings. Recovery creates a separate file and does not replace the live database. A regression test was added for preserved data and existing-file protection. The changed commands and UI are not yet verified through a full application build or native end-to-end test.
- `workspace_files.rs` is an unregistered read-only prototype. A disposable company-scope and traversal test was added but has not been compiled. Windows junction and path-race behavior remain open. Do not expose the prototype until those checks are resolved.
- `npm.cmd test -- --maxWorkers=1 --minWorkers=1` passed 60/60 in 18 files. `npm.cmd run build` stalled in TypeScript for over five minutes under severe machine slowdown and was stopped; no build result is claimed. The existing minimal backup harness cannot compile the updated module directly because it now imports Tauri. Full backend and recovery tests remain pending.
- Subsequent direct `node node_modules/typescript/bin/tsc --noEmit --incremental false` and `node node_modules/vite/bin/vite.js build` passed. Vite transformed 1,690 modules and retained the 996.77 kB CampusSurface warning. This verifies frontend compilation, not backup commands or desktop integration.
- Release preflight findings were classified as 30 modified paths, 123 untracked paths, two additional notices for already-counted assets, and missing release evidence. These counts predate the latest edits and are not independent defect counts. Preserve the working tree, user data, and launcher.
- Next work is to verify the recovery commands and desktop flow, continue scoped workspace trust and editor design, and create a verifiable source recovery manifest. REL-01 toolchain and disk probes are already implemented and tested as recorded above. Use the work packets and acceptance gates in docs/PRODUCTION_ROADMAP.md.

### 2026-12-19 - GitHub Actions and recovery verification continuation

- User requested cloud capabilities through GitHub Actions. A local `.github/workflows/windows-validation.yml` was added for Windows workflow dispatch, push and pull request validation with Node tests, frontend build and Rust tests. This is a local workflow change only. No GitHub Actions run has occurred. The existing remote is public, the available GitHub connector has read-only access, and the CLI authentication checked for this task was unavailable. Do not publish local project source or artifacts to a public repository without resolving the publication scope. Standard hosted runners do not establish GPU rendering capability; visual or 3D rendering was not tested in Actions.
- The backup and separate recovery-copy commands and Settings UI remain present in the working tree. The focused offline Cargo check stalled before producing results and was stopped. `e2e/database-recovery.mjs` was added and `node --check` passed, but native execution awaits a fresh debug app. The integrated backup and recovery-copy workflow remains unverified. Tests must use disposable databases and never replace the live database.
- The workspace file browser remains an unregistered prototype. Company scope, Windows junction handling and time-of-check/time-of-use path races remain acceptance items. Do not represent the browser as verified or expose it before those boundaries are resolved.
- The prior frontend test and build results are unchanged. Preserve existing working-tree changes and the regular launcher. No release or source publication has been performed.

### Recovery verification follow-up

- A later fresh offline single-job debug desktop build passed. `node e2e/database-recovery.mjs` then exited 0 using an isolated fixture, verifying backup, recovery to a separate file, rejection of invalid and existing destinations, restart, and launch of the recovered database in a disposable profile.
- This acceptance did not exercise Settings controls or replacement of the live database. The regular launcher was not changed. Full recovery workflow, interruption and insufficient-space tests remain open.
- The previously reported read-only GitHub connector status is stale: repository write access was subsequently confirmed. Automatic review later rejected publication of two binary objects, and no tree, commit, branch or workflow was created. Do not infer a cloud run occurred.
- Next workspace milestone: secure company/project-scoped filesystem access and explicit project-root capability before exposing a tree. The current `workspace_files.rs` performs separate path checks and enumeration, leaving a directory-swap race. Windows junction/reparse and race tests are required before exposing it. Design the tree, editor and compact layout as cohesive workflows, with visible permissions, actual state and keyboard access.

### Recovery UI and capture metadata continuation

- The redesigned recovery Settings panel passed `node e2e/database-recovery.mjs` against a fresh offline debug build using disposable data. It checked keyboard operation, disabled blank fields, backup and recovery contents, existing-file rejection, 320/390/1280 viewport overflow, restart and opening the recovered copy. The first run timed out on a WebView2 restart; the retry passed after adding two-second profile-release waits to the fixture. Replacing the running database, insufficient-space and interruption cases are not verified.
- Frontend tests passed 60/60 across 18 files and `npm.cmd run build` passed with 1,691 modules. The 996.77 kB CampusSurface warning remains. The fresh `cargo build -j 1 --offline --locked --features tauri/custom-protocol --manifest-path src-tauri/Cargo.toml` passed with `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_INCREMENTAL=0`.
- Rust tests passed 57/58. The existing Windows process-cancellation test failed with the same taskkill credentials error; preserve the cancellation safeguard. New capture metadata and schema migration tests passed. `node e2e/run-review.mjs` passed scoped review, provenance, duplicate rejection and restart using seeded output, not a live provider.
- The project-file browser remains unregistered and unsafe to expose until Windows handle-based path confinement and junction/race tests pass. The regular launcher was not updated. No cloud run or release occurred.

### Recovery visual verification follow-up

- The later isolated recovery desktop run passed after the narrow step-number and Windows placeholder fixes. It covered keyboard input, backup, separate recovery copy, error handling and reopening the recovered copy at 320, 390 and 1280 pixels. Captures are in `docs/recovery/settings-320.png`, `settings-390.png` and `settings-1280.png`.
- Frontend and debug desktop builds passed for that run. The regular launcher remains unchanged. The existing workspace browser remains unregistered until the handle-based checks in `docs/WORKSPACE_CONFINEMENT_ACCEPTANCE.md` pass.
