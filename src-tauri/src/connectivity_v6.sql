DROP INDEX IF EXISTS connectivity_executions_recent;
DROP INDEX IF EXISTS connectivity_executions_account;
ALTER TABLE connectivity_executions RENAME TO connectivity_executions_v5;
CREATE TABLE connectivity_executions(
 id TEXT PRIMARY KEY, world_id TEXT NOT NULL, account_id TEXT NOT NULL,
 employee_id TEXT, work_id TEXT,
 runtime TEXT NOT NULL CHECK(runtime IN ('claude_code','codex')),
 working_directory TEXT NOT NULL,
 permission_mode TEXT NOT NULL CHECK(permission_mode IN ('read_only','workspace_write')),
 status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','timed_out','cancelled','interrupted')),
 started_at INTEGER NOT NULL DEFAULT(unixepoch()), finished_at INTEGER,
 process_id INTEGER, exit_code INTEGER, output TEXT NOT NULL DEFAULT '', error TEXT,
 output_bytes INTEGER NOT NULL DEFAULT 0
);
INSERT INTO connectivity_executions(id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,started_at,finished_at,exit_code,output,error,output_bytes)
 SELECT id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,
 CASE WHEN status='running' THEN 'interrupted' ELSE status END,
 started_at,CASE WHEN status='running' THEN unixepoch() ELSE finished_at END,exit_code,output,error,length(output)
 FROM connectivity_executions_v5;
DROP TABLE connectivity_executions_v5;
CREATE INDEX connectivity_executions_recent ON connectivity_executions(world_id,started_at DESC);
CREATE INDEX connectivity_executions_account ON connectivity_executions(account_id,started_at DESC);
CREATE INDEX connectivity_executions_active ON connectivity_executions(status,started_at) WHERE status IN ('queued','running');