//! Saved states of a project folder, so the owner can see and undo what a run changed.
//!
//! Each project has a private Git store in the app's data folder. The project's own repository,
//! Git settings and hooks are never read or touched. A state is a Git tree id; the store is never
//! pruned, so an id stays valid for as long as the store exists.
use crate::{with, Db, R};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::{
    collections::HashSet,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::State;

/// One store has one index, so work on stores is done one at a time.
static BUSY: Mutex<()> = Mutex::new(());
/// Rebuilt by tools, or far too large to copy before every run.
const HEAVY: &str = "node_modules/\n.venv/\nvenv/\n__pycache__/\n.next/\n.nuxt/\n.turbo/\n.cache/\n.gradle/\n**/target/debug/\n**/target/release/\n";
/// Bytes are kept exactly, whatever the project's .gitattributes asks for.
const EXACT: &str = "* -text -ident !filter !working-tree-encoding\n";
const LIMIT: Duration = Duration::from_secs(90);
/// Files above this are listed as changed but not opened in the viewer.
pub(crate) const MAX_SHOWN: usize = 1024 * 1024;

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct FileChange {
    pub path: String,
    pub kind: &'static str,
    /// Missing for files that are not text.
    pub added: Option<u32>,
    pub removed: Option<u32>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Moved {
    pub restored: Vec<String>,
    /// Left alone: changed again since, open in another program, or not made by this run.
    pub kept: Vec<String>,
}

pub(crate) struct Store {
    dir: PathBuf,
    tree: PathBuf,
}

/// Git does not accept the verbatim form (\\?\C:\...) that saved folders use.
fn plain(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    PathBuf::from(text.strip_prefix(r"\\?\").unwrap_or(&text))
}

fn is_link(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_symlink())
}

impl Store {
    pub(crate) fn new(database: &Path, project: &str, folder: &Path) -> Store {
        Store {
            dir: database.parent().unwrap_or(Path::new(".")).join("checkpoints").join(format!("{project}.git")),
            tree: plain(folder),
        }
    }

    fn command(&self) -> Command {
        let mut command = Command::new("git");
        for (name, _) in std::env::vars_os() {
            if name.to_string_lossy().to_ascii_uppercase().starts_with("GIT_") { command.env_remove(name); }
        }
        command
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .env("GIT_CONFIG_GLOBAL", if cfg!(windows) { "NUL" } else { "/dev/null" })
            .env("GIT_TERMINAL_PROMPT", "0")
            .env("GIT_LITERAL_PATHSPECS", "1")
            .arg("--git-dir").arg(plain(&self.dir))
            .args(["-c", "core.autocrlf=false", "-c", "core.longpaths=true", "-c", "core.quotepath=false"])
            .args(["-c", "core.hooksPath=NUL", "-c", "core.fsmonitor=false", "-c", "gc.auto=0", "-c", "core.bigFileThreshold=16m"]);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        command
    }

    /// Runs Git in the project folder. `ok` lists the exit codes that are not failures.
    fn git(&self, args: &[&str], input: &[u8], ok: &[i32]) -> R<Vec<u8>> {
        let mut command = self.command();
        command.arg("--work-tree").arg(&self.tree).current_dir(&self.tree).args(args);
        finish(command, input, ok)
    }

    fn run(&self, args: &[&str], input: &[u8]) -> R<i32> {
        let mut command = self.command();
        command.arg("--work-tree").arg(&self.tree).current_dir(&self.tree).args(args);
        Ok(done(command, input)?.0)
    }

    /// Makes the store ready and returns the folders it must not enter.
    fn prepare(&self) -> R<Vec<(String, bool)>> {
        if !self.tree.is_dir() { return Err("The project folder is not available.".into()); }
        if !self.dir.join("HEAD").is_file() {
            std::fs::create_dir_all(&self.dir).map_err(|_| "Could not create the checkpoint store.")?;
            let mut init = self.command();
            init.args(["init", "-q", "--bare"]).arg(plain(&self.dir));
            finish(init, b"", &[0])?;
            let mut config = self.command();
            config.args(["config", "core.bare", "false"]);
            finish(config, b"", &[0])?;
            std::fs::write(self.dir.join("info").join("attributes"), EXACT).map_err(|_| "Could not prepare the checkpoint store.")?;
        }
        // A run that was killed mid-checkpoint leaves this behind; BUSY means no one else holds it.
        let _ = std::fs::remove_file(self.dir.join("index.lock"));
        for file in std::fs::read_dir(self.dir.join("objects").join("pack")).into_iter().flatten().flatten() {
            if file.file_name().to_string_lossy().starts_with("tmp_") { let _ = std::fs::remove_file(file.path()); }
        }
        // Listing and searching need this as much as saving does, and may come before the first save.
        let closed = self.closed_folders();
        let mut exclude = HEAVY.to_string();
        for (folder, _) in &closed { exclude.push_str(&format!("/{}/\n", escape(folder))); }
        std::fs::write(self.dir.join("info").join("exclude"), exclude).map_err(|_| "Could not update the checkpoint store.")?;
        Ok(closed)
    }

    /// Saves the folder as it is now and returns the state's id.
    pub(crate) fn save(&self) -> R<String> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        self.save_held(true).map(|(id, _)| id)
    }

    /// Also returns the files that could not be read. `remember` stores them with the state; otherwise a
    /// passing lock would stay on a state that later saves may share, since a state is named by its content.
    fn save_held(&self, remember: bool) -> R<(String, Vec<String>)> {
        let closed = self.prepare()?;
        // Before anything else: Git would otherwise start itself inside such a folder, with that folder's own settings.
        self.forget(closed.iter().map(|(folder, _)| folder.clone()).chain(self.gitlinks()?).collect())?;
        let add = ["add", "-A", "--ignore-errors"];
        let mut code = self.run(&add, b"")?;
        // A file that vanished while Git was looking stops it; the second look no longer meets it.
        if code > 1 { code = self.run(&add, b"")?; }
        if code > 1 { return Err(BROKEN.into()); }
        // A project's .gitignore can open a skipped folder again, and with it a repository no one looked for.
        let opened = self.gitlinks()?;
        self.forget(opened.clone())?;
        let mut unsaved: Vec<String> = closed.into_iter().map(|(folder, repository)| format!("{}{folder}/", if repository { "r:" } else { "i:" })).collect();
        unsaved.extend(opened.iter().map(|p| format!("r:{p}/")));
        // Not in this state, though they are in the folder: an undo must never take them for new files.
        let unreadable: Vec<String> = if code == 1 { split(&self.git(&["ls-files", "-z", "-m", "-o", "--exclude-standard"], b"", &[0])?).collect() } else { vec![] };
        if remember { unsaved.extend(unreadable.iter().map(|p| format!("i:{p}"))); }
        let ignored: Vec<String> = split(&self.git(&["ls-files", "-z", "-o", "-i", "--exclude-standard", "--directory"], b"", &[0])?).collect();
        // Git also names an ordinary folder that holds nothing but ignored things; only those things are ignored.
        unsaved.extend(ignored.iter().filter(|p| !(p.ends_with('/') && ignored.iter().any(|q| q != *p && q.starts_with(p.as_str())))).map(|p| format!("i:{p}")));
        let id = self.git(&["write-tree"], b"", &[0])?;
        let id = String::from_utf8_lossy(&id).trim().to_owned();
        self.note(&id, &unsaved)?;
        Ok((id, unreadable))
    }

    /// Nested repositories Git has put in the index.
    fn gitlinks(&self) -> R<Vec<String>> {
        Ok(split(&self.git(&["ls-files", "-s", "-z"], b"", &[0])?).filter(|row| row.starts_with("160000 ")).filter_map(|row| row.split_once('\t').map(|(_, p)| p.to_owned())).collect())
    }

    /// Takes paths out of the index; the files themselves stay as they are.
    fn forget(&self, paths: Vec<String>) -> R<()> {
        if paths.is_empty() { return Ok(()); }
        self.git(&["rm", "-r", "-f", "-q", "--cached", "--ignore-unmatch", "--pathspec-from-file=-", "--pathspec-file-nul"], paths.join("\0").as_bytes(), &[0]).map(|_| ())
    }

    /// A run whose first state is not saved yet keeps its notes under its own id until then.
    pub(crate) fn begun(&self, run: &str, before: &str) {
        let early: Vec<String> = self.notes(run).unwrap_or_default().into_iter().collect();
        let _ = self.note(before, &early);
    }

    fn notes(&self, state: &str) -> R<HashSet<String>> {
        if uuid::Uuid::parse_str(state).is_err() { tree_id(state)?; }
        Ok(std::fs::read_to_string(self.dir.join("states").join(state)).unwrap_or_default().lines().map(str::to_owned).collect())
    }

    /// Remembers paths that were there, but are not part of this state. Only ever added to.
    fn note(&self, state: &str, paths: &[String]) -> R<()> {
        let known = self.notes(state)?;
        let new: String = paths.iter().filter(|p| !known.contains(*p)).map(|p| format!("{p}\n")).collect();
        if new.is_empty() { return Ok(()); }
        std::fs::create_dir_all(self.dir.join("states"))
            .and_then(|_| std::fs::OpenOptions::new().create(true).append(true).open(self.dir.join("states").join(state)))
            .and_then(|mut f| f.write_all(new.as_bytes())).map_err(|_| "Could not update the checkpoint store.".into())
    }

    /// Folders with their own Git history, which are closed to this one.
    pub(crate) fn repositories(&self, state: &str) -> R<Vec<String>> {
        let mut found: Vec<String> = self.notes(state)?.iter().filter_map(|n| n.strip_prefix("r:")).map(|n| n.trim_end_matches('/').to_owned()).collect();
        found.sort();
        Ok(found)
    }

    /// Folders that cannot be saved with this project: links lead somewhere else, and a folder with its
    /// own Git history (true) is closed to any other.
    fn closed_folders(&self) -> Vec<(String, bool)> {
        let root = self.tree.canonicalize().unwrap_or_else(|_| self.tree.clone());
        let (mut found, mut look) = (Vec::new(), vec![String::new()]);
        while let Some(folder) = look.pop() {
            let entries: Vec<_> = std::fs::read_dir(root.join(folder.replace('/', "\\"))).into_iter().flatten().flatten().collect();
            if !folder.is_empty() && entries.iter().any(|e| e.file_name().eq_ignore_ascii_case(".git")) { found.push((folder, true)); continue; }
            for entry in entries {
                let (Ok(kind), name) = (entry.file_type(), entry.file_name().to_string_lossy().into_owned()) else { continue };
                let path = if folder.is_empty() { name.clone() } else { format!("{folder}/{name}") };
                if kind.is_symlink() { found.push((path, false)) }
                else if kind.is_dir() && name != ".git" && !HEAVY.lines().any(|h| h.trim_end_matches('/') == name) { look.push(path) }
            }
        }
        found
    }

    pub(crate) fn changes(&self, from: &str, to: &str) -> R<Vec<FileChange>> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        self.changes_held(from, to)
    }

    fn changes_held(&self, from: &str, to: &str) -> R<Vec<FileChange>> {
        let (from, to) = (tree_id(from)?, tree_id(to)?);
        let out = self.git(&["diff-tree", "-r", "-z", "--no-renames", "--raw", "--numstat", from, to], b"", &[0])?;
        let mut rows = split(&out);
        let mut files: Vec<FileChange> = Vec::new();
        while let Some(row) = rows.next() {
            if row.starts_with(':') {
                let kind = match row.rsplit(' ').next().unwrap_or("") { "A" => "added", "D" => "deleted", _ => "modified" };
                if let Some(path) = rows.next() { files.push(FileChange { path, kind, added: None, removed: None }); }
            } else {
                let mut parts = row.splitn(3, '\t');
                let (added, removed, path) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""), parts.next().unwrap_or(""));
                if let Some(file) = files.iter_mut().find(|f| f.path == path) {
                    file.added = added.parse().ok();
                    file.removed = removed.parse().ok();
                }
            }
        }
        Ok(files)
    }

    /// One file as it was in a saved state; None when it did not exist then.
    pub(crate) fn file(&self, state: &str, path: &str) -> R<Option<Vec<u8>>> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        let name = format!("{}:{path}", tree_id(state)?);
        let size = self.git(&["cat-file", "-s", &name], b"", &[0, 128])?;
        let Ok(size) = String::from_utf8_lossy(&size).trim().parse::<usize>() else { return Ok(None) };
        if size > MAX_SHOWN { return Err("This file is too large to compare here.".into()); }
        self.git(&["cat-file", "blob", &name], b"", &[0]).map(Some)
    }

    /// Takes `only` (or every changed file) from one saved state to another. A file that no longer
    /// matches the state it is leaving was changed by someone else since, and is left alone.
    pub(crate) fn shift(&self, from: &str, to: &str, only: &[String]) -> R<Moved> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        let (now, unreadable) = self.save_held(false)?;
        let since: HashSet<String> = self.changes_held(from, &now)?.into_iter().map(|c| c.path).collect();
        let left: HashSet<String> = self.changes_held(&now, to)?.into_iter().map(|c| c.path).collect();
        let mut unsaved = self.notes(from)?;
        unsaved.extend(self.notes(to)?);
        unsaved.extend(self.notes(&now)?);
        unsaved.extend(unreadable.iter().map(|p| format!("i:{p}")));
        let unsaved: Vec<(bool, &str)> = unsaved.iter().map(|n| (n.starts_with("r:"), &n[2..])).collect();
        let (mut restored, mut kept) = (Vec::new(), Vec::new());
        for change in self.changes_held(from, to)? {
            let path = change.path;
            if !only.is_empty() && !only.contains(&path) { continue; }
            if !left.contains(&path) { continue; } // already as wanted
            // Windows does not tell names apart by case, so neither may this.
            let noted = |p: &str, there: bool| { let p = p.to_lowercase(); unsaved.iter().any(|(repository, u)| (there || *repository) && { let u = u.to_lowercase(); p == u || (u.ends_with('/') && p.starts_with(&u)) }) };
            // What is not there needs no protection, except in a nested repository. A file that stands where a folder has to return does.
            let foreign = since.contains(&path) || self.through_link(&path) || self.tree.join(&path).is_dir()
                || noted(&path, self.tree.join(&path).exists())
                || path.match_indices('/').any(|(at, _)| (since.contains(&path[..at]) || noted(&path[..at], true)) && self.tree.join(&path[..at]).is_file());
            if foreign { kept.push(path) } else { restored.push(path) }
        }
        if !restored.is_empty() {
            let source = format!("--source={to}");
            // It goes on past a file another program has open, so what counts is what the folder looks like afterwards.
            self.run(&["restore", &source, "--worktree", "--staged", "--pathspec-from-file=-", "--pathspec-file-nul"], restored.join("\0").as_bytes())?;
            // Git can drop a file from its index, fail to remove it and still succeed; that file is unreadable now.
            let (after, unreadable) = self.save_held(false)?;
            let mut still: HashSet<String> = self.changes_held(&after, to)?.into_iter().map(|c| c.path).collect();
            still.extend(unreadable);
            let (stuck, moved) = restored.into_iter().partition(|p| still.contains(p));
            restored = moved;
            kept.extend::<Vec<String>>(stuck);
        }
        Ok(Moved { restored, kept })
    }

    fn through_link(&self, path: &str) -> bool {
        path.match_indices('/').any(|(at, _)| is_link(&self.tree.join(&path[..at]))) || is_link(&self.tree.join(path))
    }

    /// Every project file worth opening by name, without rebuilt or ignored folders.
    pub(crate) fn list(&self) -> R<Vec<String>> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        self.prepare()?;
        let out = self.git(&["ls-files", "-z", "-co", "--exclude-standard", "--deduplicate"], b"", &[0])?;
        Ok(split(&out).filter(|p| self.tree.join(p).is_file() && !self.through_link(p)).take(5000).collect())
    }

    /// Lines containing `text`, ignoring case: (path, line number, line).
    pub(crate) fn search(&self, text: &str) -> R<Vec<(String, u32, String)>> {
        let _guard = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        self.prepare()?;
        let out = self.git(&["grep", "-n", "-I", "-i", "-F", "-z", "--untracked", "--no-color", "-m", "20", "-e", text], b"", &[0, 1])?;
        let mut hits = Vec::new();
        for row in String::from_utf8_lossy(&out).split('\n').take(300) {
            let mut parts = row.splitn(3, '\0');
            if let (Some(path), Some(Ok(line)), Some(found)) = (parts.next(), parts.next().map(str::parse), parts.next()) {
                if self.through_link(path) { continue; }
                hits.push((path.to_owned(), line, found.trim_end().chars().take(240).collect()));
            }
        }
        Ok(hits)
    }
}

fn split(out: &[u8]) -> impl Iterator<Item = String> + '_ {
    out.split(|b| *b == 0).filter(|p| !p.is_empty()).map(|p| String::from_utf8_lossy(p).into_owned())
}

/// Ids come back from the database; anything else must not reach Git as an argument.
fn tree_id(id: &str) -> R<&str> {
    if (40..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_hexdigit()) { Ok(id) } else { Err("This checkpoint is not valid.".into()) }
}

fn escape(path: &str) -> String {
    path.chars().flat_map(|c| if "[]*?\\!# ".contains(c) { vec!['\\', c] } else { vec![c] }).collect()
}

const BROKEN: &str = "The project's saved state could not be read or updated. Details are in errors.log.";

/// Runs Git and returns its output if it ended with one of these exit codes.
fn finish(command: Command, input: &[u8], ok: &[i32]) -> R<Vec<u8>> {
    let (code, out) = done(command, input)?;
    if ok.contains(&code) { Ok(out) } else { Err(BROKEN.into()) }
}

fn done(mut command: Command, input: &[u8]) -> R<(i32, Vec<u8>)> {
    let mut child = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound { "Git is not installed. Install it from git-scm.com to see, search and undo project changes.".to_string() }
        else { crate::errlog::record(&e, file!(), line!()); "Could not start Git.".to_string() }
    })?;
    let (mut stdin, mut stdout, mut stderr) = (child.stdin.take().unwrap(), child.stdout.take().unwrap(), child.stderr.take().unwrap());
    let input = input.to_vec();
    std::thread::spawn(move || { let _ = stdin.write_all(&input); });
    let out = std::thread::spawn(move || { let mut b = Vec::new(); let _ = stdout.read_to_end(&mut b); b });
    let err = std::thread::spawn(move || { let mut b = Vec::new(); let _ = stderr.read_to_end(&mut b); b });
    let start = Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().map_err(|_| "Could not follow Git.")? { break status; }
        if start.elapsed() > LIMIT {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Saving the project's state took too long. Large generated folders can be skipped with a .gitignore file.".into());
        }
        std::thread::sleep(Duration::from_millis(8));
    };
    let (out, err) = (out.join().unwrap_or_default(), err.join().unwrap_or_default());
    if !err.is_empty() { crate::errlog::record(&String::from_utf8_lossy(&err), file!(), line!()); }
    Ok((status.code().unwrap_or(-1), out))
}

pub(crate) struct Writing { id: String, world: String, folder: String, before: Option<String> }

/// Running work that may write in this folder, in one that contains it, or in one inside it.
pub(crate) fn writing_in(conn: &Connection, folder: &Path) -> R<Vec<Writing>> {
    let lower = |p: &str| PathBuf::from(p.to_lowercase());
    let folder = lower(&folder.to_string_lossy());
    let rows: rusqlite::Result<Vec<Writing>> = conn.prepare("SELECT id,world_id,working_directory,before_state FROM connectivity_executions WHERE permission_mode='workspace_write' AND status IN ('queued','running')")
        .and_then(|mut s| s.query_map([], |r| Ok(Writing { id: r.get(0)?, world: r.get(1)?, folder: r.get(2)?, before: r.get(3)? }))?.collect());
    Ok(rows.inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not check for running work.")?
        .into_iter().filter(|w| { let other = lower(&w.folder); other.starts_with(&folder) || folder.starts_with(&other) }).collect())
}

/// A file the owner saves while someone works is the owner's, so undoing that work leaves it alone.
pub(crate) fn made_by_owner(db: &State<Db>, world: &str, project: &str, path: &str) {
    let _ = with(db, |c| {
        let file = Path::new(&crate::workspace_files::folder(c, world, project)?).join(path.replace('/', "\\"));
        for run in writing_in(c, &file)? {
            let (folder, Some(path)) = (Path::new(&run.folder), inside(Path::new(&run.folder), &file)) else { continue };
            // The run may be working in a larger or smaller project than the one the file was opened in.
            let Some(project) = project_of(c, &run.world, folder) else { continue };
            let _ = Store::new(&db.1, &project, folder).note(run.before.as_deref().unwrap_or(&run.id), &[format!("i:{path}")]);
        }
        Ok(())
    });
}

/// A file's path within a folder, the way Git writes it.
fn inside(folder: &Path, file: &Path) -> Option<String> {
    let mut rest = file.components();
    for part in folder.components() { if !rest.next()?.as_os_str().eq_ignore_ascii_case(part.as_os_str()) { return None; } }
    Some(rest.map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/"))
}

/// The project whose folder this is, so a run there can be tied to its store.
pub(crate) fn project_of(conn: &Connection, world: &str, folder: &Path) -> Option<String> {
    conn.query_row(
        "SELECT f.project_id FROM project_folders f JOIN palace_world_projects l ON l.project_id=f.project_id WHERE l.world_id=?1 AND f.path=?2 COLLATE NOCASE",
        params![world, folder.to_string_lossy()], |r| r.get(0),
    ).ok()
}

/// Runs cut off by a crash get their "after" state at the next start; later edits cannot be told apart then.
pub(crate) fn finish_interrupted(database: &Path) {
    let Ok(conn) = crate::db::open(database) else { return };
    let rows: rusqlite::Result<Vec<(String, String, String)>> = conn.prepare("SELECT id,world_id,working_directory FROM connectivity_executions WHERE status='interrupted' AND before_state IS NOT NULL AND after_state IS NULL AND checkpoint_note IS NULL")
        .and_then(|mut s| s.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect());
    for (id, world, folder) in rows.unwrap_or_default() {
        let folder = PathBuf::from(folder);
        let Some(project) = project_of(&conn, &world, &folder) else { continue };
        let saved = Store::new(database, &project, &folder).save();
        let _ = conn.execute("UPDATE connectivity_executions SET after_state=?2,checkpoint_note=?3 WHERE id=?1", params![id, saved.as_ref().ok(), saved.as_ref().err().map_or("The app stopped during this run, so this list can include edits made after it.", String::as_str)]);
    }
}

struct RunStates { project: String, folder: String, before: String, after: String, undone: bool, note: Option<String> }

fn states(conn: &Connection, world: &str, execution: &str) -> R<Result<RunStates, String>> {
    let row = conn.query_row(
        "SELECT working_directory,before_state,after_state,undone,checkpoint_note,status FROM connectivity_executions WHERE world_id=?1 AND id=?2",
        params![world, execution],
        |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, bool>(3)?, r.get::<_, Option<String>>(4)?, r.get::<_, String>(5)?)),
    ).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read this run.")?.ok_or("This run is not in this company.")?;
    let (folder, before, after, undone, note, status) = row;
    let (Some(before), Some(after)) = (before, after) else {
        return Ok(Err(note.unwrap_or_else(|| if matches!(status.as_str(), "running" | "queued") { "This run is still working.".into() }
            else { "No checkpoint was saved for this run, so its changes cannot be listed.".into() })));
    };
    let Some(project) = project_of(conn, world, Path::new(&folder)) else {
        return Ok(Err("This run worked in a folder that is no longer a project of this company.".into()));
    };
    Ok(Ok(RunStates { project, folder, before, after, undone, note }))
}

#[derive(Serialize)]
pub struct RunChanges { files: Vec<FileChange>, undone: bool, note: Option<String> }

#[tauri::command]
pub async fn run_changes(world_id: String, execution_id: String, db: State<'_, Db>) -> R<RunChanges> {
    let run = match with(&db, |c| states(c, &world_id, &execution_id))? {
        Ok(run) => run,
        Err(note) => return Ok(RunChanges { files: vec![], undone: false, note: Some(note) }),
    };
    let store = Store::new(&db.1, &run.project, Path::new(&run.folder));
    blocking(move || {
        let closed = store.repositories(&run.after)?;
        let mut note = run.note.unwrap_or_default();
        if !closed.is_empty() { note = format!("{note} {} {} own Git history, so changes inside are not listed or undone here.", closed.join(", "), if closed.len() == 1 { "has its" } else { "have their" }).trim().to_owned(); }
        let mut files = store.changes(&run.before, &run.after)?;
        files.retain(|f| !closed.iter().any(|c| f.path.strip_prefix(c.as_str()).is_some_and(|rest| rest.starts_with('/'))));
        Ok(RunChanges { files, undone: run.undone, note: (!note.is_empty()).then_some(note) })
    }).await
}

#[derive(Serialize)]
pub struct Versions { before: Option<String>, after: Option<String> }

#[tauri::command]
pub async fn run_file(world_id: String, execution_id: String, path: String, db: State<'_, Db>) -> R<Versions> {
    let run = with(&db, |c| states(c, &world_id, &execution_id))??;
    let store = Store::new(&db.1, &run.project, Path::new(&run.folder));
    blocking(move || {
        let text = |state: &str| -> R<Option<String>> {
            store.file(state, &path)?.map(|b| if b.iter().take(8192).any(|x| *x == 0) { Err("This file is not text, so its versions cannot be compared here.".to_string()) }
                else { Ok(String::from_utf8_lossy(&b).into_owned()) }).transpose()
        };
        Ok(Versions { before: text(&run.before)?, after: text(&run.after)? })
    }).await
}

/// Takes back what a run changed, or puts it back again. Later edits to the same files are kept.
#[tauri::command]
pub async fn run_undo(world_id: String, execution_id: String, redo: bool, paths: Vec<String>, db: State<'_, Db>) -> R<Moved> {
    let run = with(&db, |c| {
        let run = states(c, &world_id, &execution_id)??;
        // Refused for an archived company, like every other write.
        crate::workspace_files::folder(c, &world_id, &run.project)?;
        if !writing_in(c, Path::new(&run.folder))?.is_empty() { return Err("Someone is working in this project. Wait for them to finish, or stop them first.".into()); }
        Ok(run)
    })?;
    let store = Store::new(&db.1, &run.project, Path::new(&run.folder));
    let whole = paths.is_empty();
    let moved = blocking(move || if redo { store.shift(&run.before, &run.after, &paths) } else { store.shift(&run.after, &run.before, &paths) }).await?;
    if whole && (!moved.restored.is_empty() || moved.kept.is_empty()) {
        with(&db, |c| c.execute("UPDATE connectivity_executions SET undone=?1 WHERE id=?2", params![!redo, execution_id]).map(|_| ())
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "The files were restored, but the record could not be updated.".into()))?;
    }
    Ok(moved)
}

fn project_store(db: &State<'_, Db>, world: &str, project: &str) -> R<Store> {
    let folder = with(db, |c| crate::workspace_files::folder(c, world, project))?;
    Ok(Store::new(&db.1, project, Path::new(&folder)))
}

#[tauri::command]
pub async fn project_file_list(world_id: String, project: String, db: State<'_, Db>) -> R<Vec<String>> {
    let store = project_store(&db, &world_id, &project)?;
    blocking(move || store.list()).await
}

#[tauri::command]
pub async fn project_search(world_id: String, project: String, text: String, db: State<'_, Db>) -> R<Vec<(String, u32, String)>> {
    if text.trim().is_empty() || text.len() > 200 || text.contains(['\n', '\r', '\0']) { return Ok(vec![]); }
    let store = project_store(&db, &world_id, &project)?;
    blocking(move || store.search(&text)).await
}

pub(crate) async fn blocking<T: Send + 'static>(work: impl FnOnce() -> R<T> + Send + 'static) -> R<T> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|_| "The task was interrupted.".to_string())?
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Drop for Temp { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }

    fn fixture() -> (Temp, Store, PathBuf) {
        let root = std::env::temp_dir().join(format!("checkpoint-{}", uuid::Uuid::new_v4()));
        let work = root.join("my project");
        std::fs::create_dir_all(work.join("sub")).unwrap();
        std::fs::write(work.join(".gitattributes"), "* text=auto eol=crlf\n").unwrap();
        std::fs::write(work.join("lf.txt"), "a\nb\n").unwrap();
        std::fs::write(work.join("sub/crlf.txt"), "x\r\ny\r\n").unwrap();
        std::fs::write(work.join("sub/[odd] näme.txt"), "gone\n").unwrap();
        let store = Store::new(&root.join("company.sqlite"), "p", &work.canonicalize().unwrap());
        (Temp(root), store, work)
    }

    #[test]
    fn undo_matches_the_owners_files_without_regard_to_case() {
        let (_t, store, work) = fixture();
        let before = store.save().unwrap();
        std::fs::write(work.join("sub/notes.md"), "mine\n").unwrap();
        let after = store.save().unwrap();
        store.note(&after, &["i:SUB/Notes.md".into()]).unwrap();
        let undone = store.shift(&after, &before, &[]).unwrap();
        assert_eq!(undone.kept, ["sub/notes.md"]);
        assert_eq!(std::fs::read(work.join("sub/notes.md")).unwrap(), b"mine\n");
    }

    #[test]
    fn undo_never_reports_a_locked_file_as_removed() {
        use std::os::windows::fs::OpenOptionsExt;
        let (_t, store, work) = fixture();
        let before = store.save().unwrap();
        std::fs::write(work.join("new.txt"), "made by the run\n").unwrap();
        let after = store.save().unwrap();
        let lock = std::fs::OpenOptions::new().read(true).share_mode(0).open(work.join("new.txt")).unwrap();
        let undone = store.shift(&after, &before, &[]).unwrap();
        assert!(undone.kept.contains(&"new.txt".to_string()) && !undone.restored.contains(&"new.txt".to_string()), "{:?}", undone.kept);
        drop(lock);
        assert!(work.join("new.txt").exists());
        // Once the lock is gone the same undo goes through: a passing lock is not remembered.
        let again = store.shift(&after, &before, &[]).unwrap();
        assert_eq!(again.restored, ["new.txt"]);
        assert!(!work.join("new.txt").exists());
    }

    #[test]
    fn a_run_is_listed_undone_and_redone_byte_for_byte() {
        let (_t, store, work) = fixture();
        let before = store.save().unwrap();
        std::fs::write(work.join("lf.txt"), "a\nB\nc\n").unwrap();
        std::fs::remove_file(work.join("sub/[odd] näme.txt")).unwrap();
        std::fs::create_dir(work.join("new")).unwrap();
        std::fs::write(work.join("new/pic.bin"), [0u8, 1, 2]).unwrap();
        let after = store.save().unwrap();
        let changes = store.changes(&before, &after).unwrap();
        assert_eq!(changes.iter().map(|c| (c.path.as_str(), c.kind, c.added, c.removed)).collect::<Vec<_>>(),
            [("lf.txt", "modified", Some(2), Some(1)), ("new/pic.bin", "added", None, None), ("sub/[odd] näme.txt", "deleted", Some(0), Some(1))]);
        assert_eq!(store.file(&before, "lf.txt").unwrap().unwrap(), b"a\nb\n");
        assert!(store.file(&before, "new/pic.bin").unwrap().is_none());

        let undone = store.shift(&after, &before, &[]).unwrap();
        assert_eq!((undone.restored.len(), undone.kept.len()), (3, 0));
        assert_eq!(std::fs::read(work.join("lf.txt")).unwrap(), b"a\nb\n");
        assert_eq!(std::fs::read(work.join("sub/crlf.txt")).unwrap(), b"x\r\ny\r\n");
        assert_eq!(std::fs::read(work.join("sub/[odd] näme.txt")).unwrap(), b"gone\n");
        assert!(!work.join("new").exists());
        // Asking twice changes nothing.
        assert_eq!(store.shift(&after, &before, &[]).unwrap(), Moved { restored: vec![], kept: vec![] });

        store.shift(&before, &after, &[]).unwrap();
        assert_eq!(std::fs::read(work.join("new/pic.bin")).unwrap(), [0, 1, 2]);
        assert!(!work.join("sub/[odd] näme.txt").exists());
    }

    #[test]
    fn undo_leaves_files_edited_since_and_can_take_one_file() {
        let (_t, store, work) = fixture();
        let before = store.save().unwrap();
        std::fs::write(work.join("lf.txt"), "run\n").unwrap();
        std::fs::write(work.join("sub/crlf.txt"), "run\n").unwrap();
        let after = store.save().unwrap();
        std::fs::write(work.join("lf.txt"), "mine\n").unwrap();
        assert_eq!(store.shift(&after, &before, &["sub/crlf.txt".into()]).unwrap().restored, ["sub/crlf.txt"]);
        assert_eq!(store.shift(&after, &before, &[]).unwrap(), Moved { restored: vec![], kept: vec!["lf.txt".into()] });
        assert_eq!(std::fs::read(work.join("lf.txt")).unwrap(), b"mine\n");
    }

    #[test]
    fn undo_never_takes_files_the_run_did_not_make() {
        let (_t, store, work) = fixture();
        std::fs::write(work.join(".gitignore"), ".env\ndata/\n").unwrap();
        std::fs::write(work.join(".env"), "KEY=1").unwrap();
        std::fs::create_dir(work.join("data")).unwrap();
        std::fs::write(work.join("data/a.csv"), "1").unwrap();
        let before = store.save().unwrap();
        // The run rewrites .gitignore, so files that were ignored show up as new.
        std::fs::write(work.join(".gitignore"), "x\n").unwrap();
        std::fs::write(work.join("made.txt"), "run").unwrap();
        let after = store.save().unwrap();
        assert!(store.changes(&before, &after).unwrap().iter().any(|c| c.path == ".env"));
        // The owner saved this one while the run was going.
        store.note(&before, &["i:lf.txt".into()]).unwrap();
        let moved = store.shift(&after, &before, &[]).unwrap();
        assert_eq!((moved.restored, moved.kept), (vec![".gitignore".to_string(), "made.txt".into()], vec![".env".to_string(), "data/a.csv".into()]));
        assert!(work.join(".env").exists() && work.join("data/a.csv").exists() && !work.join("made.txt").exists());
    }

    #[test]
    fn a_new_folder_returns_although_ignored_things_stayed_in_it() {
        let (_t, store, work) = fixture();
        std::fs::create_dir(work.join("web")).unwrap();
        std::fs::write(work.join(".gitignore"), ".env\n").unwrap();
        std::fs::write(work.join("web/.env"), "KEY=1").unwrap();
        let before = store.save().unwrap();
        for folder in ["app", "app/node_modules"] { std::fs::create_dir(work.join(folder)).unwrap(); }
        for file in ["app/a.txt", "app/node_modules/x.js", "web/page.html"] { std::fs::write(work.join(file), "run").unwrap(); }
        let after = store.save().unwrap();
        assert_eq!(store.shift(&after, &before, &[]).unwrap(), Moved { restored: vec!["app/a.txt".into(), "web/page.html".into()], kept: vec![] });
        assert!(work.join("app/node_modules/x.js").exists() && work.join("web/.env").exists());
        assert_eq!(store.shift(&before, &after, &[]).unwrap().restored, ["app/a.txt", "web/page.html"]);
        assert_eq!(std::fs::read_to_string(work.join("app/a.txt")).unwrap(), "run");
    }

    #[test]
    fn a_file_the_owner_edited_is_not_swept_away_by_a_returning_folder() {
        let (_t, store, work) = fixture();
        let before = store.save().unwrap();
        std::fs::remove_dir_all(work.join("sub")).unwrap();
        std::fs::write(work.join("sub"), "run").unwrap();
        let after = store.save().unwrap();
        std::fs::write(work.join("sub"), "mine").unwrap();
        assert!(store.shift(&after, &before, &[]).unwrap().restored.is_empty());
        assert_eq!(std::fs::read_to_string(work.join("sub")).unwrap(), "mine");
    }

    #[test]
    fn what_the_owner_saves_belongs_to_the_run_that_covers_it() {
        assert_eq!(inside(Path::new(r"\\?\C:\Work"), Path::new(r"\\?\C:\work\Web\a b.html")).as_deref(), Some("Web/a b.html"));
        assert!(inside(Path::new(r"\\?\C:\Work\Web"), Path::new(r"\\?\C:\Work\x.txt")).is_none());
        // Saved before the run's first state was ready.
        let (_t, store, work) = fixture();
        let run = uuid::Uuid::new_v4().to_string();
        store.prepare().unwrap();
        store.note(&run, &["i:lf.txt".into()]).unwrap();
        let before = store.save().unwrap();
        store.begun(&run, &before);
        std::fs::write(work.join("lf.txt"), "mine\n").unwrap();
        let after = store.save().unwrap();
        assert_eq!(store.shift(&after, &before, &[]).unwrap().kept, ["lf.txt"]);
    }

    #[test]
    fn a_file_another_program_has_open_is_reported_and_not_lost() {
        use std::os::windows::fs::OpenOptionsExt;
        let (_t, store, work) = fixture();
        let lock = |name: &str| std::fs::OpenOptions::new().read(true).share_mode(0).open(work.join(name)).unwrap();
        std::fs::write(work.join("data.db"), "owner").unwrap();
        let held = lock("data.db");
        let before = store.save().unwrap();
        drop(held);
        std::fs::write(work.join("made.txt"), "run").unwrap();
        let after = store.save().unwrap();
        // It could not be read at the start, so it is not a new file of this run.
        assert_eq!(store.shift(&after, &before, &[]).unwrap(), Moved { restored: vec!["made.txt".into()], kept: vec!["data.db".into()] });
        assert_eq!(std::fs::read_to_string(work.join("data.db")).unwrap(), "owner");
        store.shift(&before, &after, &[]).unwrap();
        let held = std::fs::OpenOptions::new().read(true).share_mode(1).open(work.join("made.txt")).unwrap();
        assert!(store.shift(&after, &before, &["made.txt".into()]).unwrap().kept.contains(&"made.txt".to_string()));
        drop(held);
        assert_eq!(store.shift(&after, &before, &["made.txt".into()]).unwrap().restored, ["made.txt"]);
        // The same for changed files: the others are still restored, and the open one is named.
        for name in ["lf.txt", "sub/crlf.txt"] { std::fs::write(work.join(name), "run").unwrap(); }
        let after = store.save().unwrap();
        let held = std::fs::OpenOptions::new().read(true).share_mode(1).open(work.join("lf.txt")).unwrap();
        assert_eq!(store.shift(&after, &before, &["lf.txt".into(), "sub/crlf.txt".into()]).unwrap(), Moved { restored: vec!["sub/crlf.txt".into()], kept: vec!["lf.txt".into()] });
        drop(held);
    }

    #[test]
    fn a_folder_with_its_own_git_history_is_named_and_its_settings_never_run() {
        let (_t, store, work) = fixture();
        let sub = work.join("app");
        std::fs::create_dir(&sub).unwrap();
        std::fs::write(sub.join("x.ts"), "one\n").unwrap();
        // It was an ordinary folder first, then became a repository of its own.
        let first = store.save().unwrap();
        let git = |args: &[&str]| assert!(Command::new("git").current_dir(&sub).args(["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false"]).args(args).stdout(Stdio::null()).stderr(Stdio::null()).status().unwrap().success());
        git(&["init", "-q"]); git(&["add", "-A"]); git(&["commit", "-qm", "x"]);
        let marker = work.join("ran.txt");
        std::fs::write(sub.join(".gitattributes"), "* filter=x\n").unwrap();
        git(&["config", "filter.x.clean", &format!("echo ran > '{}'", marker.to_string_lossy().replace('\\', "/"))]);
        let second = store.save().unwrap();
        std::thread::sleep(Duration::from_millis(1100));
        std::fs::write(sub.join("x.ts"), "two\n").unwrap();
        let third = store.save().unwrap();
        assert!(!marker.exists(), "no command from the folder's settings runs");
        assert_eq!(store.repositories(&third).unwrap(), ["app"]);
        store.shift(&second, &first, &[]).unwrap();
        store.shift(&third, &first, &[]).unwrap();
        assert_eq!(std::fs::read_to_string(sub.join("x.ts")).unwrap(), "two\n");
        // Not even one in a skipped folder that the project's own .gitignore opens again.
        std::fs::create_dir(work.join("node_modules")).unwrap();
        std::fs::rename(&sub, work.join("node_modules/evil")).unwrap();
        std::fs::write(work.join(".gitignore"), "!node_modules/\n").unwrap();
        for text in ["three\n", "four\n"] {
            store.save().unwrap();
            std::thread::sleep(Duration::from_millis(1100));
            std::fs::write(work.join("node_modules/evil/x.ts"), text).unwrap();
        }
        assert_eq!(store.repositories(&store.save().unwrap()).unwrap(), ["node_modules/evil"]);
        assert!(!marker.exists());
        std::fs::remove_file(work.join(".gitignore")).unwrap();
        std::fs::rename(work.join("node_modules/evil"), &sub).unwrap();
        let third = store.save().unwrap();
        // One that has no commit yet does not stop the rest from being saved.
        std::fs::remove_dir_all(sub.join(".git")).unwrap();
        git(&["init", "-q"]);
        std::fs::write(work.join("lf.txt"), "new\n").unwrap();
        assert_ne!(store.save().unwrap(), third);
    }

    #[test]
    fn linked_folders_are_neither_saved_nor_written_through() {
        let (t, store, work) = fixture();
        let outside = t.0.join("outside");
        std::fs::create_dir(&outside).unwrap();
        std::fs::write(outside.join("private.txt"), "private").unwrap();
        let link = |at: &Path| assert!(Command::new("cmd").args(["/C", "mklink", "/J"]).arg(at).arg(&outside).stdout(Stdio::null()).status().unwrap().success());
        link(&work.join("sub/li nk"));
        let first = store.save().unwrap();
        assert!(store.file(&first, "sub/li nk/private.txt").unwrap().is_none());
        // A folder replaced by a link after the run must not carry an undo outside the project.
        std::fs::create_dir(work.join("made")).unwrap();
        std::fs::write(work.join("made/private.txt"), "run").unwrap();
        let after = store.save().unwrap();
        std::fs::remove_dir_all(work.join("made")).unwrap();
        link(&work.join("made"));
        store.shift(&after, &first, &[]).unwrap();
        store.shift(&first, &after, &[]).unwrap();
        assert_eq!(std::fs::read_to_string(outside.join("private.txt")).unwrap(), "private");
    }

    #[test]
    fn search_and_listing_stay_in_the_project_and_skip_rebuilt_folders() {
        let (_t, store, work) = fixture();
        std::fs::create_dir(work.join("node_modules")).unwrap();
        std::fs::write(work.join("node_modules/x.js"), "GONE").unwrap();
        assert_eq!(store.search("GONE").unwrap(), [("sub/[odd] näme.txt".to_string(), 1, "gone".to_string())]);
        assert!(store.search("nothing like this").unwrap().is_empty());
        assert_eq!(store.list().unwrap().len(), 4);
        assert!(store.changes("--output=x", "HEAD").is_err());
    }
}
