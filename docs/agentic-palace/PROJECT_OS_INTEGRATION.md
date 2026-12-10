# PROJECT OS INTEGRATION

Inspected main at 1f74855 plus local edits. src/main.tsx mounts App.tsx. Shell owns page, workspace and selected-project state. Components use React hooks, typed invokes, event listeners and errorMessage. Shared components live in components/ui.tsx. Existing design.css and Lucide supply the interface vocabulary.

| Host owner | Data and boundary |
|---|---|
| projects.rs, scan.rs | Workspaces, project IDs, locations and discovery inbox. Future Palace links use project IDs. |
| tasks.rs, planning.rs | Phases, milestones, tasks, dependencies and work sessions. Extend with relationships for ownership. |
| activity.rs, gitops.rs | Imported commits and repository operations resolved from registered folders. Isolated worktree execution remains a future capability. |
| terminal.rs, terminals.ts | Rust owns ConPTY children, interruption and termination. Frontend owns display and replay. |
| claude.rs | Discovers local sessions, links by working directory and opens or resumes through the host launcher. |
| automation.rs | Approved scheduled jobs and run records. Windows Task Scheduler invokes the headless binary. |
| devenv.rs, capture.rs, autopreview.rs | Run configuration approval, ports, preview capture and background preview worker. Automatic previews have a documented separate execution path. |
| productivity.rs, calendar.rs, analytics.rs, intel.rs | Personal notes and tasks, events and time blocks, aggregates, decisions, health and evidence. |
| db.rs, main.rs, api.ts | Versioned migrations, shared locked connection, Tauri handlers and UI error delivery. |

Current pages include Projects, Git Tracker, Scheduler, Notes & Tasks, Calendar, Analytics and Settings. The Palace page extends the navigation list consumed by both the gateway and palette. The existing repository preview-capture skill is for capturing project previews. Its workflow is outside this registry slice.
