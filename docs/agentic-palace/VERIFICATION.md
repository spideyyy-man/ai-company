# Palace delivery and acceptance

**Scope:** interactive Project OS desktop, SQLite migrations 14–20, one real task type (project brief), an optional on-device text model and one workforce hall. Nothing here certifies the entire master brief.

| Area | Evidence | Remaining acceptance |
|---|---|---|
| Hiring and offboarding | Three fixture employees; probation, activation with evidence, retirement with active work and handoff. History survives. | Independent skill certification, promotion and transfer policies. |
| Employee configuration | Role, mission, instructions, department, capacity, manager, report permission, model and version limits persist. Reporting cycles rejected. | Scoped memory, richer tool grants, automated capability checks and separation of Director and manager authority. |
| Orchestration | Canonical host task, one owner, optional contributor, artifact versions, review and handoff. | More real job types, dependency scheduling, cancellation and manager delegation. |
| Model execution | Real local Qwen completed a fixture brief; latest inspected run stored project-snapshot and ollama artifacts and reached accepted state. | No external runtime acceptance, hostile-local-service isolation, or general agent execution certification. |
| Data and recovery | Earlier snapshot-only desktop run passed archive, restart and restore. The v20 Rust suite additionally checked fresh scores, stale submissions, thresholds, cross-world access, withdrawal, read-only states and preserved evidence. Unit coverage includes capacity races/retries, stale writes and task rollback. | Interrupted-run recovery under sustained load; independent restore drills. |
| Visual design | One authored brass instrument, stage, arches and employee stations. GLB checked in Blender (10,296 triangles). | More rooms, art direction across rooms, animation, readability at scale and an artist/playtester review. |
| Accessibility and performance | Station buttons provide a path to the same employee inspector. Demand rendering, capped pixel density. | Screen-reader walkthrough, target GPU traces, longer frame/power runs and responsive layout study. |

### Verification record

- Current full frontend suite: **66 passed**, including three hiring-template and role-coverage checks. Current Rust suite: **144 passed, 6 ignored**. Ignored cases are not treated as passing.
- The desktop fixture uses a fresh SQL database, separate WebView and Claude profiles, and disables host automatic activity. No real employee or project was retired by the test.
- Previous local-model run reached accepted work, then the scene-readiness assertion timed out. The renderer counter was moved after the screen draw. Reset now preserves the existing canvas. A graphics-loss test exercises the actual station buttons.
- The earlier timing sample (median 16.7 ms, p95 16.8 ms, 88 draws and 27,058 triangles) measured browser callback intervals during one orbit. It is not GPU frame time, idle power or a sustained frame-rate guarantee.
- Open release gate: see latest result below. The original host desktop suite is separate from Palace acceptance. No 9/10 overall score is warranted.

### Provisional assessment

Scale: 5 = one usable path, 7 = real integrated workflow with important gaps, 9 = broad stress, recovery, accessibility and independent human acceptance. These are engineering judgments. Lifecycle **8/10**; configuration **7/10**; delegation **7/10**; model integration **7/10**; data integrity **8/10**; defensive boundaries **7/10** for the report tool alone; usability **6/10**; visual finish **5/10**. Hardware performance and accessibility conformance are unscored pending measurement.

### Latest results

The isolated production hall component rendered eight occupied stations on its first page (110 draw calls, 43,414 triangles). Pagination, selection, retirement exclusion, resetting the same canvas, and opening a profile after forced WebGL loss passed in a browser fixture with synthetic employees. An in-memory upgrade of a read-only copy of the v19 desktop fixture to v20 preserved every column for the world, three employees, assignment, two deliveries and model run. Integrity and foreign keys passed.


### Reproduction and changed files

| Check | Command from Project OS root |
|---|---|
| Frontend | `npm test` and `npm run build` |
| Backend and database | `cargo test --offline --manifest-path src-tauri/Cargo.toml` |
| Desktop | `npm run tauri -- build --debug --no-bundle`, then `node e2e/palace-worlds.mjs` with PALACE_E2E_MODEL set to the installed model tag |
| Host screens | Run `e2e/run.mjs` with E2E_EXE set to the debug binary in a disposable working folder |

The v20 increment adds src-tauri/src/palace_skills.sql and palace_skills.rs and registers the migration and commands in db.rs and main.rs. workforce.rs now checks the current required assessments inside the activation transaction. EmployeeSkills.tsx and Workforce.tsx provide the forms; WorkforceHall.tsx contains the render-counter and fallback repairs. The full cross-feature desktop journey is e2e/palace-worlds.mjs. Earlier workforce and work migrations are described in [the data model](DATA_MODEL.md). [Director's guide](DIRECTORS_GUIDE.md) describes using the checks and transferring work.


### Desktop result, 4 December

The v20 disposable desktop database showed a restored Product studio (revision 4, not archived), the accepted assignment, a completed on-device Qwen run, and both its project snapshot and model delivery. Required work-sample threshold: 80; recorded review score: 88. The desktop journey restores the world only after graphics recovery and after relaunch. This establishes persistence even though the old console process is no longer available. The screenshot is from that actual desktop run.

The prior host regression recorded 11 passing steps out of 25. The first failure was Escape after restoring a folder in the Projects inbox. The bulk action disabled its own button and could remove the focused row. The inbox now moves focus to its persistent filter before applying the change. Subsequent timeouts in the same old run are not independent proof that those features are broken.

The hiring form now provides three editable role proposals and shows matching titles and recorded assignment capacity within the selected department. This is an exact normalized title comparison; it does not infer whether two differently titled employees share skills or automatically assign work. Automated role selection, independent skill testing and a multi-room game-quality world remain open.

Host regression rerun: all 25 of 25 real desktop steps passed after the inbox focus fix, including restore, Escape dismissal, subsequent navigation and restart.
