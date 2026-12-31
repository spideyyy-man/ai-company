#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod agent_feed;
mod backup_snapshot;
mod checkpoints;
mod company;
mod connectivity;
mod db;
mod errlog;
mod device_skills;
mod palace;
mod palace_local;
mod director;
mod operating_instructions;
mod palace_policy;
mod palace_skills;
mod palace_work;
mod preview;
mod providers;
mod run_history;
mod tasks;
mod terminal;
mod terminal_accounts;
mod workforce;
mod workspace_files;
use rusqlite::Connection;
use std::{path::PathBuf, sync::Mutex};
use tauri::{Manager, State};
pub(crate) struct Db(pub(crate) Mutex<Connection>, pub(crate) PathBuf);

type R<T> = Result<T, String>;

fn with<T>(db: &State<Db>, f: impl FnOnce(&Connection) -> R<T>) -> R<T> {
    let conn =
        db.0.lock()
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database is unavailable (lock poisoned); restart the app".to_string())?;
    f(&conn)
}

#[tauri::command]
fn palace_list_worlds(archived: Option<bool>, db: State<Db>) -> R<Vec<palace::World>> {
    with(&db, |c| palace::list(c, archived.unwrap_or(false)))
}

#[tauri::command]
fn palace_create_world(
    id: String,
    name: String,
    description: String,
    template: Option<String>,
    db: State<Db>,
) -> R<palace::World> {
    let departments: &[&str] = match template.as_deref().unwrap_or("it_company") {
        "it_company" => &["Project Management", "Frontend Development", "Backend Engineering",
            "Bug Fixes", "Quality Assurance", "DevOps"],
        "product_studio" => &["UI Design", "UX Research", "Backend Engineering", "Testing & QA"],
        "operations" => &["Operations", "Customer Support", "Finance"],
        "blank" => &[],
        _ => return Err("Choose a supported company template.".into()),
    };
    with(&db, |conn| {
        let tx = conn
            .unchecked_transaction()
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Company creation unavailable.")?;
        let exists: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1)",
                [&id],
                |r| r.get(0),
            )
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Company creation unavailable.")?;
        let world = palace::create(&tx, &id, &name, &description)?;
        if !exists {
            for title in departments {
                tx.execute(
                    "INSERT INTO palace_departments(world_id,id,name) VALUES(?1,?2,?3)",
                    rusqlite::params![id, uuid::Uuid::new_v4().to_string(), title],
                )
                .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to create the starting departments.")?;
            }
        }
        tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to save company.")?;
        Ok(world)
    })
}

#[tauri::command]
fn palace_configure_world(
    id: String,
    revision: i64,
    config: palace::Configuration,
    db: State<Db>,
) -> R<palace::World> {
    with(&db, |c| palace::configure(c, &id, revision, config))
}
#[tauri::command]
fn palace_archive_world(
    id: String,
    revision: i64,
    archived: bool,
    db: State<Db>,
) -> R<palace::World> {
    with(&db, |c| {
        if archived { connectivity::ensure_nothing_running(c, &id, None)?; }
        palace::set_archived(c, &id, revision, archived)
    })
}
#[tauri::command]
fn palace_world_history(id: String, db: State<Db>) -> R<Vec<palace::World>> {
    with(&db, |c| palace::history(c, &id))
}
#[tauri::command]
fn palace_world_projects(
    id: String,
    available: bool,
    db: State<Db>,
) -> R<Vec<palace::ProjectLink>> {
    with(&db, |c| palace::projects(c, &id, available))
}
#[tauri::command]
fn palace_assign_project(id: String, project: String, attach: bool, db: State<Db>) -> R<()> {
    with(&db, |c| palace::assign(c, &id, &project, attach))
}

#[tauri::command]
fn palace_set_project_folder(world_id: String, project: String, folder: String, db: State<Db>) -> R<()> {
    with(&db, |c| palace::set_project_folder(c, &world_id, &project, &folder))
}

/// Where folders for new projects are made: somewhere the owner can find them.
struct WorkRoot(PathBuf);

/// A project's name as a folder name Windows accepts.
fn folder_name(project: &str) -> String {
    let clean: String = project.chars().map(|c| if c.is_control() || "<>:\"/\\|?*".contains(c) { ' ' } else { c }).take(60).collect();
    let clean = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    let clean = clean.trim_matches(['.', ' ']);
    let stem = clean.split('.').next().unwrap_or("").trim().to_ascii_uppercase();
    let numbered = |base: &str| stem.strip_prefix(base).is_some_and(|n| n.len() == 1 && n.bytes().all(|b| b.is_ascii_digit()));
    if clean.is_empty() { "Project".into() }
    else if matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL") || numbered("COM") || numbered("LPT") { format!("Project {clean}") }
    else { clean.into() }
}

/// The project's folder; the first time someone works on a project without one, a folder with its name is made.
#[tauri::command]
fn company_work_folder(world_id: String, project: String, root: State<WorkRoot>, db: State<Db>) -> R<String> {
    with(&db, |c| {
        let path = |c: &Connection| c.query_row("SELECT path FROM project_folders WHERE project_id=?1", [&project], |r| r.get::<_, String>(0));
        // Never swap the owner's chosen folder for an empty one because a drive is briefly missing.
        if let Ok(path) = path(c) {
            return if std::path::Path::new(&path).is_dir() { Ok(path) } else { Err(format!("The project folder {path} is not available. Reconnect it, or choose another in Company settings.")) };
        }
        let name: String = c.query_row("SELECT p.name FROM projects p JOIN palace_world_projects l ON l.project_id=p.id WHERE p.id=?1 AND l.world_id=?2", [&project, &world_id], |r| r.get(0))
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "This project is not in this company.".to_string())?;
        let failed = |e: std::io::Error| { crate::errlog::record(&e, file!(), line!()); "Could not create the project's work folder.".to_string() };
        std::fs::create_dir_all(&root.0).map_err(failed)?;
        let name = folder_name(&name);
        // A folder that is already there may be someone else's work, so a new one is always made.
        let mut number = 1;
        let made = loop {
            let made = root.0.join(if number == 1 { name.clone() } else { format!("{name} {number}") });
            match std::fs::create_dir(&made) {
                Ok(()) => break made,
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists && number < 1000 => number += 1,
                Err(e) => return Err(failed(e)),
            }
        };
        palace::set_project_folder(c, &world_id, &project, &made.to_string_lossy())?;
        path(c).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save the project's work folder.".to_string())
    })
}

#[tauri::command]
fn show_project_folder(world_id: String, project: String, db: State<Db>) -> R<()> {
    let folder = with(&db, |c| workspace_files::folder(c, &world_id, &project))?;
    std::process::Command::new("explorer").arg(folder.strip_prefix(r"\\?\").unwrap_or(&folder)).spawn().map(|_| ()).map_err(|_| "Could not open the folder.".into())
}

/// Read-only listing of a project's folder, confined to that folder (see workspace_files.rs).
#[tauri::command]
fn palace_project_files(world_id: String, project: String, path: String, db: State<Db>) -> R<Vec<workspace_files::WorkspaceEntry>> {
    with(&db, |c| workspace_files::list(c, &world_id, &project, &path))
}

/// Read-only view of one text file in a project's folder, confined the same way.
#[tauri::command]
fn palace_project_file(world_id: String, project: String, path: String, db: State<Db>) -> R<workspace_files::FileContent> {
    with(&db, |c| workspace_files::read(c, &world_id, &project, &path))
}

/// Saves an edited file; false means it changed on disk since it was opened, and nothing was written.
#[tauri::command]
fn palace_save_project_file(world_id: String, project: String, path: String, expected: String, content: String, db: State<Db>) -> R<bool> {
    let saved = with(&db, |c| workspace_files::save(c, &world_id, &project, &path, &expected, &content))?;
    if saved { checkpoints::made_by_owner(&db, &world_id, &project, &path); }
    Ok(saved)
}

#[tauri::command]
fn palace_create_project_entry(world_id: String, project: String, path: String, folder: bool, db: State<Db>) -> R<()> {
    with(&db, |c| workspace_files::create(c, &world_id, &project, &path, folder))?;
    if !folder { checkpoints::made_by_owner(&db, &world_id, &project, &path); }
    Ok(())
}

/// The folder the owner picks in the Windows dialog, or nothing when they close it.
#[tauri::command]
async fn choose_folder(window: tauri::WebviewWindow) -> R<Option<String>> {
    checkpoints::blocking(move || Ok(rfd::FileDialog::new().set_parent(&window).pick_folder().map(|p| p.to_string_lossy().into_owned()))).await
}

static UNSAVED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static ASKING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// The page tells whether closing now would lose typed text; Windows does not ask the page itself.
#[tauri::command]
fn set_unsaved(unsaved: bool) { UNSAVED.store(unsaved, std::sync::atomic::Ordering::Relaxed); }

/// What closing now would interrupt, or None when nothing would be lost.
fn closing_question(working: usize, unsaved: bool) -> Option<String> {
    let mut parts = Vec::new();
    if unsaved { parts.push("You have changes that are not saved. Closing loses them.".to_string()); }
    if working > 0 {
        parts.push(format!("{} still working. Closing stops them; what they saved stays, and you can continue the work next time.", if working == 1 { "One employee is".to_string() } else { format!("{working} employees are") }));
    }
    (!parts.is_empty()).then(|| parts.join("\n\n"))
}

async fn worker<T: Send + 'static>(
    path: PathBuf,
    f: impl FnOnce(&Connection) -> R<T> + Send + 'static,
) -> R<T> {
    tauri::async_runtime::spawn_blocking(move || f(&db::open(&path).map_err(|e| e.to_string())?))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn company_create_project(world_id: String, name: String, db: State<Db>) -> R<String> {
    with(&db, |c| {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 120 {
            return Err("Enter a project name of 1–120 characters.".into());
        }
        let tx = c.unchecked_transaction().map_err(|e| e.to_string())?;
        let active: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)",
                [&world_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if !active {
            return Err("Open an active company.".into());
        }
        let id = uuid::Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO projects(id,name) VALUES(?1,?2)",
            [&id, &name.to_string()],
        )
        .map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO palace_world_projects(world_id,project_id) VALUES(?1,?2)",
            [&world_id, &id],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(id)
    })
}
/// The open lock file, or None while another AI Company uses this data folder.
fn only_one(dir: &std::path::Path) -> Option<std::fs::File> {
    let file = std::fs::OpenOptions::new().create(true).truncate(false).write(true).open(dir.join("open.lock")).ok()?;
    file.try_lock().ok().map(|_| file)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let mut dir = app.path().app_local_data_dir()?;
            #[cfg(debug_assertions)]
            if let Some(p) = std::env::var_os("AI_COMPANY_TEST_DIR") {
                dir = PathBuf::from(p)
            }
            std::fs::create_dir_all(&dir)?;
            // Held until this process ends. A second one would take the first one's running work for abandoned.
            let mut alone = only_one(&dir);
            for _ in 0..10 { if alone.is_some() { break; } std::thread::sleep(std::time::Duration::from_millis(300)); alone = only_one(&dir); }
            let Some(alone) = alone else {
                rfd::MessageDialog::new().set_title("AI Company").set_description("AI Company is already open. You will find it on the taskbar.").show();
                std::process::exit(0);
            };
            app.manage(alone);
            errlog::init(&dir);
            let path = dir.join("company.sqlite");
            let c = db::open(&path)?;
            // Any process owned by a previous app instance is no longer supervised here.
            // Never pretend it resumed: close the stale ledger entries explicitly.
            c.execute(
                "UPDATE connectivity_executions SET status='interrupted',finished_at=unixepoch(),process_id=NULL,error=COALESCE(error,'App closed while this execution was active.') WHERE status IN ('queued','running')",
                [],
            )?;
            let unfinished = path.clone();
            std::thread::spawn(move || checkpoints::finish_interrupted(&unfinished));
            #[allow(unused_mut)]
            let mut root = app.path().home_dir()?.join("AI Company");
            #[cfg(debug_assertions)]
            if std::env::var_os("AI_COMPANY_TEST_DIR").is_some() { root = dir.join("work") }
            app.manage(WorkRoot(root));
            app.manage(Db(Mutex::new(c), path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            backup_snapshot::database_backup,
            backup_snapshot::database_recover_copy,
            palace_list_worlds,
            palace_create_world,
            palace_configure_world,
            palace_archive_world,
            palace_world_history,
            palace_world_projects,
            palace_assign_project,
            palace_set_project_folder,
            company_work_folder,
            palace_project_files,
            palace_project_file,
            palace_save_project_file,
            palace_create_project_entry,
            choose_folder,
            show_project_folder,
            checkpoints::run_changes,
            checkpoints::run_file,
            checkpoints::run_undo,
            checkpoints::project_file_list,
            checkpoints::project_search,
            terminal::terminal_open,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_close,
            preview::preview_start,
            preview::preview_open_browser,
            workforce::campus_snapshot,
            workforce::palace_roster,
            workforce::palace_create_department,
            workforce::palace_configure_department,
            workforce::palace_set_department_head,
            workforce::palace_save_employee,
            workforce::palace_transition_employee,
            workforce::palace_employee_history,
            workforce::palace_department_history,
            company::company_connections,
            company::company_areas,
            company::company_assign_area,
            palace_skills::palace_skill_checks,
            palace_skills::palace_change_skill,
            palace_local::palace_local_models,
            director::director_history,
            director::director_turn,
            palace_work::project_plan::project_plan,
            palace_work::project_plan::save_project_plan,
            palace_work::project_plan::delegate_project_plan,
            operating_instructions::get_instructions,
            operating_instructions::save_instructions,
            device_skills::device_skill_library,
            device_skills::department_device_skills,
            device_skills::set_department_device_skills,
            palace_local::palace_local_draft,
            palace_policy::palace_policy,
            palace_policy::palace_save_policy,
            palace_work::palace_board,
            palace_work::palace_delegate,
            palace_work::assignment::palace_edit_work,
            palace_work::company_delegate_route,
            palace_work::palace_work_action,
            palace_work::palace_submit_run,
            terminal_accounts::terminal_account_status,
            terminal_accounts::terminal_account_login,
            providers::codex_connection_status,
            providers::provider_connect,
            providers::provider_disconnect,
            providers::provider_accounts,
            connectivity::connectivity_accounts,
            connectivity::connectivity_add_api_account,
            connectivity::connectivity_validate_api_account,
            connectivity::connectivity_generate,
            connectivity::connectivity_create_cli_account,
            connectivity::connectivity_use_device_account,
            connectivity::connectivity_cli_login,
            connectivity::connectivity_cli_status,
            connectivity::connectivity_models,
            connectivity::connectivity_set_model_enabled,
            connectivity::connectivity_grant_employee_account,
            connectivity::connectivity_revoke_employee_account,
            connectivity::connectivity_employee_accounts,
            connectivity::connectivity_run_cli,
            connectivity::connectivity_cancel_cli_execution,
            connectivity::connectivity_execution_output,
            connectivity::connectivity_execution_history,
            run_history::connectivity_execution_page,
            connectivity::connectivity_save_employee_memory,
            connectivity::connectivity_employee_memory,
            connectivity::connectivity_archive_employee_memory,
            connectivity::connectivity_remove_account,
            company_create_project,
            set_unsaved
        ])
        .build(tauri::generate_context!())
        .expect("AI Company failed to start")
        .run(|app, event| {
            if let tauri::RunEvent::WindowEvent { event: tauri::WindowEvent::CloseRequested { api, .. }, .. } = &event {
                if let Some(question) = closing_question(connectivity::running_count(), UNSAVED.load(std::sync::atomic::Ordering::Relaxed)) {
                    api.prevent_close();
                    if ASKING.swap(true, std::sync::atomic::Ordering::Relaxed) { return; }
                    let handle = app.clone();
                    std::thread::spawn(move || {
                        let mut ask = rfd::MessageDialog::new().set_title("Close AI Company?").set_description(question)
                            .set_buttons(rfd::MessageButtons::OkCancelCustom("Close anyway".into(), "Stay".into()));
                        if let Some(window) = handle.get_webview_window("main") { ask = ask.set_parent(&window); }
                        let close = ask.show() == rfd::MessageDialogResult::Custom("Close anyway".into());
                        ASKING.store(false, std::sync::atomic::Ordering::Relaxed);
                        if close { handle.exit(0) }
                    });
                }
            }
            if let tauri::RunEvent::Exit = event {
                connectivity::stop_all_executions();
                terminal::close_all();
                // Each stopped run still saves what it changed, so the owner can see and undo it next time.
                let start = std::time::Instant::now();
                while connectivity::running_count() > 0 && start.elapsed().as_secs() < 20 { std::thread::sleep(std::time::Duration::from_millis(50)); }
            }
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn closing_asks_only_when_something_would_be_lost() {
        use super::closing_question as ask;
        assert_eq!(ask(0, false), None);
        assert!(ask(0, true).unwrap().contains("not saved"));
        assert!(ask(1, false).unwrap().starts_with("One employee is still working"));
        assert!(ask(2, true).unwrap().contains("not saved") && ask(2, true).unwrap().contains("2 employees are"));
    }

    #[test]
    fn project_names_become_safe_folder_names() {
        for (name, folder) in [("Website", "Website"), (" a/b:c ", "a b c"), ("..", "Project"), ("nul.txt", "Project nul.txt"), ("com1", "Project com1"), ("Company", "Company"), ("Café 2.0.", "Café 2.0")] {
            assert_eq!(super::folder_name(name), folder);
        }
    }
}
