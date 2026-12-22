-- Manual rollback on an offline backup. Preserve snapshots for recovery.
-- Never downgrade while structured assignments are open: v7 has no execution gate.
BEGIN IMMEDIATE;
CREATE TEMP TABLE rollback_guard (n INTEGER CHECK(n=0));
INSERT OR ROLLBACK INTO rollback_guard SELECT CASE WHEN (SELECT user_version FROM pragma_user_version) != 8 THEN 1 ELSE 0 END;
INSERT OR ROLLBACK INTO rollback_guard SELECT count(*) FROM palace_current_contract c
    JOIN palace_work w ON w.world_id=c.world_id AND w.id=c.work_id
    WHERE w.state NOT IN ('accepted','cancelled');
DROP TABLE rollback_guard;
DROP VIEW palace_dependencies;
DROP VIEW palace_current_contract;
ALTER TABLE palace_contract_revisions RENAME TO palace_contract_revisions_v8_backup;
PRAGMA user_version=7;
COMMIT;
