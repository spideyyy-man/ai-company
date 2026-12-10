# Palace inside Project OS

Open **Search and commands → Agentic Palace** or enter a world through the gates. WorldDetails hosts People, Departments, Work desk and an optional 3D hall. They all use the same SQLite records. Hiring an employee creates a persistent identity; it does not start a model.

| Responsibility | Implementation |
|---|---|
| World registry and host project links | Rust world commands; migrations 14–15 |
| Departments, employee profiles and employment history | workforce.rs and palace_workforce.sql (16) |
| Delegation, Project OS task updates, delivery and handoff | palace_work.rs, tasks.rs and palace_work.sql (17) |
| Reporting lines, tool permission and per-owner version limits | palace_policy.rs and palace_policy.sql (18) |
| On-demand local model, versioned output and run ledger | palace_local.rs and palace_local.sql (19) |
| Probation requirements, scored work samples and activation gate | palace_skills.rs and palace_skills.sql (20); EmployeeSkills.tsx |
| Selectable scene, fallback and authored instrument | WorkforceHall.tsx, public/palace/astrolabe.glb |

The React views call Rust commands; Rust validates world, state and revision, then writes SQLite. Project OS owns the project and task identities. The hall consumes roster and assignment state; selecting a station opens the same profile as the directory. There is no separate simulation database. See [execution boundaries](EXECUTION_MODEL.md) and [requirement status](IMPLEMENTATION_STATUS.md).
