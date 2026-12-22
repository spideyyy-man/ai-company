-- Versioned extension of palace_work. The parent revision also identifies a
-- palace_work_events record. Existing assignments continue without details.
CREATE TABLE palace_contract_revisions (
    world_id TEXT NOT NULL,
    work_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    title TEXT NOT NULL,
    criteria TEXT NOT NULL,
    details TEXT NOT NULL CHECK(json_valid(details) AND json_extract(details,'$.version') IS 1),
    PRIMARY KEY(world_id,work_id,revision),
    FOREIGN KEY(world_id,work_id,revision) REFERENCES palace_work_events(world_id,work_id,revision)
);
CREATE VIEW palace_current_contract AS
    SELECT r.* FROM palace_contract_revisions r
    WHERE r.revision=(SELECT max(h.revision) FROM palace_contract_revisions h
        WHERE h.world_id=r.world_id AND h.work_id=r.work_id);
CREATE VIEW palace_dependencies AS
    SELECT h.world_id,h.work_id,item.value AS required_id
    FROM palace_current_contract h, json_each(h.details,'$.dependencies') item;
