-- Older runs remain without a snapshot. Never infer their assignment revision.
CREATE TABLE execution_assignment_context (
 execution_id TEXT PRIMARY KEY REFERENCES connectivity_executions(id) ON DELETE CASCADE,
 world_id TEXT NOT NULL,
 work_id TEXT NOT NULL,
 project_id TEXT NOT NULL,
 work_revision INTEGER NOT NULL,
 title TEXT NOT NULL,
 criteria TEXT NOT NULL
);
CREATE INDEX execution_assignment_context_work ON execution_assignment_context(world_id,work_id);
