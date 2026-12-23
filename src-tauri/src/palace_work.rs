use crate::{tasks, with, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;

#[path = "assignment.rs"]
pub(crate) mod assignment;
#[path = "project_plan.rs"]
pub(crate) mod project_plan;

type R<T> = Result<T, String>;
fn db_error(_: rusqlite::Error) -> String {
    "Work records are unavailable.".into()
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Contract {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    details: Option<assignment::Details>,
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
#[serde(rename_all = "camelCase")]
pub struct CriterionEvidence {
    review_revision: i64,
    delivery_version: i64,
    criterion: String,
    outcome: String,
    evidence: String,
}
#[derive(Serialize)]
pub struct Work {
    #[serde(rename = "reviewEvidence")]
    review_evidence: Vec<CriterionEvidence>,
    details: Option<assignment::Details>,
    #[serde(rename = "blockedBy")]
    blocked_by: Vec<String>,
    stages: Vec<RouteStage>,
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

pub(crate) fn board(c: &Connection, w: &str) -> R<Vec<Work>> {
    let mut s=c.prepare("SELECT id,project_id,title,criteria,owner,contributor,state,revision,reason FROM palace_work
        WHERE world_id=?1 ORDER BY rowid DESC").map_err(db_error)?;
    let mut artifacts=c.prepare("SELECT version,content,owner,created_at,adapter,model FROM palace_deliveries WHERE world_id=?1 AND work_id=?2 ORDER BY version DESC").map_err(db_error)?;
    let mut history=c.prepare("SELECT state,reason,recorded_at FROM palace_work_events WHERE world_id=?1 AND work_id=?2 ORDER BY revision DESC").map_err(db_error)?;
    let mut runs=c.prepare("SELECT CASE WHEN state='running' AND started<unixepoch()-360 THEN 'interrupted' ELSE state END, model || CASE WHEN reason='' THEN '' ELSE ' · ' || reason END,datetime(started,'unixepoch')
        FROM palace_local_runs WHERE world_id=?1 AND work_id=?2 ORDER BY started DESC,rowid DESC").map_err(db_error)?;
    let mut stages=c.prepare("SELECT position,department_id,owner,title,state FROM company_stages WHERE world_id=?1 AND work_id=?2 ORDER BY position").map_err(db_error)?;
    let mut evidence=c.prepare("SELECT review_revision,delivery_version,criterion,outcome,evidence FROM palace_review_evidence WHERE world_id=?1 AND work_id=?2 ORDER BY review_revision DESC,criterion_index").map_err(db_error)?;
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
            let stages = stages
                .query_map(params![w, id], |r| {
                    Ok(RouteStage {
                        position: r.get(0)?,
                        department_id: r.get(1)?,
                        owner: r.get(2)?,
                        title: r.get(3)?,
                        state: r.get(4)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            let details = assignment::load(c, w, &id)?;
            let blocked_by = if details.is_some() {assignment::blocked(c, w, &id)?} else {Vec::new()};
            Ok(Work {
                review_evidence: evidence.query_map(params![w,id],|r|Ok(CriterionEvidence{review_revision:r.get(0)?,delivery_version:r.get(1)?,criterion:r.get(2)?,outcome:r.get(3)?,evidence:r.get(4)?}))?.collect::<rusqlite::Result<Vec<_>>>()?,
                details,
                blocked_by,
                stages,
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
fn team(
    c: &Connection,
    w: &str,
    project: &str,
    id: &str,
    owner: &str,
    other: Option<&str>,
) -> R<()> {
    crate::company::member(c, w, project, owner, true)?;
    eligible(c, w, owner, id)?;
    if let Some(value) = other {
        if value == owner {
            return Err("The contributor must be a different employee.".into());
        }
        crate::company::member(c, w, project, value, false)?;
        eligible(c, w, value, id)?;
    }
    Ok(())
}

fn delegate(c: &Connection, w: &str, id: &str, contract: Contract) -> R<()> {
    delegate_stages(c, w, id, contract, &[])
}

fn delegate_stages(
    c: &Connection,
    w: &str,
    id: &str,
    contract: Contract,
    stages: &[StageSpec],
) -> R<()> {
    uuid::Uuid::parse_str(id).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Invalid work request ID.")?;
    let tx = c.unchecked_transaction().map_err(db_error)?;
    insert_work(&tx, w, id, contract, stages)?;
    tx.commit().map_err(db_error)
}

fn insert_work(tx: &rusqlite::Transaction<'_>, w: &str, id: &str, contract: Contract, stages: &[StageSpec]) -> R<()> {
    linked(&tx, w, &contract.project)?;
    let request = if stages.is_empty() {
        serde_json::to_string(&contract)
    } else {
        serde_json::to_string(&(&contract, stages))
    }
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Invalid contract.")?;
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
    if !stages.is_empty() {
        if !(2..=8).contains(&stages.len())
            || contract.owner != stages[0].owner
            || contract.contributor.is_some()
        {
            return Err("Choose two to eight departments with one owner per stage.".into());
        }
        let mut departments = std::collections::HashSet::new();
        for stage in stages {
            if !departments.insert(&stage.department_id)
                || stage.title.trim().is_empty()
                || stage.title.contains('\0')
                || stage.title.chars().count() > 200
            {
                return Err("Give every stage a task and a different department.".into());
            }
            stage_owner(&tx, w, &stage.department_id, &stage.owner)?;
            eligible(&tx, w, &stage.owner, id)?;
            crate::company::member(&tx, w, &contract.project, &stage.owner, false)?;
        }
    }
    let criteria = contract.criteria.trim();
    if criteria.is_empty() || criteria.chars().count() > 1500 {
        return Err("Specify acceptance criteria in 1 to 1500 characters.".into());
    }
    team(
        &tx,
        w,
        &contract.project,
        id,
        &contract.owner,
        contract.contributor.as_deref(),
    )?;
    let task = tasks::create_in_transaction(&tx, &contract.project, &contract.title)?;
    tx.execute("INSERT INTO palace_work(world_id,id,task_id,project_id,title,criteria,owner,contributor,original_request) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        params![w,id,task.id,contract.project,task.title,criteria,contract.owner,contract.contributor,request]).map_err(db_error)?;
    if let Some(details) = &contract.details {
        if contract.title.contains('\0') || criteria.contains('\0') {
            return Err("Remove invalid characters from title and criteria.".into());
        }
        assignment::record(&tx, w, id, details)?;
    }
    for (index, stage) in stages.iter().enumerate() {
        tx.execute("INSERT INTO company_stages(world_id,work_id,position,department_id,owner,title,state) VALUES(?1,?2,?3,?4,?5,?6,?7)",
          params![w,id,index as i64+1,stage.department_id,stage.owner,stage.title.trim(),if index==0{"current"}else{"waiting"}]).map_err(db_error)?;
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Action {
    kind: String,
    revision: i64,
    note: Option<String>,
    owner: Option<String>,
    contributor: Option<String>,
    #[serde(default)]
    delivery_version: Option<i64>,
    #[serde(default)]
    criterion_evidence: Option<Vec<ReviewEntry>>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ReviewEntry { outcome: String, evidence: String }

fn action(c: &Connection, w: &str, id: &str, a: Action) -> R<()> {
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let (p,task,state,owner,contributor,rev,criteria):(String,Option<String>,String,String,Option<String>,i64,String)=tx.query_row(
        "SELECT project_id,task_id,state,owner,contributor,revision,criteria FROM palace_work WHERE world_id=?1 AND id=?2",[w,id],
        |r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?,r.get(6)?))).optional().map_err(db_error)?.ok_or("Work not found in this world.")?;
    if rev != a.revision {
        return Err("This assignment changed. Refresh before continuing.".into());
    }
    linked(&tx, w, &p)?;
    let task = task.ok_or("The host task was removed.")?;
    let mut current_owner = owner;
    let mut other = contributor;
    let current_stage:Option<(i64,String,String)>=tx.query_row("SELECT position,department_id,title FROM company_stages WHERE world_id=?1 AND work_id=?2 AND state='current'",params![w,id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).optional().map_err(db_error)?;
    let host_status;
    let note = a.note.as_deref().unwrap_or("").trim();
    let mut evidence_to_record: Option<(i64, Vec<(String,String,String)>)> = None;
    if note.chars().count() > 1500 {
        return Err("Review notes are limited to 1500 characters.".into());
    }
    let (next, reason) = match (a.kind.as_str(), state.as_str()) {
        ("run", "ready") => {
            let requirements = assignment::requirements(&tx, w, id)?;
            crate::palace_policy::authorize_report(&tx, w, &current_owner, id)?;
            if let Some((position, department, _)) = &current_stage {
                stage_owner(&tx, w, department, &current_owner)?;
                eligible(&tx, w, &current_owner, id)?;
                crate::company::member(&tx, w, &p, &current_owner, *position == 1)?;
            } else {
                team(&tx, w, &p, id, &current_owner, other.as_deref())?;
            }
            let (project, status): (String, String) = tx
                .query_row("SELECT name,status FROM projects WHERE id=?1", [&p], |r| {
                    Ok((r.get(0)?, r.get(1)?))
                })
                .map_err(db_error)?;
            let mut counts=tx.prepare("SELECT t.status,COUNT(*) FROM tasks t JOIN palace_work a ON a.task_id=t.id AND a.project_id=t.project_id WHERE t.project_id=?1 AND a.world_id=?2 GROUP BY t.status ORDER BY t.status").map_err(db_error)?;
            let lines = counts
                .query_map(params![p,w], |r| {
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
            let mut report=format!("{project}\nProject status: {status}\nAccountable employee: {name} ({role})\n\nTask counts at capture\n{}",lines.join("\n"));
            if let Some((position, _, title)) = &current_stage {
                report = format!("Stage {position}: {title}\n\n{report}");
                if *position > 1 {
                    let (version,previous,note):(i64,String,String)=tx.query_row("SELECT s.delivery_version,d.content,s.review_note FROM company_stages s JOIN palace_deliveries d ON d.world_id=s.world_id AND d.work_id=s.work_id AND d.version=s.delivery_version WHERE s.world_id=?1 AND s.work_id=?2 AND s.position=?3",params![w,id,position-1],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).map_err(db_error)?;
                    let excerpt: String = previous.chars().take(1800).collect();
                    report.push_str(&format!(
                        "\n\nIncoming handoff · delivery v{version}\n{note}\n{excerpt}"
                    ));
                }
            }
            if !requirements.is_empty() {
                let criteria:String=tx.query_row("SELECT criteria FROM palace_work WHERE world_id=?1 AND id=?2",
                    [w,id],|r|r.get(0)).map_err(db_error)?;
                report.push_str(&format!("\n\nAssignment requirements (not evidence of acceptance)\nAcceptance criteria: {criteria}\n{requirements}"));
            }
            tx.execute("INSERT INTO palace_deliveries(world_id,work_id,version,content,owner,profile_revision) SELECT ?1,?2,COALESCE(MAX(version),0)+1,?3,?4,?5 FROM palace_deliveries WHERE world_id=?1 AND work_id=?2",
                params![w,id,report,current_owner,revision]).map_err(db_error)?;
            host_status = "awaiting_approval";
            ("review", "Local project snapshot generated.")
        }
        ("accept", "review") | ("revise", "review") => {
            if note.is_empty() {
                return Err("Record the review against the acceptance criteria.".into());
            }
            let latest: Option<i64> = tx.query_row("SELECT MAX(version) FROM palace_deliveries WHERE world_id=?1 AND work_id=?2",params![w,id],|r|r.get(0)).map_err(db_error)?;
            let version = a.delivery_version.ok_or("Choose the artifact version being reviewed.")?;
            if latest != Some(version) { return Err("The artifact changed. Refresh before reviewing.".into()); }
            let (delivery_revision, delivery_criteria): (Option<i64>, Option<String>) = tx.query_row(
                "SELECT work_revision,criteria_snapshot FROM palace_deliveries WHERE world_id=?1 AND work_id=?2 AND version=?3",
                params![w,id,version], |r| Ok((r.get(0)?,r.get(1)?))
            ).map_err(db_error)?;
            if let (Some(recorded_revision), Some(recorded_criteria)) = (delivery_revision, delivery_criteria.as_deref()) {
                if recorded_revision.checked_add(1) != Some(rev) || recorded_criteria != criteria {
                    return Err("The assignment changed since this artifact was created. Generate a new artifact before review.".into());
                }
            } else if !criteria.trim().is_empty() {
                return Err("This older artifact has no recorded assignment snapshot. Generate a new artifact before review.".into());
            }
            let criteria: Vec<&str> = criteria.lines().map(str::trim).filter(|s| !s.is_empty()).collect();
            let empty = Vec::new();
            let entries = if criteria.is_empty() { a.criterion_evidence.as_ref().unwrap_or(&empty) } else { a.criterion_evidence.as_ref().ok_or("Record evidence for each criterion.")? };
            if criteria.len() != entries.len() { return Err("Record evidence for every criterion.".into()); }
            let mut records=Vec::with_capacity(criteria.len());
            for (criterion,entry) in criteria.iter().zip(entries) {
                let text=entry.evidence.trim();
                if !matches!(entry.outcome.as_str(),"met"|"unmet") || text.is_empty() || text.chars().count()>1500 || text.contains('\0') { return Err("Each criterion needs an outcome and evidence.".into()); }
                if a.kind=="accept" && entry.outcome!="met" { return Err("All criteria must be met before acceptance.".into()); }
                records.push(((*criterion).to_string(),entry.outcome.clone(),text.to_string()));
            }
            evidence_to_record=Some((version,records));
            if a.kind == "accept" {
                let next_owner = if let Some((position, _, _)) = &current_stage {
                    tx.execute("UPDATE company_stages SET state='done',review_note=?4,delivery_version=(SELECT MAX(version) FROM palace_deliveries WHERE world_id=?1 AND work_id=?2) WHERE world_id=?1 AND work_id=?2 AND position=?3",params![w,id,position,note]).map_err(db_error)?;
                    tx.query_row("SELECT department_id,owner FROM company_stages WHERE world_id=?1 AND work_id=?2 AND position=?3",params![w,id,position+1],|r|Ok((r.get::<_,String>(0)?,r.get::<_,String>(1)?))).optional().map_err(db_error)?
                } else {
                    None
                };
                if let Some((department, owner)) = next_owner {
                    tx.execute("UPDATE company_stages SET state='current' WHERE world_id=?1 AND work_id=?2 AND department_id=?3",params![w,id,department]).map_err(db_error)?;
                    current_owner = owner;
                    other = None;
                    let available = stage_owner(&tx, w, &department, &current_owner)
                        .and_then(|_| eligible(&tx, w, &current_owner, id))
                        .and_then(|_| crate::company::member(&tx, w, &p, &current_owner, false))
                        .is_ok();
                    if available {
                        host_status = "ready";
                        ("ready", note)
                    } else {
                        host_status = "blocked";
                        ("held", "Next stage needs an eligible employee.")
                    }
                } else {
                    host_status = "completed";
                    ("accepted", note)
                }
            } else {
                host_status = "ready";
                ("ready", note)
            }
        }
        ("handoff", "held") | ("handoff", "ready") => {
            current_owner = a.owner.ok_or("Choose an owner.")?;
            other = a.contributor;
            if let Some((position, department, _)) = &current_stage {
                stage_owner(&tx, w, department, &current_owner)?;
                if other.is_some() {
                    return Err("A routed stage has one accountable employee.".into());
                }
                crate::company::member(&tx, w, &p, &current_owner, *position == 1)?;
                eligible(&tx, w, &current_owner, id)?;
                tx.execute("UPDATE company_stages SET owner=?4 WHERE world_id=?1 AND work_id=?2 AND position=?3",params![w,id,position,current_owner]).map_err(db_error)?;
            } else {
                team(&tx, w, &p, id, &current_owner, other.as_deref())?;
            }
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
    if let Some((version,records))=evidence_to_record {
        for (index,(criterion,outcome,evidence)) in records.iter().enumerate() {
            tx.execute("INSERT INTO palace_review_evidence(world_id,work_id,review_revision,delivery_version,criterion_index,criterion,outcome,evidence) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)", params![w,id,rev+1,version,index as i64,criterion,outcome,evidence]).map_err(db_error)?;
        }
    }
    tasks::status_in_transaction(&tx, &task, host_status)?;
    tx.commit().map_err(db_error)
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StageSpec {
    department_id: String,
    owner: String,
    title: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RouteStage {
    position: i64,
    department_id: String,
    owner: String,
    title: String,
    state: String,
}

fn stage_owner(c: &Connection, w: &str, department: &str, owner: &str) -> R<()> {
    let found:bool=c.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees e JOIN palace_departments d ON d.world_id=e.world_id AND d.id=e.department_id WHERE e.world_id=?1 AND e.id=?2 AND d.id=?3 AND e.status='active' AND d.archived=0)",params![w,owner,department],|r|r.get(0)).map_err(db_error)?;
    if found {
        Ok(())
    } else {
        Err("Choose an active employee in the stage department.".into())
    }
}

#[tauri::command]
pub fn company_delegate_route(
    world_id: String,
    id: String,
    contract: Contract,
    stages: Vec<StageSpec>,
    db: State<Db>,
) -> R<()> {
    if stages.is_empty() {
        return Err("Choose the departments for this route.".into());
    }
    with(&db, |c| {
        delegate_stages(c, &world_id, &id, contract, &stages)
    })
}

#[tauri::command]
pub fn palace_board(world_id: String, db: State<Db>) -> R<Vec<Work>> {
    with(&db, |c| board(c, &world_id))
}

// Submitting a captured run is a deliberate review action, never automatic acceptance.
fn submit_run(c: &Connection, w: &str, execution: &str) -> R<()> {
    let tx = c.unchecked_transaction().map_err(db_error)?;
    let (work, project, captured_revision, worker, output, runtime, status):
        (String,String,i64,String,String,String,String) = tx.query_row(
        "SELECT x.work_id,x.project_id,x.work_revision,e.employee_id,e.output,e.runtime,e.status
         FROM execution_assignment_context x JOIN connectivity_executions e
           ON e.id=x.execution_id AND e.world_id=x.world_id AND e.work_id=x.work_id
         WHERE x.world_id=?1 AND x.execution_id=?2",
        params![w,execution], |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?,r.get(6)?))
    ).optional().map_err(db_error)?.ok_or("This run has no captured assignment context in this company.")?;
    let (task, owner, revision, state): (Option<String>,String,i64,String) = tx.query_row(
        "SELECT task_id,owner,revision,state FROM palace_work WHERE world_id=?1 AND id=?2 AND project_id=?3",
        params![w,work,project], |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))
    ).optional().map_err(db_error)?.ok_or("Assignment is unavailable in this company.")?;
    if status != "succeeded" { return Err("Only a succeeded run can be submitted for review.".into()); }
    if state != "ready" || revision != captured_revision { return Err("The assignment changed since this run. Run the current revision before submitting.".into()); }
    if worker != owner { return Err("The run was not executed by the current accountable worker.".into()); }
    if output.trim().is_empty() { return Err("This run has no output to review.".into()); }
    linked(&tx,w,&project)?;
    assignment::requirements(&tx,w,&work)?;
    crate::palace_policy::authorize_report(&tx,w,&owner,&work)?;
    let prior:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_deliveries WHERE world_id=?1 AND work_id=?2 AND adapter=?3)",
        params![w,work,format!("cli-run:{execution}")], |r|r.get(0)).map_err(db_error)?;
    if prior { return Err("This run has already been submitted.".into()); }
    let profile:i64=tx.query_row("SELECT revision FROM palace_employees WHERE world_id=?1 AND id=?2",
        params![w,owner],|r|r.get(0)).map_err(db_error)?;
    tx.execute("INSERT INTO palace_deliveries(world_id,work_id,version,content,owner,profile_revision,adapter,model)
        SELECT ?1,?2,COALESCE(MAX(version),0)+1,?3,?4,?5,?6,?7 FROM palace_deliveries WHERE world_id=?1 AND work_id=?2",
        params![w,work,output,owner,profile,format!("cli-run:{execution}"),runtime]).map_err(db_error)?;
    tx.execute("UPDATE palace_work SET state='review',reason='Run output submitted for review.',revision=revision+1 WHERE world_id=?1 AND id=?2",
        params![w,work]).map_err(db_error)?;
    tasks::status_in_transaction(&tx,&task.ok_or("The host task was removed.")?,"awaiting_approval")?;
    tx.commit().map_err(db_error)
}

#[tauri::command]
pub fn palace_submit_run(world_id:String, execution_id:String, db:State<Db>) -> R<()> {
    with(&db, |c| submit_run(c,&world_id,&execution_id))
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
