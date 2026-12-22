CREATE TABLE employee_memory(
 id TEXT PRIMARY KEY,
 world_id TEXT NOT NULL,
 employee_id TEXT NOT NULL,
 scope TEXT NOT NULL CHECK(scope IN ('employee','project','work')),
 project_id TEXT,
 work_id TEXT,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 120),
 content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 16000),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 FOREIGN KEY(world_id,employee_id) REFERENCES palace_employees(world_id,id) ON DELETE CASCADE,
 CHECK((scope='employee' AND project_id IS NULL AND work_id IS NULL)
    OR (scope='project' AND project_id IS NOT NULL AND work_id IS NULL)
    OR (scope='work' AND work_id IS NOT NULL))
);
CREATE INDEX employee_memory_lookup ON employee_memory(world_id,employee_id,status,scope,project_id,work_id);
