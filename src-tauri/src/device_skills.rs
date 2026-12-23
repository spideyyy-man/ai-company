//! Skills from the user's Claude skill library (~/.claude/skills), chosen per company or department.
//! A Claude Code run gets copies staged outside the project folder and passed with --add-dir;
//! the copies are removed when the run ends. Codex runs do not load these skills.
use crate::{with, Db};
use rusqlite::{params, Connection};
use serde::Serialize;
use std::{fs, path::{Path, PathBuf}};
use tauri::State;

const MAX_CHOSEN: usize = 24;
const MAX_FILES: usize = 4000;
const MAX_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Serialize, Debug, PartialEq)]
pub struct DeviceSkill { pub name: String, pub description: String }

fn library() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(|h| PathBuf::from(h).join(".claude").join("skills"))
}

/// A plain folder name: no separators, no leading dot (so no "." or ".."), at most 64 characters.
fn valid(name: &str) -> bool {
    !name.is_empty() && name.len() <= 64 && !name.starts_with('.') && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
}

fn describe(text: &str) -> String {
    let mut lines = text.lines();
    if lines.next().map(str::trim) != Some("---") { return String::new(); }
    let mut folded: Option<String> = None;
    for line in lines {
        if line.trim() == "---" { break; }
        if let Some(text) = folded.as_mut() {
            if line.starts_with([' ', '\t']) { text.push(' '); text.push_str(line.trim()); continue; }
            break;
        }
        if let Some(v) = line.strip_prefix("description:") {
            let v = v.trim();
            if matches!(v, "" | ">" | "|" | ">-" | "|-") { folded = Some(String::new()); continue; }
            folded = Some(v.trim_matches(|c| c == '"' || c == '\'').to_string());
            break;
        }
    }
    folded.unwrap_or_default().trim().chars().take(240).collect()
}

fn list_in(root: &Path) -> Vec<DeviceSkill> {
    let Ok(dir) = fs::read_dir(root) else { return vec![] };
    let mut out: Vec<DeviceSkill> = dir.flatten().filter_map(|e| {
        let name = e.file_name().into_string().ok()?;
        if !valid(&name) { return None; }
        let text = fs::read_to_string(e.path().join("SKILL.md")).ok()?;
        Some(DeviceSkill { description: describe(&text), name })
    }).collect();
    out.sort_by_key(|s| s.name.to_lowercase());
    out
}

fn get(c: &Connection, w: &str, d: &str) -> Result<Vec<String>, String> {
    crate::operating_instructions::validate_scope(c, w, d)?;
    let mut s = c.prepare("SELECT skill FROM department_device_skills WHERE world_id=?1 AND department_id=?2 ORDER BY skill").inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Skills unavailable.")?;
    let rows = s.query_map(params![w, d], |r| r.get(0)).and_then(|r| r.collect()).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Skills unavailable.".into());
    rows
}

fn set_in(c: &Connection, w: &str, d: &str, skills: &[String], root: &Path) -> Result<(), String> {
    crate::operating_instructions::validate_scope(c, w, d)?;
    if skills.len() > MAX_CHOSEN { return Err(format!("Choose up to {MAX_CHOSEN} skills.")); }
    for name in skills {
        if !valid(name) || !root.join(name).join("SKILL.md").is_file() { return Err("A chosen skill is not in your skill library.".into()); }
    }
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save skills.")?;
    tx.execute("DELETE FROM department_device_skills WHERE world_id=?1 AND department_id=?2", params![w, d]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save skills.")?;
    for name in skills {
        tx.execute("INSERT OR IGNORE INTO department_device_skills(world_id,department_id,skill) VALUES(?1,?2,?3)", params![w, d, name]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save skills.")?;
    }
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save skills.".into())
}

/// Company-wide and department skills for an active employee.
pub(crate) fn chosen_for_employee(c: &Connection, w: &str, employee: &str) -> Result<Vec<String>, String> {
    let mut s = c.prepare("SELECT DISTINCT s.skill FROM department_device_skills s JOIN palace_employees e ON e.world_id=s.world_id
        WHERE s.world_id=?1 AND e.id=?2 AND s.department_id IN ('',e.department_id) ORDER BY s.skill").inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Skills unavailable.")?;
    let rows = s.query_map(params![w, employee], |r| r.get(0)).and_then(|r| r.collect()).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Skills unavailable.".into());
    rows
}

/// Removes the staged copies when dropped, whether the run finished, failed or was stopped.
pub(crate) struct Staged(pub PathBuf);
impl Drop for Staged {
    fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); }
}

pub(crate) fn stage(skills: &[String], into: PathBuf) -> Result<Option<Staged>, String> {
    if skills.is_empty() { return Ok(None); }
    let root = library().ok_or("Your skill library is unavailable.")?;
    stage_from(&root, skills, into).map(Some)
}

fn stage_from(root: &Path, skills: &[String], into: PathBuf) -> Result<Staged, String> {
    let staged = Staged(into);
    let target = staged.0.join(".claude").join("skills");
    let mut budget = (MAX_FILES, MAX_BYTES);
    for name in skills.iter().filter(|n| valid(n)) {
        let from = root.join(name);
        if !from.join("SKILL.md").is_file() { return Err(format!("The skill {name} is no longer in your skill library.")); }
        copy(&from, &target.join(name), &mut budget).map_err(|why| format!("Could not prepare the skill {name}: {why}"))?;
    }
    Ok(staged)
}

fn copy(from: &Path, to: &Path, budget: &mut (usize, u64)) -> Result<(), &'static str> {
    fs::create_dir_all(to).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "a folder could not be created.")?;
    for entry in fs::read_dir(from).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "it could not be read.")?.flatten() {
        let kind = entry.file_type().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "it could not be read.")?;
        let name = entry.file_name();
        // Links inside a skill could reach anywhere on the device, so they are not followed.
        if kind.is_symlink() || name == ".git" || name == "node_modules" { continue; }
        if kind.is_dir() { copy(&entry.path(), &to.join(&name), budget)?; continue; }
        let len = entry.metadata().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "it could not be read.")?.len();
        if budget.0 == 0 || len > budget.1 { return Err("the chosen skills are too large (4,000 files or 64 MB in total)."); }
        budget.0 -= 1;
        budget.1 -= len;
        fs::copy(entry.path(), to.join(&name)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "a file could not be copied.")?;
    }
    Ok(())
}

#[tauri::command]
pub fn device_skill_library() -> Result<Vec<DeviceSkill>, String> {
    Ok(library().map(|r| list_in(&r)).unwrap_or_default())
}
#[tauri::command]
pub fn department_device_skills(world_id: String, department_id: String, db: State<Db>) -> Result<Vec<String>, String> {
    with(&db, |c| get(c, &world_id, &department_id))
}
#[tauri::command]
pub fn set_department_device_skills(world_id: String, department_id: String, skills: Vec<String>, db: State<Db>) -> Result<(), String> {
    let root = library().ok_or("Your skill library is unavailable.")?;
    with(&db, |c| set_in(c, &world_id, &department_id, &skills, &root))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TempDir(PathBuf);
    impl TempDir { fn path(&self) -> &Path { &self.0 } }
    impl Drop for TempDir { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); } }
    fn tempdir() -> TempDir {
        let p = std::env::temp_dir().join(format!("device-skills-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&p).unwrap();
        TempDir(p)
    }

    fn library_fixture() -> TempDir {
        let t = tempdir();
        let skill = t.path().join("pdf");
        fs::create_dir_all(skill.join("scripts")).unwrap();
        fs::write(skill.join("SKILL.md"), "---\nname: pdf\ndescription: >\n  Read and\n  fill PDFs.\n---\nBody").unwrap();
        fs::write(skill.join("scripts/run.py"), "print(1)").unwrap();
        fs::create_dir_all(skill.join(".git")).unwrap();
        fs::write(skill.join(".git/config"), "x").unwrap();
        fs::create_dir_all(t.path().join("design")).unwrap();
        fs::write(t.path().join("design/SKILL.md"), "---\ndescription: \"Design pages\"\n---\n").unwrap();
        fs::create_dir_all(t.path().join("not-a-skill")).unwrap();
        fs::create_dir_all(t.path().join(".trash/old")).unwrap();
        t
    }

    #[test]
    fn library_lists_skill_folders_with_their_descriptions() {
        let t = library_fixture();
        assert_eq!(list_in(t.path()), vec![
            DeviceSkill { name: "design".into(), description: "Design pages".into() },
            DeviceSkill { name: "pdf".into(), description: "Read and fill PDFs.".into() },
        ]);
        for bad in ["", ".", "..", "../x", "a/b", "a\\b", ".trash", "C:x"] { assert!(!valid(bad), "{bad}"); }
    }

    #[test]
    fn choices_are_scoped_validated_and_reach_the_employee() {
        let t = library_fixture();
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','W',''),('w2','W2','');
            INSERT INTO palace_departments(world_id,id,name) VALUES('w','eng','Engineering'),('w','ops','Operations');").unwrap();
        c.execute("INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason) VALUES('w','e1','eng','Ada','Dev','','',1,'active','')", []).unwrap();
        set_in(&c, "w", "", &["design".into()], t.path()).unwrap();
        set_in(&c, "w", "eng", &["pdf".into(), "design".into()], t.path()).unwrap();
        set_in(&c, "w", "ops", &["pdf".into()], t.path()).unwrap();
        assert_eq!(get(&c, "w", "eng").unwrap(), ["design", "pdf"]);
        assert_eq!(chosen_for_employee(&c, "w", "e1").unwrap(), ["design", "pdf"]);
        for bad in ["not-a-skill", "..", "../pdf", "missing"] {
            assert!(set_in(&c, "w", "eng", &[bad.into()], t.path()).is_err(), "{bad}");
        }
        assert!(set_in(&c, "w", "nope", &["pdf".into()], t.path()).is_err(), "unknown department");
        assert!(set_in(&c, "w2", "eng", &["pdf".into()], t.path()).is_err(), "department of another company");
        assert!(set_in(&c, "w", "eng", &vec!["pdf".to_string(); MAX_CHOSEN + 1], t.path()).is_err());
        set_in(&c, "w", "eng", &[], t.path()).unwrap();
        assert_eq!(chosen_for_employee(&c, "w", "e1").unwrap(), ["design"]);
    }

    #[test]
    fn staging_copies_skills_without_git_and_removes_them_afterwards() {
        let t = library_fixture();
        let out = tempdir();
        let dir = out.path().join("run");
        let staged = stage_from(t.path(), &["pdf".into()], dir.clone()).unwrap();
        let skill = dir.join(".claude/skills/pdf");
        assert!(skill.join("SKILL.md").is_file() && skill.join("scripts/run.py").is_file());
        assert!(!skill.join(".git").exists());
        drop(staged);
        assert!(!dir.exists());
        assert!(stage_from(t.path(), &["missing".into()], out.path().join("run2")).is_err());
        assert!(!out.path().join("run2").exists(), "a failed stage cleans up");
    }

    #[cfg(windows)]
    #[test]
    fn staging_does_not_follow_links_inside_a_skill() {
        let t = library_fixture();
        let outside = tempdir();
        fs::write(outside.path().join("secret.txt"), "secret").unwrap();
        let link = t.path().join("pdf").join("linked");
        let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&link).arg(outside.path()).output().unwrap();
        assert!(made.status.success());
        let out = tempdir();
        let _staged = stage_from(t.path(), &["pdf".into()], out.path().join("run")).unwrap();
        assert!(!out.path().join("run/.claude/skills/pdf/linked").exists());
    }
}
