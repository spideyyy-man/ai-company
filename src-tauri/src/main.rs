#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod backup_snapshot;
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
mod providers;
mod run_history;
mod tasks;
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

/// The project's folder; the first time someone works on a project without one, a folder is made in the app's data folder.
#[tauri::command]
fn company_work_folder(world_id: String, project: String, db: State<Db>) -> R<String> {
    let made = db.1.parent().unwrap_or(std::path::Path::new(".")).join("work").join(&project);
    with(&db, |c| {
        let saved: Option<String> = c
            .query_row("SELECT path FROM project_folders WHERE project_id=?1", [&project], |r| r.get(0))
            .ok();
        // Never swap the owner's chosen folder for an empty one because a drive is briefly missing.
        if let Some(path) = saved {
            return if std::path::Path::new(&path).is_dir() { Ok(path) } else { Err(format!("The project folder {path} is not available. Reconnect it, or choose another in Company settings.")) };
        }
        std::fs::create_dir_all(&made).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not create the project's work folder.".to_string())?;
        palace::set_project_folder(c, &world_id, &project, &made.to_string_lossy())?;
        c.query_row("SELECT path FROM project_folders WHERE project_id=?1", [&project], |r| r.get(0))
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save the project's work folder.".to_string())
    })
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
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let mut dir = app.path().app_local_data_dir()?;
            #[cfg(debug_assertions)]
            if let Some(p) = std::env::var_os("AI_COMPANY_TEST_DIR") {
                dir = PathBuf::from(p)
            }
            std::fs::create_dir_all(&dir)?;
            errlog::init(&dir);
            let path = dir.join("company.sqlite");
            let c = db::open(&path)?;
            // Any process owned by a previous app instance is no longer supervised here.
            // Never pretend it resumed: close the stale ledger entries explicitly.
            c.execute(
                "UPDATE connectivity_executions SET status='interrupted',finished_at=unixepoch(),process_id=NULL,error=COALESCE(error,'App closed while this execution was active.') WHERE status IN ('queued','running')",
                [],
            )?;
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
            company_create_project
        ])
        .build(tauri::generate_context!())
        .expect("AI Company failed to start")
        .run(|_, event| {
            if let tauri::RunEvent::Exit = event {
                connectivity::stop_all_executions();
            }
        });
}
