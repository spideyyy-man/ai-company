# Running the AI company

Open **Agentic Palace → a world → Organisation → Departments**. Employee connections shows each current employee's job, manager and configured writing adapter. A configured model is not a live health check. In People, the Director controls the job instructions, capacity, reporting line, work-sample checks and tool grants.

## Give a department a work area

Assign a Project OS project to the world, create the department, then open the project under **Company work areas**. Choose an accountable department, describe its responsibility, and optionally require an employee work-sample title. Employees without a passing assessment for their current activation cannot take scoped work requiring that title. The accountable owner must be in that department. A qualified employee elsewhere may contribute. Existing projects without an area keep their earlier behavior.

Example: assign Release Readiness to Engineering; require **Project brief review**. Configure and score that work sample on the employee profile during probation, then activate. Delegate a brief from the Work desk. Assign a QA contributor only if their sample also passed. Tool grants and assignment capacity still apply. Changing the area holds open work for Director handoff; accepted deliveries remain available. Removing a world/project link removes its current work area. A department must transfer its areas before archival.

## Operational boundaries and next priorities

| Area | Current behavior | Next acceptance test or capability |
|---|---|---|
| Role and authority | Named employee, mission, instructions, manager, model and report grant | Manager approvals and time-limited authority for specific actions |
| Department skills | Named assessed skill for each project area; skill evidence belongs to an employee revision | Department-wide multi-skill curricula with stable skill IDs, prerequisites and renewal dates |
| Staffing | Availability gates and handoff; qualification is checked on the backend | Explain eligibility per employee directly in the assignment picker |
| Agent connections | Reporting directory and configured on-device model; local generation rechecks authorization | Connection health, controlled fallback and recovery from a failed provider |
| Work delivery | Versioned status brief, local draft and Director review | A second real job such as evidence review, with its own adapter and acceptance criteria |
| 3D company | Shared interactive workforce hall | Department rooms that surface work ownership, held briefs and staffing directly |
| Continuity | Revision checks and retained artifacts | Independently exercised backup restore, reassignment drills, cancellation and per-project budgets |

This implementation keeps one authoritative project/task database. Extracting a standalone app would first require a tested import preserving identities, history, artifacts and rollback. No existing Project OS data or feature needs to be deleted to use these company controls.

In **3D hall → View department**, switch from the whole company to one department to see its actual employees and their workload stations. This changes the roster in the existing hall, not the architecture of the room.
