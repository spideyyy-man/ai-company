# Workspace experience and 3D production roadmap

Status: implementation proposal, not a statement that the following features exist. The delivery order and measurable targets are proposed engineering goals, subject to profiling on supported devices. Preserve all existing data, current product behavior, and other agents' work.

This document supports `docs/PRODUCTION_ROADMAP.md`, the authoritative execution backlog. Complete REL-01, REL-02 and DATA-01 as described there before release or real database changes. Workspace trust maps to SAFE-01, shell and editing to IDE-01, search to IDE-02, review to IDE-03, console and tests to IDE-04, onboarding to ORG-01 and CONN-01, accessibility to UX-01, and the visual and runtime track to WORLD-01 and PERF-01. WORLD-01 can proceed in parallel with a designated owner and measured baseline.

## Evidence and present gaps

- `src/components/Palace.tsx`, `CompanySwitcher.tsx`, and `WorldDetails.tsx` provide company selection, creation and settings. `Workforce.tsx` currently starts with the 3D world and switches among People, Departments, Work, Runs and AI connections. `WorkDesk.tsx`, `WorkNavigation.tsx`, `ExecutionDesk.tsx`, and `ExecutionHistory.tsx` form the present work-to-run path. The 3D hall is lazy-loaded.
- `src-tauri/src/connectivity.rs` validates a selected working directory and records an execution permission mode. This is a provider execution boundary. It does not establish a built-in interactive editor, complete terminal, workspace-scoped filesystem API, or safe diff application. Verify each route and existing implementation before designing new contracts.
- `docs/page-review/after/assignment.png`, `overview.png`, and `creation-small.png` are historical fixture captures. The assignment view provides criteria and run history but distributes actions vertically. The fallback campus capture shows a compact directory when 3D is unavailable and a clipped Lift label. These captures do not prove current behavior after subsequent changes.
- The latest handoff records a manually selected local model, saved project route and review handoffs. Those steps do not establish automatic worker execution or reliable criterion evaluation. The front-end workspace concept below must not display invented run states, progress, presence or approvals.

## Product shape

Keep company identity persistent. Add a Project workspace beside the existing People, Departments, Work, Runs, 3D world and Connections routes. A workspace is scoped by company and project association, with its authorized local folder and permission state always visible. Shared projects must retain company-scoped work and history. Preserve existing registry, assignment, run, and account sources of truth.

The normal work surface has an optional left project tree, central editor and diff tabs, contextual right assignment/worker panel, and bottom Problems, Output, Terminal, Tests and Runs tabs. Panels are resizable, individually hideable and keyboard reachable. Route state identifies company, project, assignment and selected file, rather than relying on transient components. Preserve pending edits and unsent task text across route changes. Offer a compact single-pane mode for small windows and a non-3D route to every essential action.

### First day

1. Choose or create a company with a clear description of what a template creates. Offer an empty company and an editable suggested structure.
2. Add a project, select an existing folder or continue without one, and show its path. Explain the difference between viewing and changing files. Persist only the association that the user confirms.
3. Connect a supported account or local model, show availability and actionable errors, and disclose any provider-specific sign-in or usage requirements. Never mark a provider connected without a verified backend result.
4. Create or activate a worker, show role and permissions, then create one assignment with objective, owner and acceptance criteria. Show unmet prerequisites next to the start action.
5. Start a supported run, follow its actual output and status, inspect proposed file changes, then accept or request revision using existing supported actions. Describe manual steps clearly. Users can skip setup and return from a checklist.

### Experienced operator

Open a company/project via keyboard, switch recent files, search the project, inspect a diff, run a configured command and return to the assignment without losing editor state. Offer a searchable command palette with scope and shortcut shown. Display parallel runs separately with their actual owners, statuses and cancellation capability. Explicit project-scoped permissions remain visible when switching contexts.

## Implementable product slices

### 1. Workspace shell and state

- Extend `Workforce.tsx` navigation with a Project workspace and a company/project breadcrumb. Keep `CompanySwitcher` and existing IDs authoritative. Add route state for project, tab, file, search and return origin. Existing Work ↔ Runs ↔ employee routes must keep working.
- Create independently testable `WorkspaceShell`, `WorkspaceTabs` and `WorkspaceContext` components, with empty, missing-folder and disconnected states. Use `CompanyControls`, `WorkspaceShell.css` and semantic tokens rather than a parallel style system. Dialogs need focus placement, Escape behavior, focus return and a visible focus ring.
- Windows resizing must preserve usable central content at 320, 390, 768 and 1366 CSS pixels. Use border-box sizing, `min-width: 0`, `minmax(0, 1fr)` and wrapping. At narrow widths replace side panels with explicit drawers. Never rely on color alone for status.
- Proposed target: complete company → project → assignment → run → company return with mouse and keyboard, with zero document-level horizontal overflow for tested widths. Test long Unicode names, unavailable folder, archived company, company switch during an in-flight fetch and retained drafts.

### 2. Read and edit safely

- Introduce narrow Tauri commands in a dedicated workspace module, keyed by active company/project ID and an explicit selected root. Resolve and revalidate canonical paths on every read/write. Reject paths and symlinks or reparse points that escape the root, including after rename and case normalization. Reject device paths and handle locked, deleted and permission-denied files with recovery guidance. Enumerate only on request and never silently follow external links.
- File tree and search use paged, cancellable requests with ignore rules, sensible limits and visible partial-result indications. Exclude secrets by default from previews and logs, while allowing deliberate user access to authorized files. Show binary, very large and unsupported files as non-editable with a reason. Avoid sending full files or output into telemetry.
- A file tab records original content hash, encoding, newline style, in-memory draft and dirty state. Save with atomic replacement and a final same-file/version check. If the file changes on disk, show the current version and a three-way comparison. Never silently overwrite. Preserve unsaved edits after failed save and provide a recovery copy. Make creating, renaming and deleting explicit user operations with the relevant context.
- Proposed target: verify that a user can open/edit/save/reopen an ordinary text file with unchanged newline and encoding, that an external edit cannot be overwritten silently, and that outside-root paths and links are rejected. Test Unicode filenames, empty files, binary, large file, deletion during edit and company switch. Keep filesystem API and UI unit tests independent from live user folders.

### 3. Diff review and safe agent writes

- Model proposed edits separately from saved workspace files. Show per-file additions/deletions, binary and rename indicators, source run, base revision/hash and partial-result warnings. Present an accessible unified diff alongside an optional side-by-side view. Keyboard users can review each file and approve or reject; retained files and skipped paths are explicit.
- Compare against current files immediately before application, check root scope and revision again, and refuse stale changes with a rebase/review route. Apply a selected set transactionally where feasible and report per-file outcome honestly. A failing batch must not be labeled wholly successful. Preserve original bytes or a recoverable backup as part of the explicit operation. Do not apply live agent changes automatically without a supported, clearly communicated authorization model.
- Acceptance covers overlapping edits, external changes between review and apply, additions/deletions/renames, partial failure, Unicode paths, unavailable original file and correct originating run. Diff display and application must not imply tests passed.

### 4. Console, test and execution workflow

- Connect the Output and Runs tabs to the existing execution records and bounded output snapshots. Display actual start/end timestamps, elapsed time, truncation, failure and cancellation outcome. Preserve attempts and assignment links. Use existing account, employee, project, permission and dependency checks; do not invent scheduling, progress or successful recovery.
- For an interactive terminal or test runner, first define a Windows process/PTY contract and inspect the existing CLI runner. Scope cwd to the authorized project, display the command, use user-selected environment without logging secrets, and make process creation, stopping and errors explicit. Configured tests should be run by user action, with command, cwd, exit code, timestamp and raw output. Structured test counts are shown only when a verified parser provides them.
- A reliable terminal needs bounded scrollback, streaming sequence and replay rules, restart and disconnect semantics, process-tree termination and actual exit confirmation. Tests must use benign fixture commands, cover denied launch, cancellation failure, process exits during cancellation, output size limits and restart with interrupted state. Never replay destructive commands automatically.

### 5. Readiness and recovery

- Place a concise readiness list beside assignment launch, derived from existing backend checks for company/project, active worker, account grants, runtime availability, folder and dependency state. Deep link each failed check to its owner. Refresh stale checks on start and show the backend's rejection, preserving the draft.
- Distinguish a saved assignment, a running attempt, a finished attempt and reviewed acceptance. For interrupted work explain available evidence and allow an explicit new attempt. Do not call an interrupted process resumed unless it actually was. Provide targeted retries for network, file and model errors without losing input or exposing secrets.
- Proposed target: every blocked start identifies an actionable reason, no fake progress appears offline, and company switch during async work never displays another company's data. Verify stale data, unavailable model, revoked access, missing directory and repeated retry.

## Visual system and interaction

Use the existing graphite foundation, neutral surfaces and restrained accent from company settings. Establish shared text, spacing, border, radius, focus, warning, danger and success tokens; provide reusable buttons, inputs, tabs, panels, tables and dialogs. Keep the primary action close to its context and status visible without decorative borders on every row. Minimum touch targets of 44 CSS pixels are a proposed target, with a dense desktop option where appropriate. Support high contrast, reduced motion, zoom and screen readers. Provide roving focus for tab lists, meaningful labels, live announcements only for useful state changes and no keyboard traps.

Measure onboarding with a scripted first-time user and an expert workflow, including correction and cancellation. Proposed target is completion of company, project and first assignment without developer assistance, while every permission and model selection stays understandable. Qualitative usability and task duration must be recorded rather than inferred from a screenshot.

## Photorealistic 3D production track

The campus is an optional, data-linked view, never the only way to operate the company. Current recorded captures show a recognizable entrance and navigable departments but stylised vegetation and employee characters. Photorealism is not established by the bridge material or a single view. Improve one coherent representative path from company exterior through lobby to a real department and employee before extending templates.

1. Capture matched wide, eye-level movement and close-up views of exterior, entrance, lobby, corridor, department and employee. Record device, resolution, settings, frame-time distribution, draw calls, triangles, asset sizes and loading time. Measure CPU/GPU where tools permit. Treat these as baseline evidence, not performance guarantees.
2. Establish a physically plausible meter-scale building kit in Blender: facade, door, wall, floor, ceiling, glazing and furniture. Validate transforms, normals, UVs, dimensions, collision, contact and export to GLB. Maintain source files, export recipes and automated QA. Use original assets or verify license, attribution and redistribution rights before importing. Record provenance alongside assets. Procedural materials must be baked or reproduced correctly in runtime.
3. Build consistent PBR materials with calibrated texture scale, roughness, surface normals and restrained wear. Match daylight and interior fixture placement, exposure and color management. Avoid fake reflections that break as the camera moves. Use real environment lighting and supported reflection techniques, with explicit fallbacks.
4. Develop proportionate neutral fictional characters or licensed configurable assets with stable identity and suitable clothing. Do not infer real-world appearance or sensitive traits. Validate seating, hand placement, idle, transitions, foot contact and LOD. Animation alone must never be presented as real work.
5. Use instancing, distance-based LOD, culling and zone loading with measured visual checks. Dispose owned resources on unmount. Proposed starting targets on the actual Iris Xe device are p95 frame time below 33 ms while walking and no sustained growth over 20 enter/exit cycles; collect a baseline and revise based on capability. Do not claim GPU frame rate from callback intervals. Provide quality controls and fallback without removing essential functions.
6. Bind visible employee and work status only to scoped, persisted event or execution records. Define freshness, unknown and disconnected states. A scene update must never turn idle animation into an assertion of work; switching companies must remove stale objects and pending responses.
7. For every environment capture the required views and inspect scale, contact, materials, transitions, lighting, collisions, accessibility and performance. Test walking both ways through doors, map positioning, floor transitions, focus, resize, context loss, repeated mount/unmount and non-WebGL equivalent. Release only after measured acceptance, with unsatisfied photorealism gates documented.

## Dependencies, sequencing and release gates

Workspace shell precedes editor; secure scoped reads and optimistic save precede diff application. Process lifecycle and actual execution evidence precede terminal claims and event-driven campus status. Company isolation and permission enforcement apply through every slice. Ship incremental vertical paths with automated unit and isolated desktop checks, then integrate with existing company, work, runs and campus regressions. Verify no unrelated source, user data, launchers or uncommitted changes are overwritten.

Each slice records changed paths, schema/IPC changes, compatibility and downgrade notes, test commands and results, runtime evidence, limitations and the next specific task in `AGENTS_HANDOFF.md`. Test fixture data and simulated states must be labeled. No stage, commit, packaging or release should be implied by a successful frontend build.
