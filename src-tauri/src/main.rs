#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod providers;mod db;mod tasks;mod company;mod palace;mod workforce;mod palace_work;mod palace_policy;mod palace_local;mod palace_skills;
use std::{sync::Mutex,path::PathBuf};use rusqlite::Connection;use tauri::{Manager,State};
struct Db(Mutex<Connection>, PathBuf);

type R<T> = Result<T, String>;

fn with<T>(db: &State<Db>, f: impl FnOnce(&Connection) -> R<T>) -> R<T> {
    let conn = db.0.lock().map_err(|_| "Database is unavailable (lock poisoned); restart the app".to_string())?;
    f(&conn)
}

#[tauri::command]
fn palace_list_worlds(archived: Option<bool>, db: State<Db>) -> R<Vec<palace::World>> {
    with(&db, |c| palace::list(c, archived.unwrap_or(false)))
}

#[tauri::command]
fn palace_create_world(id: String, name: String, description: String, db: State<Db>) -> R<palace::World> {
    with(&db, |conn| {
        let tx=conn.unchecked_transaction().map_err(|_|"Company creation unavailable.")?;
        let exists:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1)",[&id],|r|r.get(0)).map_err(|_|"Company creation unavailable.")?;
        let world=palace::create(&tx,&id,&name,&description)?;
        if !exists {for title in ["UI Design","UX Research","Backend Engineering","Testing & QA"]{
            tx.execute("INSERT INTO palace_departments(world_id,id,name) VALUES(?1,?2,?3)",rusqlite::params![id,uuid::Uuid::new_v4().to_string(),title]).map_err(|_|"Unable to create the starting departments.")?;
        }}
        tx.commit().map_err(|_|"Unable to save company.")?;Ok(world)
    })
}

#[tauri::command]
fn palace_configure_world(id: String, revision: i64, config: palace::Configuration, db: State<Db>) -> R<palace::World> {
    with(&db, |c| palace::configure(c, &id, revision, config))
}
#[tauri::command]
fn palace_archive_world(id: String, revision: i64, archived: bool, db: State<Db>) -> R<palace::World> {
    with(&db, |c| palace::set_archived(c, &id, revision, archived))
}
#[tauri::command]
fn palace_world_history(id: String, db: State<Db>) -> R<Vec<palace::World>> {
    with(&db, |c| palace::history(c, &id))
}
#[tauri::command]
fn palace_world_projects(id: String, available: bool, db: State<Db>) -> R<Vec<palace::ProjectLink>> {
    with(&db, |c| palace::projects(c, &id, available))
}
#[tauri::command]
fn palace_assign_project(id: String, project: String, attach: bool, db: State<Db>) -> R<()> {
    with(&db, |c| palace::assign(c, &id, &project, attach))
}

async fn worker<T: Send + 'static>(path: PathBuf, f: impl FnOnce(&Connection) -> R<T> + Send + 'static) -> R<T> {
    tauri::async_runtime::spawn_blocking(move || f(&db::open(&path).map_err(|e| e.to_string())?)).await.map_err(|e| e.to_string())?
}


#[tauri::command]fn company_create_project(world_id:String,name:String,db:State<Db>)->R<String>{with(&db,|c|{let name=name.trim();if name.is_empty()||name.chars().count()>120{return Err("Enter a project name of 1–120 characters.".into())}let tx=c.unchecked_transaction().map_err(|e|e.to_string())?;let active:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)",[&world_id],|r|r.get(0)).map_err(|e|e.to_string())?;if !active{return Err("Open an active company.".into())}let id=uuid::Uuid::new_v4().to_string();tx.execute("INSERT INTO projects(id,name) VALUES(?1,?2)",[&id,&name.to_string()]).map_err(|e|e.to_string())?;tx.execute("INSERT INTO palace_world_projects(world_id,project_id) VALUES(?1,?2)",[&world_id,&id]).map_err(|e|e.to_string())?;tx.commit().map_err(|e|e.to_string())?;Ok(id)})}
fn main(){tauri::Builder::default().setup(|app|{let mut dir=app.path().app_local_data_dir()?;#[cfg(debug_assertions)] if let Some(p)=std::env::var_os("AI_COMPANY_TEST_DIR"){dir=PathBuf::from(p)}std::fs::create_dir_all(&dir)?;let path=dir.join("company.sqlite");let c=db::open(&path)?;app.manage(Db(Mutex::new(c),path));Ok(())}).invoke_handler(tauri::generate_handler![
            palace_list_worlds, palace_create_world, palace_configure_world, palace_archive_world,
            palace_world_history, palace_world_projects, palace_assign_project,
            workforce::palace_roster, workforce::palace_create_department, workforce::palace_configure_department,
            workforce::palace_save_employee, workforce::palace_transition_employee, workforce::palace_employee_history,
            workforce::palace_department_history,
            company::company_connections, company::company_areas, company::company_assign_area, palace_skills::palace_skill_checks, palace_skills::palace_change_skill,
            palace_local::palace_local_models, palace_local::palace_local_draft,
            palace_policy::palace_policy, palace_policy::palace_save_policy, palace_work::palace_board, palace_work::palace_delegate, palace_work::palace_work_action,
            providers::codex_connection_status,providers::provider_connect,providers::provider_disconnect,providers::provider_accounts,company_create_project]).run(tauri::generate_context!()).expect("AI Company failed to start");}
