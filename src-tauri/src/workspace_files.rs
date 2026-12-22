//! Read-only project directory browsing. This is not an OS sandbox.
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::path::{Component, Path, PathBuf};

#[derive(Serialize)]
pub struct WorkspaceEntry {
    pub name: String,
    pub kind: &'static str,
}

// Windows junctions and other reparse points are not always reported as symbolic
// links. Reject all reparse points until traversal is performed through handles.
fn is_link_or_reparse(metadata: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        metadata.file_type().is_symlink() || metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
    }
    #[cfg(not(windows))]
    {
        metadata.file_type().is_symlink()
    }
}

fn resolve_directory(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let root = root.canonicalize().map_err(|_| "Project folder is unavailable.")?;
    if !root.is_dir() { return Err("Project folder is unavailable.".into()); }
    let mut path = root.clone();
    for part in Path::new(relative).components() {
        match part {
            Component::Normal(name) => {
                path.push(name);
                let metadata = std::fs::symlink_metadata(&path).map_err(|_| "Folder is unavailable.")?;
                if is_link_or_reparse(&metadata) { return Err("Linked folders cannot be browsed.".into()); }
                let canonical = path.canonicalize().map_err(|_| "Folder is unavailable.")?;
                if !canonical.starts_with(&root) { return Err("Folder is outside the project.".into()); }
                path = canonical;
            }
            Component::CurDir => {},
            _ => return Err("Choose a folder inside the project.".into()),
        }
    }
    if !path.is_dir() { return Err("Choose a folder inside the project.".into()); }
    Ok(path)
}

pub fn list(conn: &Connection, world: &str, project: &str, relative: &str) -> Result<Vec<WorkspaceEntry>, String> {
    let folder: Option<String> = conn.query_row(
        "SELECT f.path FROM project_folders f JOIN palace_world_projects l ON l.project_id=f.project_id JOIN palace_worlds w ON w.id=l.world_id WHERE l.world_id=?1 AND l.project_id=?2 AND w.archived=0",
        params![world, project], |row| row.get(0),
    ).optional().map_err(|_| "Project access could not be checked.")?;
    let folder = folder.ok_or("Connect an active company and project folder first.")?;
    let path = resolve_directory(Path::new(&folder), relative)?;
    let mut entries = Vec::new();
    for item in std::fs::read_dir(path).map_err(|_| "Unable to read the folder.")? {
        let item = item.map_err(|_| "Unable to read the folder.")?;
        let metadata = std::fs::symlink_metadata(item.path()).map_err(|_| "Unable to read a folder entry.")?;
        if is_link_or_reparse(&metadata) { continue; }
        let ty = metadata.file_type();
        let Some(name) = item.file_name().to_str().map(str::to_owned) else { continue };
        let kind = if ty.is_dir() { "folder" } else if ty.is_file() { "file" } else { continue };
        entries.push(WorkspaceEntry { name, kind });
        if entries.len() > 1000 { return Err("This folder has more than 1000 entries. Choose a smaller folder.".into()); }
    }
    entries.sort_by(|a,b| a.kind.cmp(b.kind).reverse().then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_escape_and_absolute_paths() {
        let temp = std::env::temp_dir().join(format!("workspace-path-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&temp).unwrap();
        std::fs::create_dir(temp.join("inside")).unwrap();
        assert!(resolve_directory(&temp, "inside").is_ok());
        assert!(resolve_directory(&temp, "../outside").is_err());
        assert!(resolve_directory(&temp, temp.to_str().unwrap()).is_err());
        std::fs::remove_dir_all(temp).unwrap();
    }

    #[test]
    fn listing_requires_an_active_linked_company() {
        let temp = std::env::temp_dir().join(format!("workspace-list-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&temp).unwrap();
        std::fs::write(temp.join("visible.txt"), b"fixture").unwrap();
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('view-a','A',''),('view-b','B',''); INSERT INTO projects(id,name) VALUES('view-p','P'); INSERT INTO palace_world_projects(world_id,project_id) VALUES('view-a','view-p');").unwrap();
        c.execute("INSERT INTO project_folders(project_id,path) VALUES(?1,?2)", params!["view-p", temp.to_str().unwrap()]).unwrap();
        assert!(list(&c, "view-b", "view-p", "").is_err());
        assert!(list(&c, "view-a", "view-p", "../").is_err());
        assert!(list(&c, "view-a", "view-p", "").unwrap().iter().any(|entry| entry.name == "visible.txt"));
        c.execute("UPDATE palace_worlds SET archived=1 WHERE id='view-a'", []).unwrap();
        assert!(list(&c, "view-a", "view-p", "").is_err());
        std::fs::remove_file(temp.join("visible.txt")).unwrap();
        std::fs::remove_dir(temp).unwrap();
    }
}
