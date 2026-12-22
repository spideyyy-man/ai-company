CREATE TABLE operating_instructions (
 world_id TEXT NOT NULL REFERENCES palace_worlds(id),
 department_id TEXT NOT NULL DEFAULT '',
 instructions TEXT NOT NULL DEFAULT '',
 skill_text TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY(world_id,department_id)
);
