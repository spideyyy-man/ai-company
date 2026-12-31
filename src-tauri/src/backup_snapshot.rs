//! Consistent SQLite snapshots. Callers must select a new destination explicitly.
use rusqlite::{backup::Backup, Connection, OpenFlags};
use std::{fs, path::Path, time::Duration};

fn verified_source(path: &Path) -> Result<Connection, String> {
    let c = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cannot open the selected backup.".to_string())?;
    let app: i64 = c.query_row("PRAGMA application_id", [], |r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cannot identify the backup.")?;
    let version: i64 = c.query_row("PRAGMA user_version", [], |r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cannot read the backup version.")?;
    if app != 1095320399 || !(1..=18).contains(&version) { return Err("This is not a supported AI Company backup.".into()); }
    let check: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cannot verify backup integrity.")?;
    if check != "ok" { return Err("Backup integrity check failed.".into()); }
    Ok(c)
}

#[tauri::command]
pub(crate) fn database_backup(destination: String, db: tauri::State<'_, crate::Db>) -> Result<(), String> {
    let path = Path::new(destination.trim());
    if !path.is_absolute() { return Err("Enter an absolute destination file path.".into()); }
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.".to_string())?;
    snapshot(&conn, path)
}

#[tauri::command]
pub(crate) fn database_recover_copy(source: String, destination: String) -> Result<(), String> {
    let source = Path::new(source.trim());
    let destination = Path::new(destination.trim());
    if !source.is_absolute() || !destination.is_absolute() { return Err("Enter absolute file paths.".into()); }
    let conn = verified_source(source)?;
    snapshot(&conn, destination)
}

// MoveFileW fails when the destination already exists. Unlike std::fs::rename,
// it does not request replacement of an existing destination on Windows.
#[cfg(windows)]
fn publish(source: &Path, destination: &Path) -> std::io::Result<()> {
    use std::{os::windows::ffi::OsStrExt, iter::once};
    #[link(name = "kernel32")]
    unsafe extern "system" { fn MoveFileW(existing: *const u16, new: *const u16) -> i32; }
    let from: Vec<u16> = source.as_os_str().encode_wide().chain(once(0)).collect();
    let to: Vec<u16> = destination.as_os_str().encode_wide().chain(once(0)).collect();
    // Paths are nul-terminated and remain alive for the duration of this call.
    if unsafe { MoveFileW(from.as_ptr(), to.as_ptr()) } == 0 {
        Err(std::io::Error::last_os_error())
    } else { Ok(()) }
}

#[cfg(not(windows))]
fn publish(source: &Path, destination: &Path) -> std::io::Result<()> {
    fs::hard_link(source, destination)
}

/// Copy a live database, including committed WAL changes, and validate the copy.
/// The destination must not already exist. Failed attempts remove only their own
/// randomly named temporary file, never an existing destination.
pub fn snapshot(source: &Connection, destination: &Path) -> Result<(), String> {
    let parent = destination.parent().ok_or("Destination has no parent directory")?;
    let temporary = parent.join(format!(".ai-company-backup-{}.tmp", uuid::Uuid::new_v4()));
    let mut created = false;
    let result = (|| -> Result<(), String> {
        let file = fs::OpenOptions::new().write(true).create_new(true).open(&temporary)
            .map_err(|e| format!("Cannot create temporary backup: {e}"))?;
        created = true;
        drop(file);
        {
            let mut target = Connection::open_with_flags(&temporary, OpenFlags::SQLITE_OPEN_READ_WRITE)
                .map_err(|e| format!("Cannot open temporary backup: {e}"))?;
            let backup = Backup::new(source, &mut target).map_err(|e| format!("Cannot start backup: {e}"))?;
            backup.run_to_completion(128, Duration::from_millis(10), None)
                .map_err(|e| format!("Backup failed: {e}"))?;
        }
        let check = Connection::open_with_flags(&temporary, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| format!("Cannot inspect backup: {e}"))?;
        let integrity: String = check.query_row("PRAGMA integrity_check", [], |r| r.get(0))
            .map_err(|e| format!("Cannot verify backup integrity: {e}"))?;
        if integrity != "ok" { return Err(format!("Backup integrity check failed: {integrity}")); }
        drop(check);
        publish(&temporary, destination).map_err(|e| format!("Cannot publish backup to new destination: {e}"))?;
        Ok(())
    })();
    if created { let _ = fs::remove_file(&temporary); }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recovery_accepts_supported_app_database_and_rejects_other_or_future_files() {
        let dir = std::env::temp_dir().join(format!("ai-company-recovery-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let src = dir.join("source.sqlite");
        let conn = Connection::open(&src).unwrap();
        conn.execute_batch("PRAGMA application_id=1095320399; PRAGMA user_version=12; CREATE TABLE sample(v TEXT); INSERT INTO sample VALUES('ok');").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=13;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=14;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=15;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=16;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=17;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=18;").unwrap();
        assert!(verified_source(&src).is_ok());
        conn.execute_batch("PRAGMA user_version=19;").unwrap();
        assert!(verified_source(&src).is_err());
        conn.execute_batch("PRAGMA application_id=0; PRAGMA user_version=12;").unwrap();
        assert!(verified_source(&src).is_err());
        assert!(verified_source(&dir.join("missing.sqlite")).is_err());
        drop(conn);
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn recovery_copy_preserves_data_and_never_replaces_source_or_existing_destination() {
        let dir = std::env::temp_dir().join(format!("ai-company-recovery-copy-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let source = dir.join("source.sqlite");
        let output = dir.join("recovered.sqlite");
        let db = Connection::open(&source).unwrap();
        db.execute_batch("PRAGMA application_id=1095320399; PRAGMA user_version=12; CREATE TABLE sample(v TEXT); INSERT INTO sample VALUES('saved');").unwrap();
        drop(db);
        let validated = verified_source(&source).unwrap();
        snapshot(&validated, &output).unwrap();
        assert!(snapshot(&validated, &output).is_err());
        assert!(snapshot(&validated, &source).is_err());
        drop(validated);
        let copy = verified_source(&output).unwrap();
        assert_eq!(copy.query_row("SELECT v FROM sample", [], |r| r.get::<_, String>(0)).unwrap(), "saved");
        drop(copy);
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn copies_committed_wal_and_refuses_existing_destination() {
        let dir = std::env::temp_dir().join(format!("ai-company-backup-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let source_path = dir.join("source.sqlite");
        let destination = dir.join("backup.sqlite");
        let source = Connection::open(&source_path).unwrap();
        source.execute_batch("PRAGMA journal_mode=WAL; CREATE TABLE sample(v TEXT); INSERT INTO sample VALUES('committed');").unwrap();
        snapshot(&source, &destination).unwrap();
        let restored = Connection::open(&destination).unwrap();
        assert_eq!(restored.query_row("SELECT v FROM sample", [], |r| r.get::<_, String>(0)).unwrap(), "committed");
        assert!(snapshot(&source, &destination).is_err());
        assert_eq!(restored.query_row("SELECT count(*) FROM sample", [], |r| r.get::<_, i64>(0)).unwrap(), 1);
        drop(restored); drop(source);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn failure_does_not_leave_temporary_file_or_replace_directory() {
        let dir = std::env::temp_dir().join(format!("ai-company-backup-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let destination = dir.join("existing-directory");
        fs::create_dir(&destination).unwrap();
        let source = Connection::open_in_memory().unwrap();
        source.execute_batch("CREATE TABLE sample(v TEXT);").unwrap();
        assert!(snapshot(&source, &destination).is_err());
        assert!(destination.is_dir());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
