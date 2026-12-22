CREATE TABLE department_device_skills (
 world_id TEXT NOT NULL REFERENCES palace_worlds(id),
 department_id TEXT NOT NULL DEFAULT '',
 skill TEXT NOT NULL CHECK(length(skill) BETWEEN 1 AND 64),
 PRIMARY KEY(world_id,department_id,skill)
);
