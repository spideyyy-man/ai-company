CREATE UNIQUE INDEX provider_accounts_world_account_idx ON provider_accounts(world_id,id);
CREATE TABLE employee_account_grants(
 world_id TEXT NOT NULL, employee_id TEXT NOT NULL, account_id TEXT NOT NULL,
 can_use INTEGER NOT NULL DEFAULT 1 CHECK(can_use IN (0,1)),
 is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(world_id,employee_id,account_id),
 FOREIGN KEY(world_id,employee_id) REFERENCES palace_employees(world_id,id) ON DELETE CASCADE,
 FOREIGN KEY(world_id,account_id) REFERENCES provider_accounts(world_id,id) ON DELETE CASCADE,
 CHECK(is_default=0 OR can_use=1)
);
CREATE UNIQUE INDEX employee_account_one_default ON employee_account_grants(world_id,employee_id) WHERE is_default=1;
CREATE INDEX employee_account_grants_account ON employee_account_grants(world_id,account_id);
CREATE TABLE connectivity_executions(
 id TEXT PRIMARY KEY, world_id TEXT NOT NULL, account_id TEXT NOT NULL,
 employee_id TEXT, work_id TEXT,
 runtime TEXT NOT NULL CHECK(runtime IN ('claude_code','codex')),
 working_directory TEXT NOT NULL,
 permission_mode TEXT NOT NULL CHECK(permission_mode IN ('read_only','workspace_write')),
 status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','timed_out')),
 started_at INTEGER NOT NULL DEFAULT(unixepoch()), finished_at INTEGER,
 exit_code INTEGER, output TEXT NOT NULL DEFAULT '', error TEXT
);
CREATE INDEX connectivity_executions_recent ON connectivity_executions(world_id,started_at DESC);
CREATE INDEX connectivity_executions_account ON connectivity_executions(account_id,started_at DESC);
