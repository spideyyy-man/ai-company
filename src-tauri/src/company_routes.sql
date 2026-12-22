CREATE TABLE company_stages (
    world_id TEXT NOT NULL, work_id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 8),
    department_id TEXT NOT NULL, owner TEXT NOT NULL, title TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('waiting','current','done')),
    delivery_version INTEGER, review_note TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(world_id,work_id,position), UNIQUE(world_id,work_id,department_id),
    FOREIGN KEY(world_id,work_id) REFERENCES palace_work(world_id,id),
    FOREIGN KEY(world_id,owner) REFERENCES palace_employees(world_id,id),
    FOREIGN KEY(world_id,department_id) REFERENCES palace_departments(world_id,id)
);
CREATE UNIQUE INDEX company_stages_current ON company_stages(world_id,work_id) WHERE state='current';
PRAGMA user_version=2;
