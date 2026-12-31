use rusqlite::{Connection, Result};
fn init(mut c: Connection) -> Result<Connection> {
    c.busy_timeout(std::time::Duration::from_secs(5))?;
    c.execute_batch("PRAGMA foreign_keys=ON;")?;
    let tx = c.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
    let ver: i64 = tx.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    if ver == 0 {
        for sql in [
            include_str!("base.sql"),
            include_str!("palace_worlds.sql"),
            include_str!("palace_registry.sql"),
            include_str!("palace_workforce.sql"),
            include_str!("palace_work.sql"),
            include_str!("palace_policy.sql"),
            include_str!("palace_local.sql"),
            include_str!("palace_skills.sql"),
            include_str!("company.sql"),
        ] {
            tx.execute_batch(sql)?
        }
        tx.execute_batch("PRAGMA application_id=1095320399;PRAGMA user_version=1;")?
    } else if !(1..=18).contains(&ver)
        || tx.query_row("PRAGMA application_id", [], |r| r.get::<_, i64>(0))? != 1095320399
    {
        return Err(rusqlite::Error::InvalidQuery);
    };
    if ver < 2 {
        tx.execute_batch(include_str!("company_routes.sql"))?
    }
    if ver < 3 {
        tx.execute_batch(include_str!("connectivity.sql"))?;
        tx.execute_batch("PRAGMA user_version=3;")?
    }
    if ver < 4 {
        tx.execute_batch(include_str!("connectivity_v4.sql"))?;
        tx.execute_batch("PRAGMA user_version=4;")?
    }
    if ver < 5 {
        tx.execute_batch(include_str!("connectivity_v5.sql"))?;
        tx.execute_batch("PRAGMA user_version=5;")?
    }
    if ver < 6 {
        tx.execute_batch(include_str!("connectivity_v6.sql"))?;
        tx.execute_batch("PRAGMA user_version=6;")?
    }
    if ver < 7 {
        tx.execute_batch(include_str!("company_project_scope.sql"))?;
        tx.execute_batch("PRAGMA user_version=7;")?;
    }
    if ver < 8 {
        tx.execute_batch(include_str!("assignment_v8.sql"))?;
        let restore: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='palace_contract_revisions_v8_backup')",[],|r|r.get(0))?;
        if restore {
            tx.execute_batch("INSERT INTO palace_contract_revisions SELECT * FROM palace_contract_revisions_v8_backup;
                 DROP TABLE palace_contract_revisions_v8_backup;")?;
        }
        tx.execute_batch("PRAGMA user_version=8;")?;
    }
    if ver < 9 {
        tx.execute_batch(include_str!("company_project_v9.sql"))?;
        tx.execute_batch("PRAGMA user_version=9;")?;
    }
    if ver < 10 {
        tx.execute_batch(include_str!("project_folder.sql"))?;
        tx.execute_batch("PRAGMA user_version=10;")?;
    }
    if ver < 11 {
        tx.execute_batch(include_str!("operating_instructions.sql"))?;
        tx.execute_batch("PRAGMA user_version=11;")?;
    }
    if ver < 12 {
        tx.execute_batch(include_str!("execution_context_v12.sql"))?;
        tx.execute_batch("PRAGMA user_version=12;")?;
    }
    if ver < 13 {
        tx.execute_batch("ALTER TABLE connectivity_executions ADD COLUMN output_truncated INTEGER CHECK(output_truncated IN (0,1)); ALTER TABLE connectivity_executions ADD COLUMN error_truncated INTEGER CHECK(error_truncated IN (0,1)); PRAGMA user_version=13;")?;
    }
    if ver < 14 {
        tx.execute_batch(include_str!("criterion_evidence_v14.sql"))?;
        tx.execute_batch("PRAGMA user_version=14;")?;
    }
    if ver < 15 {
        tx.execute_batch(include_str!("department_device_skills_v15.sql"))?;
        tx.execute_batch("PRAGMA user_version=15;")?;
    }
    if ver < 16 {
        tx.execute_batch(include_str!("department_heads_v16.sql"))?;
        tx.execute_batch("PRAGMA user_version=16;")?;
    }
    if ver < 17 {
        // Gemini joins the agents. Loosening a CHECK needs no table rebuild: this is SQLite's documented schema edit.
        tx.execute_batch("PRAGMA writable_schema=ON;
            UPDATE sqlite_master SET sql=replace(replace(sql,'''claude_code'',''codex'')','''claude_code'',''codex'',''gemini'')'),'''claude_config_dir'',''codex_home'')','''claude_config_dir'',''codex_home'',''gemini_home'')')
             WHERE type='table' AND name IN ('cli_environments','connectivity_executions');
            PRAGMA writable_schema=RESET;
            PRAGMA user_version=17;")?;
    }
    if ver < 18 {
        // What a run changed (saved states of the folder), the conversation it can go on with, and what it used.
        tx.execute_batch("ALTER TABLE connectivity_executions ADD COLUMN session_id TEXT;
            ALTER TABLE connectivity_executions ADD COLUMN before_state TEXT;
            ALTER TABLE connectivity_executions ADD COLUMN after_state TEXT;
            ALTER TABLE connectivity_executions ADD COLUMN undone INTEGER NOT NULL DEFAULT 0 CHECK(undone IN (0,1));
            ALTER TABLE connectivity_executions ADD COLUMN checkpoint_note TEXT;
            ALTER TABLE connectivity_executions ADD COLUMN cost_usd REAL;
            ALTER TABLE connectivity_executions ADD COLUMN input_tokens INTEGER;
            ALTER TABLE connectivity_executions ADD COLUMN output_tokens INTEGER;
            CREATE INDEX connectivity_executions_session ON connectivity_executions(session_id) WHERE session_id IS NOT NULL;
            PRAGMA user_version=18;")?;
    }
    tx.commit()?;
    Ok(c)
}
pub fn open(p: &std::path::Path) -> Result<Connection> {
    init(Connection::open(p)?)
}
#[cfg(test)]
pub fn memory() -> Connection {
    init(Connection::open_in_memory().unwrap()).unwrap()
}

// Tests construct a historical v9 database only when the newer tables are empty.
// Production downgrade guards remain untouched.
#[cfg(test)]
pub fn empty_features_to_v9(c: &Connection) {
    for table in ["palace_review_evidence", "execution_assignment_context", "operating_instructions", "project_folders", "department_device_skills", "department_heads"] {
        let count: i64 = c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r.get(0)).unwrap();
        assert_eq!(count, 0, "historical fixture must not discard data");
    }
    c.execute_batch("DROP INDEX connectivity_executions_session; ALTER TABLE connectivity_executions DROP COLUMN session_id; ALTER TABLE connectivity_executions DROP COLUMN before_state; ALTER TABLE connectivity_executions DROP COLUMN after_state; ALTER TABLE connectivity_executions DROP COLUMN undone; ALTER TABLE connectivity_executions DROP COLUMN checkpoint_note; ALTER TABLE connectivity_executions DROP COLUMN cost_usd; ALTER TABLE connectivity_executions DROP COLUMN input_tokens; ALTER TABLE connectivity_executions DROP COLUMN output_tokens; DROP TABLE department_heads; DROP TABLE department_device_skills; DROP TRIGGER palace_snapshot_delivery_criteria; DROP TABLE palace_review_evidence; ALTER TABLE palace_deliveries DROP COLUMN work_revision; ALTER TABLE palace_deliveries DROP COLUMN criteria_snapshot; ALTER TABLE connectivity_executions DROP COLUMN output_truncated; ALTER TABLE connectivity_executions DROP COLUMN error_truncated; DROP TABLE execution_assignment_context; DROP TABLE operating_instructions; DROP TABLE project_folders; PRAGMA user_version=9;").unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gemini_is_an_allowed_agent_after_upgrade() {
        // Opened twice: the upgraded database must open again on the next launch.
        let c = init(memory()).unwrap();
        c.execute_batch("INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status) VALUES('g','w','a','gemini','.','read_only','succeeded')").unwrap();
        assert!(c.execute_batch("INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status) VALUES('x','w','a','other','.','read_only','succeeded')").is_err());
        let sql: String = c.query_row("SELECT sql FROM sqlite_master WHERE name='cli_environments'", [], |r| r.get(0)).unwrap();
        assert!(sql.contains("'codex','gemini')") && sql.contains("'codex_home','gemini_home')"));
        assert_eq!(c.query_row("PRAGMA integrity_check", [], |r| r.get::<_,String>(0)).unwrap(), "ok");
    }

    #[test]
    fn version_twelve_runs_keep_unknown_capture_status_on_upgrade() {
        let c = memory();
        c.execute_batch("INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status,output) VALUES('old','w','a','codex','.','read_only','succeeded','ordinary [stdout truncated at 512 KiB]'); DROP INDEX connectivity_executions_session; ALTER TABLE connectivity_executions DROP COLUMN session_id; ALTER TABLE connectivity_executions DROP COLUMN before_state; ALTER TABLE connectivity_executions DROP COLUMN after_state; ALTER TABLE connectivity_executions DROP COLUMN undone; ALTER TABLE connectivity_executions DROP COLUMN checkpoint_note; ALTER TABLE connectivity_executions DROP COLUMN cost_usd; ALTER TABLE connectivity_executions DROP COLUMN input_tokens; ALTER TABLE connectivity_executions DROP COLUMN output_tokens; DROP TABLE department_heads; DROP TABLE department_device_skills; DROP TRIGGER palace_snapshot_delivery_criteria; DROP TABLE palace_review_evidence; ALTER TABLE palace_deliveries DROP COLUMN work_revision; ALTER TABLE palace_deliveries DROP COLUMN criteria_snapshot; ALTER TABLE connectivity_executions DROP COLUMN output_truncated; ALTER TABLE connectivity_executions DROP COLUMN error_truncated; PRAGMA user_version=12;").unwrap();
        let c = init(c).unwrap();
        let (output, out_flag, err_flag): (String, Option<bool>, Option<bool>) = c.query_row("SELECT output, output_truncated, error_truncated FROM connectivity_executions WHERE id='old'", [], |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?))).unwrap();
        assert_eq!(output, "ordinary [stdout truncated at 512 KiB]");
        assert_eq!((out_flag, err_flag), (None, None));
    }

    #[test]
    fn v8_project_links_and_areas_survive_upgrade_and_reopen() {
        let c = memory();
        assert!(c.execute_batch(include_str!("company_project_v9_down.sql")).is_err());
        assert_eq!(c.query_row("PRAGMA user_version", [], |r| r.get::<_,i64>(0)).unwrap(), 18);
        empty_features_to_v9(&c);
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','First',''),('z','Second','');
            INSERT INTO projects(id,name) VALUES('p','Project');
            INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Frontend'),('z','d','QA');
            INSERT INTO palace_world_projects(world_id,project_id) VALUES('w','p');
            INSERT INTO company_areas(world_id,project_id,department_id,mandate,skill,revision) VALUES('w','p','d','Original mandate','',3);").unwrap();
        c.execute_batch(include_str!("company_project_v9_down.sql")).unwrap();
        let path = std::env::temp_dir().join(format!("shared-upgrade-{}.sqlite", uuid::Uuid::new_v4()));
        c.execute("VACUUM INTO ?1", [path.to_str().unwrap()]).unwrap();
        drop(c);
        {
            let upgraded = open(&path).unwrap();
            assert_eq!(upgraded.query_row("SELECT mandate,revision FROM company_areas WHERE world_id='w' AND project_id='p'", [], |r| Ok((r.get::<_,String>(0)?,r.get::<_,i64>(1)?))).unwrap(), ("Original mandate".into(),3));
            upgraded.execute_batch("INSERT INTO palace_world_projects(world_id,project_id) VALUES('z','p'); INSERT INTO company_areas(world_id,project_id,department_id,mandate,skill,revision) VALUES('z','p','d','Second mandate','',1);").unwrap();
            assert!(upgraded.execute_batch(include_str!("company_project_v9_down.sql")).is_err());
        }
        {
            let reopened = open(&path).unwrap();
            assert_eq!(reopened.query_row("SELECT count(*) FROM palace_world_projects WHERE project_id='p'",[],|r|r.get::<_,i64>(0)).unwrap(),2);
            assert!(reopened.prepare("PRAGMA foreign_key_check").unwrap().query([]).unwrap().next().unwrap().is_none());
        }
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn project_scope_backfills_attributable_records_and_preserves_ambiguous_projects() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch(
            "PRAGMA foreign_keys=ON;
             CREATE TABLE palace_worlds(id TEXT PRIMARY KEY);
             CREATE TABLE projects(id TEXT PRIMARY KEY);
             CREATE TABLE palace_world_projects(project_id TEXT PRIMARY KEY, world_id TEXT NOT NULL);
             CREATE TABLE palace_work(project_id TEXT NOT NULL, world_id TEXT NOT NULL);
             CREATE TABLE company_areas(project_id TEXT NOT NULL, world_id TEXT NOT NULL);
             INSERT INTO palace_worlds VALUES('a'),('b');
             INSERT INTO projects VALUES('linked'),('detached'),('ambiguous'),('unknown');
             INSERT INTO palace_world_projects VALUES('linked','a');
             INSERT INTO palace_work VALUES('linked','b'),('detached','b'),('ambiguous','a');
             INSERT INTO company_areas VALUES('detached','b'),('ambiguous','b');",
        ).unwrap();
        db.execute_batch(include_str!("company_project_scope.sql")).unwrap();
        let owner = |id| db.query_row(
            "SELECT company_owner FROM projects WHERE id=?1",
            [id], |row| row.get::<_, Option<String>>(0),
        ).unwrap();
        assert_eq!(owner("linked").as_deref(), Some("a"));
        assert_eq!(owner("detached").as_deref(), Some("b"));
        assert_eq!(owner("ambiguous"), None);
        assert_eq!(owner("unknown"), None);
    }
}
