CREATE TABLE department_heads (
 world_id TEXT NOT NULL REFERENCES palace_worlds(id),
 department_id TEXT NOT NULL,
 employee_id TEXT NOT NULL,
 PRIMARY KEY(world_id,department_id)
);
