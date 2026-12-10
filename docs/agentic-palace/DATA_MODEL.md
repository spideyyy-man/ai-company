# DATA MODEL

Migration 14 appends palace_worlds after the working tree's V13 indexes. One row represents one Director-created organisation. A UUID identifies it across renames and restarts. Creation time uses SQLite UTC. Name and description are validated. The request UUID is also an idempotency key. Reusing it with other content yields a conflict. This initial table has no foreign keys to host projects. Department and project relationships belong to later slices.

## Registry migration 15

Existing worlds keep their IDs and receive an active lifecycle state, version 1, a default gate colour and an empty organisation profile. The migration records each original configuration with its original creation time. Each successful edit, archive or restore writes a new snapshot in the same SQLite statement. Updates check the version displayed to the Director, so a stale form cannot replace a newer configuration. Archived worlds are read-only until restored.

Project OS continues to own the project records. The palace_world_projects table gives a host project at most one current world assignment. Existing projects begin unassigned. The Director can assign an available project or release it from its current active world. Archiving keeps the links. A host project deletion removes only its link through a foreign key. World project lists and configuration histories are keyed by world ID. These Director commands cover registry records and assignments. Future employee runtimes need their own identity and authorisation checks.

## Workforce and work (migrations 16–19)

16 adds world-scoped departments and permanent employee IDs with revision snapshots. 17 links Palace assignments to canonical host work and stores versioned deliveries and work events. 18 records employee operating policy and history, including manager and report permission. 19 adds local model selection and history, artifact adapter provenance and a durable local run ledger. Existing world and project IDs are retained. Startup migration and backup remain owned by the host.

## Migration 20: probation evidence

Each skill check has a rubric, pass mark and required/optional status. Attempts record score, evidence, UTC time and a foreign key to the employee revision. Withdrawal keeps existing evidence. Existing employees receive no retroactive requirements.
