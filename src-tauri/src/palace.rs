//! Director-managed worlds and their links to existing Project OS projects.
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const FIELDS: &str = "id,name,description,created_at,revision,archived,accent,profile";
const DB_ERROR: &str = "World registry unavailable.";
const CONFLICT: &str = "This world has changed. Reopen it to see its latest version.";

#[derive(Debug, Serialize, PartialEq)]
pub struct World {
    id: String,
    name: String,
    description: String,
    created_at: String,
    revision: i64,
    archived: bool,
    accent: String,
    profile: String,
}

fn world(row: &Row<'_>) -> rusqlite::Result<World> {
    Ok(World {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        created_at: row.get(3)?,
        revision: row.get(4)?,
        archived: row.get(5)?,
        accent: row.get(6)?,
        profile: row.get(7)?,
    })
}

pub fn list(conn: &Connection, archived: bool) -> Result<Vec<World>, String> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {FIELDS} FROM palace_worlds WHERE archived=?1 ORDER BY name COLLATE NOCASE,id"
        ))
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let rows = stmt.query_map([archived], world).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    rows.collect::<rusqlite::Result<_>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

fn get(conn: &Connection, id: &str) -> Result<World, String> {
    conn.query_row(
        &format!("SELECT {FIELDS} FROM palace_worlds WHERE id=?1"),
        [id],
        world,
    )
    .optional()
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?
    .ok_or_else(|| "World not found.".into())
}

fn validate_text(name: &str, description: &str) -> Result<(), String> {
    if name.is_empty()
        || name.chars().count() > 100
        || name.chars().any(char::is_control)
        || description.chars().count() > 1000
        || description.contains('\0')
    {
        return Err(
            "Enter a world name of up to 100 characters and a description of up to 1000.".into(),
        );
    }
    Ok(())
}

pub fn create(conn: &Connection, id: &str, name: &str, description: &str) -> Result<World, String> {
    let id = Uuid::parse_str(id)
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "invalid_world_id")?
        .to_string();
    let name = name.trim();
    let description = description.trim();
    validate_text(name, description)?;
    conn.execute("INSERT INTO palace_worlds(id,name,description) VALUES(?1,?2,?3) ON CONFLICT(id) DO NOTHING",
        params![id, name, description]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let matches: bool = conn.query_row("SELECT name=?2 AND description=?3 FROM palace_world_revisions WHERE world_id=?1 AND revision=1",
        params![id,name,description], |r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if !matches {
        return Err("world_request_conflict".into());
    }
    get(conn, &id)
}

#[derive(Deserialize)]
pub struct Configuration {
    name: String,
    description: String,
    accent: String,
    profile: String,
}

pub fn configure(
    conn: &Connection,
    id: &str,
    version: i64,
    config: Configuration,
) -> Result<World, String> {
    let name = config.name.trim();
    let description = config.description.trim();
    let profile = config.profile.trim();
    validate_text(name, description)?;
    if config.accent.len() != 7
        || !config.accent.starts_with('#')
        || !config.accent[1..].bytes().all(|b| b.is_ascii_hexdigit())
        || profile.chars().count() > 1000
        || profile.contains('\0')
    {
        return Err("Choose a six-digit hex colour and a profile of up to 1000 characters.".into());
    }
    let changed = conn.execute("UPDATE palace_worlds SET name=?3,description=?4,accent=?5,profile=?6,revision=revision+1
        WHERE id=?1 AND revision=?2 AND archived=0", params![id,version,name,description,config.accent.to_lowercase(),profile]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if changed == 0 {
        return Err(CONFLICT.into());
    }
    get(conn, id)
}

pub fn set_archived(
    conn: &Connection,
    id: &str,
    version: i64,
    archived: bool,
) -> Result<World, String> {
    let changed = conn.execute("UPDATE palace_worlds SET archived=?3,revision=revision+1 WHERE id=?1 AND revision=?2 AND archived<>?3",
        params![id,version,archived]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if changed == 0 {
        return Err(CONFLICT.into());
    }
    get(conn, id)
}

pub fn history(conn: &Connection, id: &str) -> Result<Vec<World>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT world_id,name,description,recorded_at,revision,archived,accent,profile
        FROM palace_world_revisions WHERE world_id=?1 ORDER BY revision DESC",
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let rows = stmt.query_map([id], world).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    rows.collect::<rusqlite::Result<_>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

#[derive(Serialize)]
pub struct ProjectLink {
    id: String,
    name: String,
    folder: Option<String>,
}

pub fn projects(conn: &Connection, id: &str, available: bool) -> Result<Vec<ProjectLink>, String> {
    let current = get(conn, id)?;
    if available && current.archived {
        return Err("Restore this world before assigning projects.".into());
    }
    let mut stmt = conn.prepare("SELECT p.id,p.name,CASE WHEN NOT ?2 THEN (SELECT path FROM project_folders f WHERE f.project_id=p.id) ELSE NULL END FROM projects p
        WHERE (NOT ?2 AND EXISTS(SELECT 1 FROM palace_world_projects l WHERE l.project_id=p.id AND l.world_id=?1)) OR (?2 AND NOT EXISTS(SELECT 1 FROM palace_world_projects l WHERE l.project_id=p.id AND l.world_id=?1) AND p.status<>'archived')
        ORDER BY p.name COLLATE NOCASE,p.id").inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let rows = stmt
        .query_map(params![id, available], |r| {
            Ok(ProjectLink {
                id: r.get(0)?,
                name: r.get(1)?,
                folder: r.get(2)?,
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    rows.collect::<rusqlite::Result<_>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

/// Employees write in the project folder and it is saved before every run, so it must not hold everything the owner has.
fn too_wide(folder: &std::path::Path, home: Option<&std::ffi::OsStr>) -> bool {
    folder.parent().is_none() || home.and_then(|h| std::path::Path::new(h).canonicalize().ok()).is_some_and(|h| h.starts_with(folder))
}

pub fn set_project_folder(conn: &Connection, world: &str, project: &str, folder: &str) -> Result<(), String> {
    let valid: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM palace_world_projects l JOIN palace_worlds w ON w.id=l.world_id JOIN projects p ON p.id=l.project_id WHERE l.world_id=?1 AND l.project_id=?2 AND w.archived=0 AND p.status<>'archived')", params![world, project], |r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if !valid { return Err("Choose a project linked to an active company.".into()); }
    let trimmed = folder.trim();
    if trimmed.is_empty() {
        conn.execute("DELETE FROM project_folders WHERE project_id=?1", [project]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    } else {
        if trimmed.len()>4096 || trimmed.contains('\0') { return Err("Enter a valid local folder path.".into()); }
        let path = std::path::Path::new(trimmed);
        if !path.is_absolute() { return Err("Enter an absolute folder path.".into()); }
        let canonical = path.canonicalize().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Folder does not exist or cannot be accessed.")?;
        if !canonical.is_dir() { return Err("The project path must be a folder.".into()); }
        if too_wide(&canonical, std::env::var_os("USERPROFILE").as_deref()) { return Err("Choose the project's own folder, not a whole drive or your user folder.".into()); }
        let stored = canonical.to_str().ok_or("Folder path cannot be represented as text.")?;
        conn.execute("INSERT INTO project_folders(project_id,path) VALUES(?1,?2) ON CONFLICT(project_id) DO UPDATE SET path=excluded.path", params![project,stored]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    }
    Ok(())
}

pub fn assign(conn: &Connection, id: &str, project: &str, attach: bool) -> Result<(), String> {
    let sql = if attach {
        "INSERT INTO palace_world_projects(world_id,project_id) SELECT w.id,p.id FROM palace_worlds w,projects p
         WHERE w.id=?1 AND w.archived=0 AND p.id=?2 AND p.status<>'archived' ON CONFLICT(world_id,project_id) DO NOTHING"
    } else {
        "DELETE FROM palace_world_projects WHERE world_id=?1 AND project_id=?2 AND EXISTS
         (SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)"
    };
    if conn
        .execute(sql, params![id, project])
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?
        != 1
    {
        return Err(
            "Project assignment has changed or this world is archived. Refresh and try again."
                .into(),
        );
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_whole_drive_or_the_user_folder_is_not_a_project() {
        let home = std::env::temp_dir().canonicalize().unwrap();
        let wide = |folder: &std::path::Path| too_wide(folder, Some(home.as_os_str()));
        assert!(wide(&home) && wide(home.parent().unwrap()) && wide(home.ancestors().last().unwrap()));
        assert!(!wide(&home.join("project")));
    }

    #[test]
    fn project_folder_requires_linked_active_company_and_valid_absolute_directory() {
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('folder-w','Folder company',''),('folder-other','Other company',''); INSERT INTO projects(id,name) VALUES('folder-p','Folder project'); INSERT INTO palace_world_projects(world_id,project_id) VALUES('folder-w','folder-p');").unwrap();
        let folder = std::env::temp_dir();
        let path = folder.to_str().unwrap();
        assert!(set_project_folder(&c,"folder-other","folder-p",path).is_err());
        assert!(set_project_folder(&c,"folder-w","folder-p","relative-folder").is_err());
        set_project_folder(&c,"folder-w","folder-p",path).unwrap();
        assert!(projects(&c,"folder-w",false).unwrap().iter().any(|p|p.id=="folder-p" && p.folder.is_some()));
        set_project_folder(&c,"folder-w","folder-p","").unwrap();
        assert!(projects(&c,"folder-w",false).unwrap().iter().any(|p|p.id=="folder-p" && p.folder.is_none()));
    }

    #[test]
    fn created_world_survives_reopen_and_retries() {
        let path = std::env::temp_dir().join(format!("palace-{}.sqlite", Uuid::new_v4()));
        let id = Uuid::new_v4().to_string();
        {
            let db = crate::db::open(&path).unwrap();
            let first = create(&db, &id, " Studio ", "Design").unwrap();
            assert_eq!(first, create(&db, &id, "Studio", "Design").unwrap());
            assert_eq!(
                create(&db, &id, "Other", "").unwrap_err(),
                "world_request_conflict"
            );
            assert!(create(&db, &Uuid::new_v4().to_string(), "  ", "").is_err());
            assert!(create(&db, "invalid", "Valid", "").is_err());
        }
        let db = crate::db::open(&path).unwrap();
        let worlds = list(&db, false).unwrap();
        assert_eq!(worlds.len(), 1);
        assert_eq!(worlds[0].id, id);
        drop(db);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn worlds_keep_separate_history_and_shared_project_assignments() {
        let db = crate::db::memory();
        let first = create(&db, &Uuid::new_v4().to_string(), "First", "").unwrap();
        let other = create(&db, &Uuid::new_v4().to_string(), "Other", "").unwrap();
        db.execute(
            "INSERT INTO projects(id,name,created_at,updated_at) VALUES('p','Host project',1,1)",
            [],
        )
        .unwrap();
        // A project can be linked independently to multiple companies.
        db.execute(
            "INSERT INTO palace_world_projects(world_id,project_id) VALUES(?1,'p')",
            [&first.id],
        ).unwrap();
        assert!(projects(&db, &other.id, false).unwrap().is_empty());
        assert_eq!(projects(&db, &other.id, true).unwrap().len(), 1);
        assert!(assign(&db, &other.id, "p", true).is_ok());
        assert!(assign(&db, &other.id, "p", true).is_err());
        let config = || Configuration {
            name: "New".into(),
            description: "Updated".into(),
            accent: "#1122AA".into(),
            profile: "Engineering".into(),
        };
        assert_eq!(
            configure(&db, &first.id, 1, config()).unwrap().accent,
            "#1122aa"
        );
        assert!(configure(&db, &first.id, 1, config()).is_err());
        assert!(set_archived(&db, &first.id, 1, true).is_err());
        set_archived(&db, &first.id, 2, true).unwrap();
        assert!(configure(&db, &first.id, 3, config()).is_err());
        assert!(assign(&db, &first.id, "p", false).is_err());
        assert_eq!(list(&db, false).unwrap().as_slice(), std::slice::from_ref(&other));
        assert_eq!(list(&db, true).unwrap().len(), 1);
        let restored = set_archived(&db, &first.id, 3, false).unwrap();
        assert_eq!(create(&db, &first.id, "First", "").unwrap(), restored);
        let snapshots = history(&db, &first.id).unwrap();
        assert_eq!(snapshots.len(), 4);
        assert!(snapshots[1].archived);
        assert_eq!(snapshots[3].name, "First");
        assert_eq!(projects(&db, &first.id, false).unwrap()[0].id, "p");
        assign(&db, &first.id, "p", false).unwrap();
        assert_eq!(projects(&db, &other.id, false).unwrap().len(), 1);
        assert!(projects(&db, &other.id, true).unwrap().is_empty());
        assert_eq!(
            projects(&db, &first.id, true).unwrap()[0].name,
            "Host project"
        );
    }
}
