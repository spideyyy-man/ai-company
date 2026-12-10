use crate::{tasks, with, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

type R<T> = Result<T, String>;
fn db_error(_: rusqlite::Error) -> String {
    "Work records are unavailable.".into()
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Contract {
    project: String,
    title: String,
    criteria: String,
    owner: String,
    contributor: Option<String>,
}

#[derive(Serialize)]
pub struct Delivery {
    adapter: String,
    model: String,
    version: i64,
    content: String,
    author: String,
    created: String,
}
#[derive(Serialize)]
pub struct Event {
    state: String,
    reason: String,
    created: String,
}
#[derive(Serialize)]
pub struct Work {
    runs: Vec<Event>,
    id: String,
    project: String,
    title: String,
    criteria: String,
    owner: String,
    contributor: Option<String>,
    state: String,
    revision: i64,
    reason: String,
    deliveries: Vec<Delivery>,
    events: Vec<Event>,
}

fn board(c: &Connection, w: &str) -> R<Vec<Work>> {
    let mut s=c.prepare("SELECT id,project_id,title,criteria,owner,contributor,state,revision,reason FROM palace_work
        WHERE world_id=?1 ORDER BY rowid DESC").map_err(db_error)?;
    let mut artifacts=c.prepare("SELECT version,content,owner,created_at,adapter,model FROM palace_deliveries WHERE world_id=?1 AND work_id=?2 ORDER BY version DESC").map_err(db_error)?;
    let mut history=c.prepare("SELECT state,reason,recorded_at FROM palace_work_events WHERE world_id=?1 AND work_id=?2 ORDER BY revision DESC").map_err(db_error)?;
    let mut runs=c.prepare("SELECT CASE WHEN state='running' AND started<unixepoch()-360 THEN 'interrupted' ELSE state END, model || CASE WHEN reason='' THEN '' ELSE ' · ' || reason END,datetime(started,'unixepoch')
        FROM palace_local_runs WHERE world_id=?1 AND work_id=?2 ORDER BY started DESC,rowid DESC").map_err(db_error)?;
    let rows = s
        .query_map([w], |r| {
            let id: String = r.get(0)?;
            let deliveries = artifacts
                .query_map(params![w, id], |d| {
                    Ok(Delivery {
                        adapter: d.get(4)?,
                        model: d.get(5)?,
                        version: d.get(0)?,
                        content: d.get(1)?,
                        author: d.get(2)?,
                        created: d.get(3)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            let events = history
                .query_map(params![w, id], |d| {
                    Ok(Event {
                        state: d.get(0)?,
                        reason: d.get(1)?,
                        created: d.get(2)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            Ok(Work {
                runs: runs
                    .query_map(params![w, id], |r| {
                        Ok(Event {
                            state: r.get(0)?,
                            reason: r.get(1)?,
                            created: r.get(2)?,
                        })
                    })?
                    .collect::<rusqlite::Result<Vec<_>>>()?,
                id,
                project: r.get(1)?,
                title: r.get(2)?,
                criteria: r.get(3)?,
                owner: r.get(4)?,
                contributor: r.get(5)?,
                state: r.get(6)?,
                revision: r.get(7)?,
                reason: r.get(8)?,
                deliveries,
                events,
            })
        })
        .map_err(db_error)?;
    rows.collect::<rusqlite::Result<_>>().map_err(db_error)
}

fn linked(c: &Connection, w: &str, p: &str) -> R<()> {
    if !c.query_row("SELECT EXISTS(SELECT 1 FROM palace_world_projects l JOIN palace_worlds w ON w.id=l.world_id
        JOIN projects p ON p.id=l.project_id WHERE w.id=?1 AND l.project_id=?2 AND w.archived=0 AND p.status<>'archived')",
        [w,p],|r|r.get::<_,bool>(0)).map_err(db_error)? {return Err("This action requires an active world with this project assigned.".into())}
    Ok(())
}
fn eligible(c: &Connection, w: &str, employee: &str, work: &str) -> R<()> {
    if !c.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees e JOIN palace_departments d ON d.world_id=e.world_id AND d.id=e.department_id
      WHERE e.world_id=?1 AND e.id=?2 AND e.status='active' AND d.archived=0 AND e.capacity >
      (SELECT count(*) FROM palace_work WHERE world_id=?1 AND (owner=?2 OR contributor=?2) AND id<>?3 AND state IN ('ready','review')))",
      [w,employee,work],|r|r.get::<_,bool>(0)).map_err(db_error)? {return Err("Choose an active employee with an available assignment slot.".into())}
    Ok(())
}
fn team(c: &Connection, w: &str, project: &str, id: &str, owner: &str, other: Option<&str>) -> R<()> {
    crate::company::member(c,w,project,owner,true)?;
    eligible(c, w, owner, id)?;
    if let Some(value) = other {
        if value == owner {
            return Err("The contributor must be a different employee.".into());
        }
        crate::company::member(c,w,project,value,false)?;
        eligible(c, w, value, id)?;
    }
    Ok(())
}

fn delegate(c: &Connection, w: &str, id: &str, contract: Contract) -> R<()> {
    uuid::Uuid::parse_str(id).map_err(|_| "Invalid work request ID.")?;
    let tx = c.unchecked_transaction().map_err(db_error)?;
    linked(&tx, w, &contract.project)?;
    let request = serde_json::to_string(&contract).map_err(|_| "Invalid contract.")?;
    if let Some(existing) = tx
        .query_row(
            "SELECT original_request FROM palace_work WHERE world_id=?1 AND id=?2",
            [w, id],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(db_error)?
    {
        return if existing == request {
            Ok(())
        } else {
            Err("This request ID already belongs to another contract.".into())
        };
    }
    let criteria = contract.criteria.trim();
    if criteria.is_empty() || criteria.chars().count() > 1500 {
        return Err("Specify acceptance criteria in 1 to 1500 characters.".into());
    }
    team(&tx, w, &contract.project, id, &contract.owner, contract.contributor.as_deref())?;
    let task = tasks::create_in_transaction(&tx,&contract.project,&contract.title)?;
    tx.execute("INSERT INTO palace_work(world_id,id,task_id,project_id,title,criteria,owner,contributor,original_request) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![w,id,task.id,contract.project,task.title,criteria,contract.owner,contract.contributor,request]).map_err(db_error)?;
    tx.commit().map_err(db_error)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Action {
    kind: String,
    revision: i64,
    note: Option<String>,
    owner: Option<String>,
    contributor: Option<String>,
}

fn action(c: &Connection, w: &str, id: &str, a: Action) -> R<()> {
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let (p,task,state,owner,contributor,rev):(String,Option<String>,String,String,Option<String>,i64)=tx.query_row(
        "SELECT project_id,task_id,state,owner,contributor,revision FROM palace_work WHERE world_id=?1 AND id=?2",[w,id],
        |r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?))).optional().map_err(db_error)?.ok_or("Work not found in this world.")?;
    if rev != a.revision {
        return Err("This assignment changed. Refresh before continuing.".into());
    }
    linked(&tx, w, &p)?;
    let task = task.ok_or("The host task was removed.")?;
    let mut current_owner = owner;
    let mut other = contributor;
    let host_status;
    let note = a.note.as_deref().unwrap_or("").trim();
    if note.chars().count() > 1500 {
        return Err("Review notes are limited to 1500 characters.".into());
    }
    let (next, reason) = match (a.kind.as_str(), state.as_str()) {
        ("run", "ready") => {
            crate::palace_policy::authorize_report(&tx, w, &current_owner, id)?;
            team(&tx, w, &p, id, &current_owner, other.as_deref())?;
            let (project, status): (String, String) = tx
                .query_row("SELECT name,status FROM projects WHERE id=?1", [&p], |r| {
                    Ok((r.get(0)?, r.get(1)?))
                })
                .map_err(db_error)?;
            let mut counts=tx.prepare("SELECT status,COUNT(*) FROM tasks WHERE project_id=?1 GROUP BY status ORDER BY status").map_err(db_error)?;
            let lines = counts
                .query_map([&p], |r| {
                    Ok(format!(
                        "{}: {}",
                        r.get::<_, String>(0)?,
                        r.get::<_, i64>(1)?
                    ))
                })
                .map_err(db_error)?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(db_error)?;
            let (name, role, revision): (String, String, i64) = tx
                .query_row(
                    "SELECT name,role,revision FROM palace_employees WHERE world_id=?1 AND id=?2",
                    params![w, current_owner],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .map_err(db_error)?;
            let report=format!("{project}\nProject status: {status}\nAccountable employee: {name} ({role})\n\nTask counts at capture\n{}",lines.join("\n"));
            tx.execute("INSERT INTO palace_deliveries(world_id,work_id,version,content,owner,profile_revision) SELECT ?1,?2,COALESCE(MAX(version),0)+1,?3,?4,?5 FROM palace_deliveries WHERE world_id=?1 AND work_id=?2",
                params![w,id,report,current_owner,revision]).map_err(db_error)?;
            host_status = "awaiting_approval";
            ("review", "Local project snapshot generated.")
        }
        ("accept", "review") | ("revise", "review") => {
            if note.is_empty() {
                return Err("Record the review against the acceptance criteria.".into());
            }
            if a.kind == "accept" {
                host_status = "completed";
                ("accepted", note)
            } else {
                host_status = "ready";
                ("ready", note)
            }
        }
        ("handoff", "held") | ("handoff", "ready") => {
            current_owner = a.owner.ok_or("Choose an owner.")?;
            other = a.contributor;
            team(&tx, w, &p, id, &current_owner, other.as_deref())?;
            host_status = "ready";
            ("ready", "Assignment approved by Director.")
        }
        ("cancel", "held" | "ready" | "review") => {
            host_status = "cancelled";
            ("cancelled", "Cancelled by Director.")
        }
        _ => return Err("This action is unavailable in the current state.".into()),
    };
    tx.execute("UPDATE palace_work SET state=?3,reason=?4,owner=?5,contributor=?6,revision=revision+1 WHERE world_id=?1 AND id=?2",
       params![w,id,next,reason,current_owner,other]).map_err(db_error)?;
    tasks::status_in_transaction(&tx, &task, host_status)?;
    tx.commit().map_err(db_error)
}

#[tauri::command]
pub fn palace_board(world_id: String, db: State<Db>) -> R<Vec<Work>> {
    with(&db, |c| board(c, &world_id))
}
#[tauri::command]
pub fn palace_delegate(world_id: String, id: String, contract: Contract, db: State<Db>) -> R<()> {
    with(&db, |c| delegate(c, &world_id, &id, contract))
}
#[tauri::command]
pub fn palace_work_action(world_id: String, id: String, action: Action, db: State<Db>) -> R<()> {
    with(&db, |c| self::action(c, &world_id, &id, action))
}

#[cfg(test)]
#[path = "palace_work_tests.rs"]
mod tests;
