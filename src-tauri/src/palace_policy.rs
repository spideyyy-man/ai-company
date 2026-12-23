use crate::{with, Db};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::State;
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Policy {
    revision: i64,
    manager_id: Option<String>,
    can_report: bool,
    version_budget: i64,
    #[serde(default)]
    model: String,
}

fn get(c: &Connection, w: &str, e: &str) -> Result<Policy, String> {
    c.query_row("SELECT revision,manager_id,can_report,version_budget,model FROM palace_operating_policy WHERE world_id=?1 AND employee_id=?2",[w,e],|r|
        Ok(Policy{revision:r.get(0)?,manager_id:r.get(1)?,can_report:r.get(2)?,version_budget:r.get(3)?,model:r.get(4)?})).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Employee policy unavailable.".into())
}
fn save(c: &Connection, w: &str, e: &str, p: Policy) -> Result<(), String> {
    let tx = c
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Policy unavailable.")?;
    if !p.model.is_empty() && !crate::palace_local::valid_name(&p.model) {
        return Err("Choose a local model.".into());
    }
    if !(1..=20).contains(&p.version_budget) {
        return Err("Choose a version budget between 1 and 20.".into());
    }
    if let Some(manager) = &p.manager_id {
        let eligible:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees WHERE world_id=?1 AND id=?2 AND status='active')",
            [w,manager],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Manager unavailable.")?;
        if !eligible {
            return Err("Choose an active manager in this world.".into());
        }
        let cycle:bool=tx.query_row("WITH RECURSIVE chain(id) AS (VALUES(?2) UNION SELECT p.manager_id FROM palace_operating_policy p JOIN chain c ON c.id=p.employee_id
            WHERE p.world_id=?1 AND p.manager_id IS NOT NULL) SELECT EXISTS(SELECT 1 FROM chain WHERE id=?3)",params![w,manager,e],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Reporting line unavailable.")?;
        if cycle {
            return Err("This would create a circular reporting line.".into());
        }
    }
    if tx.execute("UPDATE palace_operating_policy SET manager_id=?3,can_report=?4,version_budget=?5,model=?7,revision=revision+1
        WHERE world_id=?1 AND employee_id=?2 AND revision=?6 AND EXISTS (SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)
        AND EXISTS (SELECT 1 FROM palace_employees WHERE world_id=?1 AND id=?2 AND status<>'retired')",
        params![w,e,p.manager_id,p.can_report,p.version_budget,p.revision,p.model]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Policy unavailable.")?!=1{return Err("The policy changed or is read-only. Refresh before saving.".into())}
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to save policy.".into())
}
pub fn authorize_report(c: &Connection, w: &str, e: &str, work: &str) -> Result<(), String> {
    let p = get(c, w, e)?;
    if !p.can_report {
        return Err("Enable the project report tool on the owner's employee profile first.".into());
    }
    let count: i64 = c
        .query_row(
            "SELECT count(*) FROM palace_deliveries WHERE world_id=?1 AND work_id=?2 AND owner=?3",
            [w, work, e],
            |r| r.get(0),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Version budget unavailable.")?;
    if count >= p.version_budget {
        return Err("This employee has used their artifact version budget for this brief.".into());
    }
    Ok(())
}
#[tauri::command]
pub fn palace_policy(world_id: String, id: String, db: State<Db>) -> Result<Policy, String> {
    with(&db, |c| get(c, &world_id, &id))
}
#[tauri::command]
pub fn palace_save_policy(
    world_id: String,
    id: String,
    policy: Policy,
    db: State<Db>,
) -> Result<(), String> {
    with(&db, |c| save(c, &world_id, &id, policy))
}

#[cfg(test)]
#[path = "palace_policy_tests.rs"]
mod tests;
