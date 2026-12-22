CREATE TABLE palace_review_evidence (
    world_id TEXT NOT NULL,
    work_id TEXT NOT NULL,
    review_revision INTEGER NOT NULL,
    delivery_version INTEGER NOT NULL,
    criterion_index INTEGER NOT NULL,
    criterion TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK(outcome IN ('met','unmet')),
    evidence TEXT NOT NULL,
    PRIMARY KEY(world_id,work_id,review_revision,criterion_index),
    FOREIGN KEY(world_id,work_id,delivery_version) REFERENCES palace_deliveries(world_id,work_id,version),
    FOREIGN KEY(world_id,work_id,review_revision) REFERENCES palace_work_events(world_id,work_id,revision)
);

-- Historical deliveries have no reliable snapshot and are deliberately left NULL.
ALTER TABLE palace_deliveries ADD COLUMN work_revision INTEGER;
ALTER TABLE palace_deliveries ADD COLUMN criteria_snapshot TEXT;
CREATE TRIGGER palace_snapshot_delivery_criteria AFTER INSERT ON palace_deliveries BEGIN
    UPDATE palace_deliveries SET
        work_revision = (SELECT revision FROM palace_work WHERE world_id=NEW.world_id AND id=NEW.work_id),
        criteria_snapshot = (SELECT criteria FROM palace_work WHERE world_id=NEW.world_id AND id=NEW.work_id)
    WHERE world_id=NEW.world_id AND work_id=NEW.work_id AND version=NEW.version;
END;
