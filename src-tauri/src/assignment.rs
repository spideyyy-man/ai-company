use super::{db_error, eligible, linked, stage_owner, with, Db, R};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Serialize, Deserialize, Clone)]
#[serde(deny_unknown_fields)]
pub struct Details {
    pub(super) version: u8,
    pub(super) brief: String,
    #[serde(default)]
    pub(super) inputs: String,
    pub(super) deliverable: String,
    pub(super) priority: String,
    #[serde(default)]
    pub(super) dependencies: Vec<String>,
}

fn field(s: &str, limit: usize, label: &str) -> R<()> {
    if s.trim().is_empty() || s.chars().count() > limit || s.contains('\0') {
        return Err(format!("{label} must contain 1–{limit} characters."));
    }
    Ok(())
}

pub(super) fn validate_details(c: &Connection, w: &str, id: &str, details: &Details) -> R<()> {
    if details.version != 1 {
        return Err("Unsupported assignment contract version.".into());
    }
    field(&details.brief, 3000, "Brief")?;
    field(&details.deliverable, 1000, "Expected deliverable")?;
    if details.inputs.chars().count() > 2000 || details.inputs.contains('\0') {
        return Err("Inputs are limited to 2000 characters.".into());
    }
    if !matches!(details.priority.as_str(), "low" | "normal" | "high") {
        return Err("Choose low, normal or high priority.".into());
    }
    let mut seen = std::collections::HashSet::new();
    if details.dependencies.len() > 32 {
        return Err("Choose up to 32 dependencies.".into());
    }
    for required in &details.dependencies {
        if required == id || !seen.insert(required) {
            return Err("Choose distinct dependencies other than this assignment.".into());
        }
        if !c
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM palace_work WHERE world_id=?1 AND id=?2)",
                params![w, required],
                |r| r.get::<_, bool>(0),
            )
            .map_err(db_error)?
        {
            return Err("Dependency is unavailable in this company.".into());
        }
    }
    Ok(())
}

pub(super) fn record(c: &Connection, w: &str, id: &str, details: &Details) -> R<()> {
    validate_details(c, w, id, details)?;
    let serialized = serde_json::to_string(details).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Invalid assignment details.")?;
    let inserted=c.execute("INSERT INTO palace_contract_revisions(world_id,work_id,revision,title,criteria,details)
        SELECT world_id,id,revision,title,criteria,?3 FROM palace_work WHERE world_id=?1 AND id=?2",
        params![w,id,serialized]).map_err(db_error)?;
    if inserted != 1 {
        return Err("Assignment unavailable.".into());
    }
    // Evaluate on the transaction's new snapshot. UNION stops at previously visited IDs.
    if !details.dependencies.is_empty()
        && c.query_row(
            "WITH RECURSIVE ancestors(id) AS (
        SELECT required_id FROM palace_dependencies WHERE world_id=?1 AND work_id=?2
        UNION
        SELECT d.required_id FROM palace_dependencies d JOIN ancestors a ON a.id=d.work_id
        WHERE d.world_id=?1
    ) SELECT EXISTS(SELECT 1 FROM ancestors WHERE id=?2)",
            params![w, id],
            |r| r.get::<_, bool>(0),
        )
        .map_err(db_error)?
    {
        return Err("These dependencies would create a cycle.".into());
    }
    Ok(())
}

pub(super) fn load(c: &Connection, w: &str, id: &str) -> rusqlite::Result<Option<Details>> {
    c.query_row(
        "SELECT details FROM palace_current_contract WHERE world_id=?1 AND work_id=?2",
        params![w, id],
        |row| {
            let raw: String = row.get(0)?;
            serde_json::from_str(&raw).map_err(|e| {
                rusqlite::Error::FromSqlConversionFailure(
                    0,
                    rusqlite::types::Type::Text,
                    Box::new(e),
                )
            })
        },
    )
    .optional()
}

pub(super) fn blocked(c: &Connection, w: &str, id: &str) -> rusqlite::Result<Vec<String>> {
    let mut s = c.prepare_cached(
        "SELECT d.required_id FROM palace_dependencies d
         LEFT JOIN palace_work a ON a.world_id=d.world_id AND a.id=d.required_id
         WHERE d.world_id=?1 AND d.work_id=?2 AND a.state IS NOT 'accepted' ORDER BY d.required_id",
    )?;
    let rows = s.query_map(params![w, id], |row| row.get(0))?;
    rows.collect()
}

fn validate_team(
    c: &Connection,
    w: &str,
    id: &str,
    project: &str,
    owner: &str,
    other: Option<&str>,
) -> R<()> {
    linked(c, w, project)?;
    let stage: Option<(i64, String)> = c
        .query_row(
            "SELECT position,department_id FROM company_stages
        WHERE world_id=?1 AND work_id=?2 AND state='current'",
            params![w, id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(db_error)?;
    if let Some((position, department)) = stage {
        stage_owner(c, w, &department, owner)?;
        eligible(c, w, owner, id)?;
        crate::company::member(c, w, project, owner, position == 1)
    } else {
        super::team(c, w, project, id, owner, other)
    }
}

// Only the saved assignment is authoritative. Inputs are references, never opened here.
pub(crate) fn requirements(c: &Connection, w: &str, id: &str) -> R<String> {
    let Some(d) = load(c, w, id).map_err(db_error)? else {
        return Ok(String::new());
    };
    if !blocked(c, w, id).map_err(db_error)?.is_empty() {
        return Err("Assignment blocked. Required dependencies must be accepted first.".into());
    }
    Ok(format!("Brief: {}\nExpected deliverable: {}\nPriority: {}\nInput references (no additional permissions): {}\n",
        d.brief,d.deliverable,d.priority,d.inputs))
}

pub(crate) fn worker_context(
    c: &Connection,
    w: &str,
    id: &str,
    employee: &str,
    revision: Option<i64>,
) -> R<(String, String)> {
    let (project,title,criteria,owner,other,current):(String,String,String,String,Option<String>,i64)=c.query_row(
        "SELECT project_id,title,criteria,owner,contributor,revision FROM palace_work WHERE world_id=?1 AND id=?2 AND state='ready' AND (owner=?3 OR contributor=?3)",
        params![w,id,employee],|r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?))
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Work assignment is no longer available.")?;
    if revision.is_some_and(|rev| rev != current) {
        return Err("This assignment changed. Refresh before starting.".into());
    }
    validate_team(c, w, id, &project, &owner, other.as_deref())?;
    let extra = requirements(c, w, id)?;
    // Older clients may omit the revision only for work without a saved contract.
    if revision.is_none() && !extra.is_empty() {
        return Err("Refresh the assignment to confirm its current revision before starting.".into());
    }
    let stage: Option<String> = c
        .query_row(
            "SELECT title FROM company_stages WHERE world_id=?1 AND work_id=?2 AND state='current'",
            params![w, id],
            |r| r.get(0),
        )
        .optional()
        .map_err(db_error)?;
    let mut context = format!("\nAssigned work: {title}\nAcceptance criteria: {criteria}\n{extra}");
    if let Some(task) = stage {
        context.push_str(&format!("Current stage: {task}\n"));
    }
    Ok((project, context))
}

pub(super) fn edit(
    c: &Connection,
    w: &str,
    id: &str,
    revision: i64,
    title: &str,
    criteria: &str,
    details: &Details,
) -> R<()> {
    field(title, 200, "Title")?;
    field(criteria, 1500, "Acceptance criteria")?;
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let (project, owner, other, task): (String, String, Option<String>, String) = tx
        .query_row(
            "SELECT project_id,owner,contributor,task_id FROM palace_work
         WHERE world_id=?1 AND id=?2 AND revision=?3 AND state='ready' AND task_id IS NOT NULL",
            params![w, id, revision],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Assignment changed or unavailable. Refresh before editing ready work.")?;
    validate_team(&tx, w, id, &project, &owner, other.as_deref())?;
    if tx.query_row("SELECT EXISTS(SELECT 1 FROM connectivity_executions WHERE world_id=?1 AND work_id=?2 AND status IN ('queued','running'))",
        params![w,id],|r|r.get::<_,bool>(0)).map_err(db_error)? {return Err("Finish the active run before editing this assignment.".into())}
    if tx.execute("UPDATE palace_work SET title=?4,criteria=?5,revision=revision+1,reason='Assignment contract updated.'
        WHERE world_id=?1 AND id=?2 AND revision=?3 AND state='ready'",params![w,id,revision,title.trim(),criteria.trim()]).map_err(db_error)?!=1 {
        return Err("Assignment changed. Refresh before editing.".into())
    }
    if tx
        .execute(
            "UPDATE tasks SET title=?1 WHERE id=?2 AND project_id=?3",
            params![title.trim(), task, project],
        )
        .map_err(db_error)?
        != 1
    {
        return Err("Host task unavailable.".into());
    }
    record(&tx, w, id, details)?;
    tx.commit().map_err(db_error)
}

#[tauri::command]
pub fn palace_edit_work(
    world_id: String,
    id: String,
    revision: i64,
    title: String,
    criteria: String,
    details: Details,
    db: State<Db>,
) -> R<()> {
    with(&db, |c| {
        edit(c, &world_id, &id, revision, &title, &criteria, &details)
    })
}
