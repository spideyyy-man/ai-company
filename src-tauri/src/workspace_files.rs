//! Project browsing and editing confined to the approved project root.
//!
//! Confinement model (Windows only; every other platform fails closed):
//! - Every directory from the volume root down to the listed folder is opened with
//!   `FILE_FLAG_OPEN_REPARSE_POINT` and without `FILE_SHARE_DELETE`, and all of those
//!   handles stay open until enumeration finishes. Without delete sharing no other
//!   process can rename, delete or replace any directory in that chain while we hold it.
//! - Each opened directory must not be a reparse point (symlink, junction, mount point),
//!   and its final path must be exactly the expected one. A swapped or redirected folder
//!   therefore fails before it is used.
//! - Enumeration reads entries from the held handle (`GetFileInformationByHandleEx`),
//!   never by pathname, so nothing can be redirected between the check and the listing.
//! - Network (UNC) roots, roots inside redirected folders and unusual names are rejected
//!   instead of falling back to pathname traversal.
//! - The file viewer pins the parent folder chain the same way, then opens the file through
//!   that pinned path with the same flags and checks, and reads only from its handle.
//! - Saving pins and checks the same way, compares the file with what the editor opened and
//!   writes through that one handle, so an edit made elsewhere is never silently replaced.
//! This limits this browser operation only. It does not sandbox worker processes.
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

#[derive(Serialize, Debug)]
pub struct WorkspaceEntry {
    pub name: String,
    pub kind: &'static str,
}

#[derive(Serialize, Debug)]
pub struct FileContent {
    pub name: String,
    pub text: String,
    pub truncated: bool,
    pub size: u64,
    /// Whole and valid UTF-8, so saving it back cannot damage it.
    pub editable: bool,
}

const MAX_ENTRIES: usize = 1000;
const MAX_READ: usize = 1024 * 1024;
const BINARY_PROBE: usize = 8 * 1024;
const MAX_DEPTH: usize = 64;

fn valid_name(name: &str) -> bool {
    const RESERVED: [&str; 22] = ["CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"];
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    !name.is_empty()
        && name.len() <= 255
        && name != "."
        && name != ".."
        // Windows silently strips trailing dots and spaces, which would alias another name.
        && !name.ends_with(['.', ' '])
        // ':' covers drive-relative paths and alternate data streams.
        && !name.chars().any(|c| c < ' ' || "<>:\"/\\|?*".contains(c))
        && !RESERVED.contains(&stem.as_str())
}

fn parse_relative(relative: &str) -> Result<Vec<String>, String> {
    if relative.starts_with(['/', '\\']) {
        return Err("Choose a folder inside the project.".into());
    }
    let mut parts = Vec::new();
    for part in relative.split(['/', '\\']) {
        if part.is_empty() || part == "." { continue; }
        if !valid_name(part) { return Err("Choose a folder inside the project.".into()); }
        parts.push(part.to_owned());
    }
    if parts.len() > MAX_DEPTH { return Err("This folder is nested too deeply.".into()); }
    Ok(parts)
}

/// Splits a stored project root into its drive and folder names. Only local drive paths
/// such as `C:\work\project` are accepted.
fn parse_root(root: &str) -> Result<(char, Vec<String>), String> {
    let unavailable = || String::from("Project folder is unavailable.");
    let root = root.replace('/', "\\");
    // Saved folders use the verbatim form (\\?\C:\...); \\?\UNC\... stays rejected below.
    let root = root.strip_prefix(r"\\?\").unwrap_or(&root);
    let bytes = root.as_bytes();
    if bytes.len() < 3 || !bytes[0].is_ascii_alphabetic() || bytes[1] != b':' || bytes[2] != b'\\' {
        return Err("Only project folders on a local drive can be browsed.".into());
    }
    let mut parts = Vec::new();
    for part in root[3..].split('\\') {
        if part.is_empty() { continue; }
        if !valid_name(part) { return Err(unavailable()); }
        parts.push(part.to_owned());
    }
    Ok((bytes[0].to_ascii_uppercase() as char, parts))
}

#[cfg(windows)]
mod confined {
    use super::{WorkspaceEntry, MAX_ENTRIES};
    use std::io::{Read, Seek, Write};
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_NO_MORE_FILES, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::FileSystem::{
        CreateDirectoryW, CreateFileW, FileAttributeTagInfo, CREATE_NEW, FileFullDirectoryInfo, FileFullDirectoryRestartInfo,
        GetFileInformationByHandleEx, GetFinalPathNameByHandleW, FILE_ATTRIBUTE_DIRECTORY,
        FILE_ATTRIBUTE_REPARSE_POINT, FILE_ATTRIBUTE_TAG_INFO, FILE_FLAG_BACKUP_SEMANTICS,
        FILE_FLAG_OPEN_REPARSE_POINT, FILE_FULL_DIR_INFO, FILE_LIST_DIRECTORY, FILE_NAME_NORMALIZED,
        FILE_READ_ATTRIBUTES, FILE_READ_DATA, FILE_SHARE_READ, FILE_SHARE_WRITE, FILE_WRITE_DATA, OPEN_EXISTING, SYNCHRONIZE, VOLUME_NAME_DOS,
    };

    /// The held chain of directory handles. Dropping it closes every handle.
    pub struct ConfinedDir {
        _ancestors: Vec<OwnedHandle>,
        target: OwnedHandle,
        path: String,
    }

    fn open_dir(path: &str, list: bool) -> Option<OwnedHandle> {
        let wide: Vec<u16> = path.encode_utf16().chain(Some(0)).collect();
        let access = FILE_READ_ATTRIBUTES | SYNCHRONIZE | if list { FILE_LIST_DIRECTORY } else { 0 };
        // SAFETY: `wide` is NUL-terminated and outlives the call; null security attributes
        // and template handle are allowed. FILE_SHARE_DELETE is deliberately omitted.
        let handle = unsafe {
            CreateFileW(wide.as_ptr(), access, FILE_SHARE_READ | FILE_SHARE_WRITE, std::ptr::null(), OPEN_EXISTING,
                FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, std::ptr::null_mut())
        };
        if handle == INVALID_HANDLE_VALUE || handle.is_null() { return None; }
        // SAFETY: a valid handle that we exclusively own from here on.
        Some(unsafe { OwnedHandle::from_raw_handle(handle) })
    }

    fn is_plain_directory(handle: &OwnedHandle) -> bool {
        attributes(handle).is_some_and(|a| a & FILE_ATTRIBUTE_DIRECTORY != 0 && a & FILE_ATTRIBUTE_REPARSE_POINT == 0)
    }

    fn attributes(handle: &OwnedHandle) -> Option<u32> {
        let mut info = FILE_ATTRIBUTE_TAG_INFO { FileAttributes: 0, ReparseTag: 0 };
        // SAFETY: the buffer is a correctly sized FILE_ATTRIBUTE_TAG_INFO.
        let ok = unsafe {
            GetFileInformationByHandleEx(handle.as_raw_handle(), FileAttributeTagInfo,
                (&mut info as *mut FILE_ATTRIBUTE_TAG_INFO).cast(), std::mem::size_of::<FILE_ATTRIBUTE_TAG_INFO>() as u32)
        };
        (ok != 0).then_some(info.FileAttributes)
    }

    fn final_path(handle: &OwnedHandle) -> Option<String> {
        let mut buf = vec![0u16; 1024];
        loop {
            // SAFETY: buf has the stated capacity in u16 units.
            let n = unsafe {
                GetFinalPathNameByHandleW(handle.as_raw_handle(), buf.as_mut_ptr(), buf.len() as u32, FILE_NAME_NORMALIZED | VOLUME_NAME_DOS)
            } as usize;
            if n == 0 { return None; }
            if n < buf.len() { return String::from_utf16(&buf[..n]).ok(); }
            if n > 32_768 { return None; }
            buf.resize(n + 1, 0);
        }
    }

    fn same_path(a: &str, b: &str) -> bool {
        a.trim_end_matches('\\').to_uppercase() == b.trim_end_matches('\\').to_uppercase()
    }

    /// Opens and pins every directory from the volume root to `root\relative`.
    pub fn open(drive: char, root: &[String], relative: &[String]) -> Result<ConfinedDir, String> {
        let mut expected = format!("\\\\?\\{drive}:\\");
        let names: Vec<&String> = root.iter().chain(relative).collect();
        let mut held = Vec::with_capacity(names.len() + 1);
        for depth in 0..=names.len() {
            if depth > 0 {
                if !expected.ends_with('\\') { expected.push('\\'); }
                expected.push_str(names[depth - 1]);
            }
            let in_root = depth <= root.len();
            let fail = || String::from(if in_root { "Project folder is unavailable, or it is inside a linked folder." } else { "Folder is unavailable, linked or outside the project." });
            let handle = open_dir(&expected, depth == names.len()).ok_or_else(fail)?;
            // The volume root reports directory attributes; everything below must be a real folder.
            if depth > 0 && !is_plain_directory(&handle) { return Err(fail()); }
            if !final_path(&handle).is_some_and(|actual| same_path(&actual, &expected)) { return Err(fail()); }
            held.push(handle);
        }
        let target = held.pop().expect("at least the volume root is open");
        Ok(ConfinedDir { _ancestors: held, target, path: expected })
    }

    /// Opens the plain file `name` inside the pinned directory with the given access and mode.
    fn open_file(dir: &ConfinedDir, name: &str, access: u32, share: u32, mode: u32) -> Result<std::fs::File, String> {
        let fail = || String::from("File is unavailable, linked or outside the project.");
        let expected = format!("{}\\{name}", dir.path.trim_end_matches('\\'));
        let wide: Vec<u16> = expected.encode_utf16().chain(Some(0)).collect();
        // SAFETY: as in open_dir. FILE_SHARE_DELETE is omitted so the file cannot be swapped while open.
        let handle = unsafe {
            CreateFileW(wide.as_ptr(), access | FILE_READ_ATTRIBUTES | SYNCHRONIZE, share,
                std::ptr::null(), mode, FILE_FLAG_OPEN_REPARSE_POINT, std::ptr::null_mut())
        };
        if handle == INVALID_HANDLE_VALUE || handle.is_null() { return Err(fail()); }
        // SAFETY: a valid handle that we exclusively own from here on.
        let handle = unsafe { OwnedHandle::from_raw_handle(handle) };
        if !attributes(&handle).is_some_and(|a| a & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT) == 0) { return Err(fail()); }
        if !final_path(&handle).is_some_and(|actual| same_path(&actual, &expected)) { return Err(fail()); }
        Ok(std::fs::File::from(handle))
    }

    /// Reads up to `limit` bytes of the plain file `name` inside the pinned directory.
    /// Returns the bytes read and the file's size.
    pub fn read(dir: &ConfinedDir, name: &str, limit: u64) -> Result<(Vec<u8>, u64), String> {
        let file = open_file(dir, name, FILE_READ_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, OPEN_EXISTING)?;
        let size = file.metadata().map_err(|_| "Unable to read the file.")?.len();
        let mut bytes = Vec::new();
        file.take(limit).read_to_end(&mut bytes).map_err(|_| "Unable to read the file.")?;
        Ok((bytes, size))
    }

    /// Replaces the file's content if it still holds `expected`; false when it changed meanwhile.
    pub fn save(dir: &ConfinedDir, name: &str, expected: &[u8], content: &[u8]) -> Result<bool, String> {
        // Others may read but not write between the comparison and the write.
        let mut file = open_file(dir, name, FILE_READ_DATA | FILE_WRITE_DATA, FILE_SHARE_READ, OPEN_EXISTING)
            .map_err(|_| "This file cannot be saved right now. It may be read-only or in use by another program.")?;
        let mut now = Vec::new();
        (&mut file).take(expected.len() as u64 + 1).read_to_end(&mut now).map_err(|_| "Unable to read the file.")?;
        if now != expected { return Ok(false); }
        let write = |file: &mut std::fs::File, bytes: &[u8]| -> std::io::Result<()> {
            file.rewind()?; file.write_all(bytes)?; file.set_len(bytes.len() as u64)?; file.sync_all()
        };
        if let Err(e) = write(&mut file, content) {
            // A half-written file is worse than the old one: put the old one back if the disk still lets us.
            let back = write(&mut file, &now).is_ok();
            crate::errlog::record(&e, file!(), line!());
            return Err(if back { "The file could not be saved, so it was left as it was. Your text is still in the editor.".into() }
                else { "The file could not be saved and may now be incomplete. Your text is still in the editor; save it again or copy it somewhere safe.".into() });
        }
        Ok(true)
    }

    /// Creates an empty file, or a folder, that does not exist yet.
    pub fn create(dir: &ConfinedDir, name: &str, folder: bool) -> Result<(), String> {
        let taken = "Could not create it. Something with this name may already exist.";
        if !folder { return open_file(dir, name, FILE_WRITE_DATA, FILE_SHARE_READ, CREATE_NEW).map(|_| ()).map_err(|_| taken.into()); }
        let wide: Vec<u16> = format!("{}\\{name}", dir.path.trim_end_matches('\\')).encode_utf16().chain(Some(0)).collect();
        // SAFETY: `wide` is NUL-terminated and outlives the call; the parent chain is pinned.
        if unsafe { CreateDirectoryW(wide.as_ptr(), std::ptr::null()) } == 0 { Err(taken.into()) } else { Ok(()) }
    }

    /// Lists the pinned directory from its handle.
    pub fn entries(dir: &ConfinedDir) -> Result<Vec<WorkspaceEntry>, String> {
        let mut buf = vec![0u64; 8192]; // 64 KiB, 8-byte aligned as the entries require
        let bytes = buf.len() * 8;
        let name_offset = std::mem::offset_of!(FILE_FULL_DIR_INFO, FileName);
        let mut entries = Vec::new();
        let mut class = FileFullDirectoryRestartInfo;
        loop {
            // SAFETY: buf is writable for `bytes` bytes.
            let ok = unsafe { GetFileInformationByHandleEx(dir.target.as_raw_handle(), class, buf.as_mut_ptr().cast(), bytes as u32) };
            if ok == 0 {
                // SAFETY: reads the calling thread's last error.
                if unsafe { GetLastError() } == ERROR_NO_MORE_FILES { break; }
                return Err("Unable to read the folder.".into());
            }
            class = FileFullDirectoryInfo;
            let base = buf.as_ptr().cast::<u8>();
            let mut offset = 0usize;
            loop {
                if offset + name_offset > bytes { return Err("Unable to read the folder.".into()); }
                // SAFETY: the header lies inside buf (checked above) and is 8-byte aligned.
                let info = unsafe { &*base.add(offset).cast::<FILE_FULL_DIR_INFO>() };
                let len = info.FileNameLength as usize;
                if offset + name_offset + len > bytes { return Err("Unable to read the folder.".into()); }
                // SAFETY: the name lies inside buf (checked above); u16 alignment holds.
                let raw = unsafe { std::slice::from_raw_parts(base.add(offset + name_offset).cast::<u16>(), len / 2) };
                let attributes = info.FileAttributes;
                if attributes & FILE_ATTRIBUTE_REPARSE_POINT == 0 {
                    if let Ok(name) = String::from_utf16(raw) {
                        if name != "." && name != ".." {
                            let kind = if attributes & FILE_ATTRIBUTE_DIRECTORY != 0 { "folder" } else { "file" };
                            entries.push(WorkspaceEntry { name, kind });
                            if entries.len() > MAX_ENTRIES {
                                return Err(format!("This folder has more than {MAX_ENTRIES} entries. Choose a smaller folder."));
                            }
                        }
                    }
                }
                if info.NextEntryOffset == 0 { break; }
                offset += info.NextEntryOffset as usize;
            }
        }
        Ok(entries)
    }
}

/// The saved folder of a project the active company is linked to.
pub fn folder(conn: &Connection, world: &str, project: &str) -> Result<String, String> {
    let folder: Option<String> = conn.query_row(
        "SELECT f.path FROM project_folders f JOIN palace_world_projects l ON l.project_id=f.project_id JOIN palace_worlds w ON w.id=l.world_id WHERE l.world_id=?1 AND l.project_id=?2 AND w.archived=0",
        params![world, project], |row| row.get(0),
    ).optional().map_err(|_| "Project access could not be checked.")?;
    folder.ok_or_else(|| "Connect an active company and project folder first.".into())
}

/// The approved root of a project the active company is linked to.
fn project_root(conn: &Connection, world: &str, project: &str) -> Result<(char, Vec<String>), String> {
    parse_root(&folder(conn, world, project)?)
}

pub fn list(conn: &Connection, world: &str, project: &str, relative: &str) -> Result<Vec<WorkspaceEntry>, String> {
    let (drive, root) = project_root(conn, world, project)?;
    list_confined(drive, &root, &parse_relative(relative)?)
}

pub fn read(conn: &Connection, world: &str, project: &str, relative: &str) -> Result<FileContent, String> {
    let (drive, root) = project_root(conn, world, project)?;
    let mut folders = parse_relative(relative)?;
    let name = folders.pop().ok_or("Choose a file inside the project.")?;
    read_confined(drive, &root, &folders, &name)
}

/// Saves an edited file; false when someone else changed it after it was opened.
pub fn save(conn: &Connection, world: &str, project: &str, relative: &str, expected: &str, content: &str) -> Result<bool, String> {
    if content.len() > MAX_READ { return Err("Files up to 1 MB can be edited here.".into()); }
    let (drive, root) = project_root(conn, world, project)?;
    let mut folders = parse_relative(relative)?;
    let name = folders.pop().ok_or("Choose a file inside the project.")?;
    save_confined(drive, &root, &folders, &name, expected, content)
}

pub fn create(conn: &Connection, world: &str, project: &str, relative: &str, folder: bool) -> Result<(), String> {
    let (drive, root) = project_root(conn, world, project)?;
    let mut folders = parse_relative(relative)?;
    let name = folders.pop().ok_or("Enter a name.")?;
    create_confined(drive, &root, &folders, &name, folder)
}

/// A file's bytes for the local preview, confined like every other read.
pub fn bytes(root: &str, relative: &str, limit: usize) -> Result<Vec<u8>, String> {
    let (drive, root) = parse_root(root)?;
    let mut folders = parse_relative(relative)?;
    let name = folders.pop().ok_or("Choose a file inside the project.")?;
    bytes_confined(drive, &root, &folders, &name, limit)
}

#[cfg(windows)]
fn bytes_confined(drive: char, root: &[String], folders: &[String], name: &str, limit: usize) -> Result<Vec<u8>, String> {
    let dir = confined::open(drive, root, folders)?;
    let (bytes, size) = confined::read(&dir, name, limit as u64)?;
    if size > limit as u64 { return Err("This file is too large to preview.".into()); }
    Ok(bytes)
}

#[cfg(windows)]
fn save_confined(drive: char, root: &[String], folders: &[String], name: &str, expected: &str, content: &str) -> Result<bool, String> {
    confined::save(&confined::open(drive, root, folders)?, name, expected.as_bytes(), content.as_bytes())
}

#[cfg(windows)]
fn create_confined(drive: char, root: &[String], folders: &[String], name: &str, folder: bool) -> Result<(), String> {
    confined::create(&confined::open(drive, root, folders)?, name, folder)
}

#[cfg(windows)]
fn list_confined(drive: char, root: &[String], relative: &[String]) -> Result<Vec<WorkspaceEntry>, String> {
    let dir = confined::open(drive, root, relative)?;
    let mut entries = confined::entries(&dir)?;
    drop(dir); // the handles stay open until enumeration has finished
    entries.sort_by(|a, b| a.kind.cmp(b.kind).reverse().then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(entries)
}

#[cfg(windows)]
fn read_confined(drive: char, root: &[String], folders: &[String], name: &str) -> Result<FileContent, String> {
    let dir = confined::open(drive, root, folders)?;
    let (mut bytes, size) = confined::read(&dir, name, MAX_READ as u64 + 1)?;
    drop(dir); // the parent chain stays pinned until the read has finished
    if bytes[..bytes.len().min(BINARY_PROBE)].contains(&0) { return Err("This file is not text and cannot be shown.".into()); }
    let truncated = bytes.len() > MAX_READ;
    bytes.truncate(MAX_READ);
    let editable = !truncated && std::str::from_utf8(&bytes).is_ok();
    Ok(FileContent { name: name.to_owned(), text: String::from_utf8_lossy(&bytes).into_owned(), truncated, size, editable })
}

#[cfg(not(windows))]
fn list_confined(_: char, _: &[String], _: &[String]) -> Result<Vec<WorkspaceEntry>, String> {
    Err("Project browsing is only supported on Windows.".into())
}

#[cfg(not(windows))]
fn read_confined(_: char, _: &[String], _: &[String], _: &str) -> Result<FileContent, String> {
    Err("Project browsing is only supported on Windows.".into())
}

#[cfg(not(windows))]
fn bytes_confined(_: char, _: &[String], _: &[String], _: &str, _: usize) -> Result<Vec<u8>, String> {
    Err("Project browsing is only supported on Windows.".into())
}

#[cfg(not(windows))]
fn save_confined(_: char, _: &[String], _: &[String], _: &str, _: &str, _: &str) -> Result<bool, String> {
    Err("Project editing is only supported on Windows.".into())
}

#[cfg(not(windows))]
fn create_confined(_: char, _: &[String], _: &[String], _: &str, _: bool) -> Result<(), String> {
    Err("Project editing is only supported on Windows.".into())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::path::{Path, PathBuf};

    struct TempDir(PathBuf);
    impl TempDir {
        fn new(tag: &str) -> Self {
            let p = std::env::temp_dir().join(format!("workspace-{tag}-{}", uuid::Uuid::new_v4()));
            std::fs::create_dir(&p).unwrap();
            // Use the resolved path so a redirected TEMP folder does not fail the root check.
            TempDir(std::fs::canonicalize(&p).unwrap().to_str().unwrap().trim_start_matches(r"\\?\").into())
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); }
    }

    fn junction(link: &Path, target: &Path) -> bool {
        std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(link).arg(target)
            .stdout(std::process::Stdio::null()).status().is_ok_and(|s| s.success())
    }

    fn names(root: &Path, relative: &str) -> Result<Vec<String>, String> {
        let (drive, parts) = parse_root(root.to_str().unwrap())?;
        Ok(list_confined(drive, &parts, &parse_relative(relative)?)?.into_iter().map(|e| e.name).collect())
    }

    fn fixture() -> (TempDir, PathBuf, PathBuf) {
        let t = TempDir::new("fixture");
        let (project, outside) = (t.0.join("project"), t.0.join("outside"));
        std::fs::create_dir_all(project.join("inside")).unwrap();
        std::fs::write(project.join("inside").join("visible.txt"), b"fixture").unwrap();
        std::fs::create_dir(&outside).unwrap();
        std::fs::write(outside.join("secret-outside.txt"), b"secret").unwrap();
        (t, project, outside)
    }

    fn read_file(root: &Path, relative: &str) -> Result<FileContent, String> {
        let (drive, parts) = parse_root(root.to_str().unwrap())?;
        let mut folders = parse_relative(relative)?;
        let name = folders.pop().ok_or("no file")?;
        read_confined(drive, &parts, &folders, &name)
    }

    #[test]
    fn rejects_escape_absolute_and_malformed_paths() {
        for bad in ["../outside", "inside/../../outside", "/inside", "\\inside", "C:inside", "C:\\Windows", "\\\\server\\share",
            "inside:stream", "inside::$DATA", "inside.", "inside ", "CON", "nul.txt", "a\u{1}b", "a*", "a?"] {
            assert!(parse_relative(bad).is_err(), "{bad:?} should be rejected");
        }
        assert_eq!(parse_relative("inside/./deeper\\").unwrap(), ["inside", "deeper"]);
        assert!(parse_root(r"\\server\share\project").is_err(), "UNC roots are unsupported");
        assert!(parse_root(r"\\?\UNC\server\share\project").is_err(), "verbatim UNC roots are unsupported");
        assert_eq!(parse_root(r"\\?\d:\Work\Project").unwrap(), ('D', vec!["Work".to_string(), "Project".to_string()]));
        assert!(parse_root(r"relative\project").is_err());
    }

    #[test]
    fn lists_ordinary_folders_case_insensitively() {
        let (_t, project, _outside) = fixture();
        assert_eq!(names(&project, "").unwrap(), ["inside"]);
        assert_eq!(names(&project, "INSIDE").unwrap(), ["visible.txt"]);
        assert!(names(&project, "missing").is_err());
        assert!(names(&project, "inside/visible.txt").is_err(), "files cannot be listed as folders");
    }

    #[test]
    fn junctions_cannot_redirect_browsing() {
        let (t, project, outside) = fixture();
        assert!(junction(&project.join("link"), &outside), "mklink /J failed");
        assert!(names(&project, "link").is_err());
        assert!(!names(&project, "").unwrap().contains(&"link".to_string()), "reparse entries are hidden");
        // A root that is itself a junction, and a root below a junctioned ancestor.
        let linked_root = t.0.join("linked-root");
        assert!(junction(&linked_root, &project));
        assert!(names(&linked_root, "").is_err());
        assert!(names(&linked_root.join("inside"), "").is_err());
    }

    #[test]
    fn held_handles_block_replacement_until_enumeration_finishes() {
        let (_t, project, _outside) = fixture();
        let (drive, root) = parse_root(project.to_str().unwrap()).unwrap();
        let dir = confined::open(drive, &root, &["inside".into()]).unwrap();
        // Barrier point: the checked folder and its ancestors cannot be swapped now.
        assert!(std::fs::rename(project.join("inside"), project.join("moved")).is_err());
        assert!(std::fs::rename(&project, project.with_file_name("project-moved")).is_err());
        // The folder itself cannot be removed (its files could be, which is not a redirection).
        assert!(std::fs::remove_dir(project.join("inside")).is_err());
        let listed: Vec<String> = confined::entries(&dir).unwrap().into_iter().map(|e| e.name).collect();
        assert_eq!(listed, ["visible.txt"]);
        drop(dir);
        // Once released, the same rename succeeds, so the checks above were meaningful.
        std::fs::rename(project.join("inside"), project.join("moved")).unwrap();
    }

    #[test]
    fn concurrent_junction_swaps_never_expose_outside_entries() {
        let (_t, project, outside) = fixture();
        let stop = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
        let swapper = {
            let (project, outside, stop) = (project.clone(), outside.clone(), stop.clone());
            std::thread::spawn(move || {
                let (inside, parked) = (project.join("inside"), project.join("parked"));
                let mut swaps = 0;
                while !stop.load(std::sync::atomic::Ordering::Relaxed) && swaps < 40 {
                    if std::fs::rename(&inside, &parked).is_ok() {
                        if junction(&inside, &outside) {
                            swaps += 1;
                            // The lister may briefly hold the junction open; retry until it is gone.
                            while std::fs::remove_dir(&inside).is_err() { std::thread::yield_now(); }
                        }
                        while std::fs::rename(&parked, &inside).is_err() { std::thread::yield_now(); }
                    }
                }
                swaps
            })
        };
        for _ in 0..400 {
            if let Ok(listed) = names(&project, "inside") {
                assert!(!listed.contains(&"secret-outside.txt".to_string()), "outside entry returned");
            }
        }
        stop.store(true, std::sync::atomic::Ordering::Relaxed);
        swapper.join().unwrap();
    }

    #[test]
    fn very_large_directories_are_refused() {
        let (_t, project, _outside) = fixture();
        let big = project.join("big");
        std::fs::create_dir(&big).unwrap();
        for i in 0..=MAX_ENTRIES { std::fs::write(big.join(format!("f{i}")), b"").unwrap(); }
        assert!(names(&project, "big").unwrap_err().contains("more than"));
    }

    #[test]
    fn listing_requires_an_active_linked_company() {
        let (_t, project, _outside) = fixture();
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('view-a','A',''),('view-b','B',''); INSERT INTO projects(id,name) VALUES('view-p','P'),('view-q','Q'); INSERT INTO palace_world_projects(world_id,project_id) VALUES('view-a','view-p');").unwrap();
        c.execute("INSERT INTO project_folders(project_id,path) VALUES(?1,?2)", params!["view-p", project.to_str().unwrap()]).unwrap();
        assert!(list(&c, "view-b", "view-p", "").is_err(), "foreign company");
        assert!(list(&c, "view-a", "view-q", "").is_err(), "unlinked project");
        assert!(list(&c, "view-a", "view-p", "../").is_err());
        let err = list(&c, "view-a", "view-p", "missing").unwrap_err();
        assert!(!err.contains(project.to_str().unwrap()), "errors must not reveal paths");
        assert!(list(&c, "view-a", "view-p", "").unwrap().iter().any(|e| e.name == "inside"));
        c.execute("UPDATE palace_worlds SET archived=1,revision=revision+1 WHERE id='view-a'", []).unwrap();
        assert!(list(&c, "view-a", "view-p", "").is_err(), "archived company");
    }

    #[test]
    fn reads_text_files_and_truncates_large_ones() {
        let (_t, project, _outside) = fixture();
        let f = read_file(&project, "INSIDE/visible.txt").unwrap();
        assert_eq!((f.name.as_str(), f.text.as_str(), f.truncated, f.size), ("visible.txt", "fixture", false, 7));
        std::fs::write(project.join("big.txt"), vec![b'a'; MAX_READ + 10]).unwrap();
        let f = read_file(&project, "big.txt").unwrap();
        assert!(f.truncated);
        assert_eq!((f.text.len(), f.size), (MAX_READ, MAX_READ as u64 + 10));
    }

    #[test]
    fn reading_refuses_binary_folders_streams_traversal_and_junctions() {
        let (_t, project, outside) = fixture();
        std::fs::write(project.join("image.png"), b"PNG\0data").unwrap();
        assert_eq!(read_file(&project, "image.png").unwrap_err(), "This file is not text and cannot be shown.");
        assert!(read_file(&project, "inside").is_err(), "folders are not files");
        std::fs::write(project.join("a.txt"), b"plain").unwrap();
        std::fs::write(project.join("a.txt:secret"), b"stream").unwrap();
        for bad in ["", "a.txt:secret", "a.txt::$DATA", "../outside/secret-outside.txt", "inside/../../outside/secret-outside.txt",
            "/a.txt", "C:a.txt", "C:\\Windows\\win.ini", "a.txt.", "missing.txt"] {
            assert!(read_file(&project, bad).is_err(), "{bad:?} should be rejected");
        }
        assert!(junction(&project.join("link"), &outside), "mklink /J failed");
        assert!(read_file(&project, "link/secret-outside.txt").is_err());
    }

    #[test]
    fn reading_requires_an_active_linked_company() {
        let (_t, project, outside) = fixture();
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('read-a','A',''),('read-b','B',''); INSERT INTO projects(id,name) VALUES('read-p','P'); INSERT INTO palace_world_projects(world_id,project_id) VALUES('read-a','read-p');").unwrap();
        c.execute("INSERT INTO project_folders(project_id,path) VALUES(?1,?2)", params!["read-p", project.to_str().unwrap()]).unwrap();
        assert!(read(&c, "read-b", "read-p", "inside/visible.txt").is_err(), "foreign company");
        assert_eq!(read(&c, "read-a", "read-p", "inside/visible.txt").unwrap().text, "fixture");
        for bad in ["inside/missing.txt", "../outside/secret-outside.txt", "inside"] {
            let err = read(&c, "read-a", "read-p", bad).unwrap_err();
            assert!(!err.contains(project.to_str().unwrap()) && !err.contains(outside.to_str().unwrap()), "errors must not reveal paths");
        }
        c.execute("UPDATE palace_worlds SET archived=1,revision=revision+1 WHERE id='read-a'", []).unwrap();
        assert!(read(&c, "read-a", "read-p", "inside/visible.txt").is_err(), "archived company");
    }

    #[test]
    fn saving_replaces_only_what_the_editor_opened_and_stays_confined() {
        let (_t, project, outside) = fixture();
        let (drive, root) = parse_root(project.to_str().unwrap()).unwrap();
        let inside = ["inside".to_string()];
        let save = |folders: &[String], name: &str, was: &str, now: &str| save_confined(drive, &root, folders, name, was, now);
        assert_eq!(save(&inside, "visible.txt", "fixture", "né\r\n"), Ok(true));
        assert_eq!(std::fs::read(project.join("inside/visible.txt")).unwrap(), "né\r\n".as_bytes());
        for stale in ["fixture", "n", "né\r\n and more"] {
            assert_eq!(save(&inside, "visible.txt", stale, "lost"), Ok(false), "{stale:?}");
        }
        assert_eq!(std::fs::read(project.join("inside/visible.txt")).unwrap(), "né\r\n".as_bytes());
        assert!(save(&inside, "missing.txt", "", "x").is_err(), "saving never creates a file");
        assert!(junction(&project.join("link"), &outside), "mklink /J failed");
        assert!(save(&["link".into()], "secret-outside.txt", "", "x").is_err());
        assert!(create_confined(drive, &root, &["link".into()], "new.txt", false).is_err());
        create_confined(drive, &root, &inside, "new.txt", false).unwrap();
        create_confined(drive, &root, &inside, "more", true).unwrap();
        assert!(create_confined(drive, &root, &inside, "new.txt", false).is_err(), "an existing file is never emptied");
        assert!(create_confined(drive, &root, &inside, "more", true).is_err());
        assert_eq!(names(&project, "inside").unwrap(), ["more", "new.txt", "visible.txt"]);
        assert!(outside.read_dir().unwrap().all(|e| e.unwrap().file_name() != "new.txt"));
        std::fs::write(project.join("inside/latin.txt"), [b'a', 0xe9]).unwrap();
        assert!(!read_file(&project, "inside/latin.txt").unwrap().editable, "saving would damage other encodings");
        assert!(read_file(&project, "inside/visible.txt").unwrap().editable);
    }
}
