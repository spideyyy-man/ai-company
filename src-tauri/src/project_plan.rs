//! One editable route per linked project. A saved revision creates at most one assignment.
use super::*;

#[derive(Serialize)]
pub struct Plan {
    pub(super) revision: i64,
    pub(super) id: String,
    contract: Contract,
    stages: Vec<StageSpec>,
}

pub(super) fn load(c: &Connection, w: &str, p: &str) -> R<Option<Plan>> {
    linked(c, w, p)?;
    c.execute_batch("CREATE TABLE IF NOT EXISTS project_plans(
        revision INTEGER PRIMARY KEY AUTOINCREMENT,
        world TEXT NOT NULL, project TEXT NOT NULL, request TEXT NOT NULL UNIQUE,
        draft TEXT NOT NULL, UNIQUE(world,project),
        FOREIGN KEY(world,project) REFERENCES palace_world_projects(world_id,project_id) ON DELETE CASCADE
    );").map_err(db_error)?;
    let row: Option<(i64, String, String)> = c
        .query_row(
            "SELECT revision,request,draft FROM project_plans WHERE world=? AND project=?",
            [w, p],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
        .map_err(db_error)?;
    row.map(|(revision, id, data)| {
        let (contract, stages): (Contract, Vec<StageSpec>) =
            serde_json::from_str(&data).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cannot read the saved plan.")?;
        if contract.project != p {
            return Err("Project mismatch.".into());
        }
        Ok(Plan {
            revision,
            id,
            contract,
            stages,
        })
    })
    .transpose()
}

const CHANGED: &str = "This plan changed. Copy your edits, then reload the saved plan.";

pub(super) fn save(
    c: &Connection,
    w: &str,
    revision: i64,
    contract: Contract,
    stages: &[StageSpec],
) -> R<Plan> {
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let p = &contract.project;
    if load(&tx, w, p)?.map_or(0, |row| row.revision) != revision {
        return Err(CHANGED.into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    assignment::validate_details(
        &tx,
        w,
        &id,
        contract
            .details
            .as_ref()
            .ok_or("Complete the assignment fields.")?,
    )?;
    for (value, limit) in [(&contract.title, 200), (&contract.criteria, 1500)] {
        if value.trim().is_empty() || value.contains('\0') || value.chars().count() > limit {
            return Err("Check the plan title and criteria.".into());
        }
    }
    if !(2..=8).contains(&stages.len())
        || contract.owner != stages[0].owner
        || contract.contributor.is_some()
    {
        return Err("Use two to eight stages with one accountable owner each.".into());
    }
    let mut teams = std::collections::HashSet::new();
    for stage in stages {
        if !teams.insert(&stage.department_id)
            || stage.title.trim().is_empty()
            || stage.title.contains('\0')
            || stage.title.chars().count() > 160
        {
            return Err("Choose distinct departments and give each a task.".into());
        }
        stage_owner(&tx, w, &stage.department_id, &stage.owner)?;
    }
    // No capacity reservation or project permissions granted. Recheck both at delegation.
    let data = serde_json::to_string(&(&contract, stages)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Invalid plan.")?;
    tx.execute(
        "INSERT OR REPLACE INTO project_plans(world,project,request,draft) VALUES(?,?,?,?)",
        params![w, p, id, data],
    )
    .map_err(db_error)?;
    let saved = load(&tx, w, p)?.ok_or(CHANGED)?;
    tx.commit().map_err(db_error)?;
    Ok(saved)
}

pub(super) fn dispatch(c: &Connection, w: &str, p: &str, revision: i64) -> R<()> {
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let plan = load(&tx, w, p)?
        .filter(|row| row.revision == revision)
        .ok_or(CHANGED)?;
    insert_work(&tx, w, &plan.id, plan.contract, &plan.stages)?;
    tx.commit().map_err(db_error)
}

#[tauri::command]
pub fn project_plan(db: State<Db>, world_id: String, project: String) -> R<Option<Plan>> {
    with(&db, |c| load(c, &world_id, &project))
}
#[tauri::command]
pub fn save_project_plan(
    db: State<Db>,
    world_id: String,
    revision: i64,
    contract: Contract,
    stages: Vec<StageSpec>,
) -> R<Plan> {
    with(&db, |c| save(c, &world_id, revision, contract, &stages))
}
#[tauri::command]
pub fn delegate_project_plan(
    db: State<Db>,
    world_id: String,
    project: String,
    revision: i64,
) -> R<()> {
    with(&db, |c| dispatch(c, &world_id, &project, revision))
}
