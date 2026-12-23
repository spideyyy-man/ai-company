//! Read-only, company-scoped execution pages. Output is fetched separately for an open attempt.
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunFilter {
    before: Option<Cursor>,
    limit: Option<u32>,
    work_id: Option<String>,
    employee_id: Option<String>,
    account_id: Option<String>,
    runtime: Option<String>,
    status: Option<String>,
    run_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Cursor {
    started_at: i64,
    id: String,
}

#[derive(Serialize)]
struct Attempt {
    id: String,
    work_id: Option<String>,
    work_title: Option<String>,
    // Assignment ownership can change. The executor is persisted on the run itself.
    owner_id: Option<String>,
    owner_name: Option<String>,
    employee_id: Option<String>,
    employee_name: Option<String>,
    account_id: String,
    account_label: Option<String>,
    runtime: String,
    permission_mode: String,
    working_directory: String,
    status: String,
    exit_code: Option<i32>,
    started_at: i64,
    finished_at: Option<i64>,
    assignment_revision: Option<i64>,
    assignment_revision_current: Option<i64>,
    assignment_project_id: Option<String>,
    assignment_title_at_start: Option<String>,
    assignment_criteria_at_start: Option<String>,
}

#[derive(Serialize)]
pub struct Page {
    rows: Vec<Attempt>,
    has_more: bool,
}

fn page(conn: &Connection, company: &str, query: RunFilter) -> rusqlite::Result<Page> {
    let limit = query.limit.unwrap_or(25).clamp(1, 100) as usize;
    // Resolve the cursor by scoped ID, never accept a caller-supplied rowid. SQLite's
    // implicit rowid provides insertion order for multiple starts within one second.
    let mut statement = conn.prepare_cached(
        "SELECT e.id,e.work_id,w.title,w.owner,o.name,e.employee_id,x.name,
                e.account_id,a.label,e.runtime,e.permission_mode,e.working_directory,
                e.status,e.exit_code,e.started_at,e.finished_at,
                s.work_revision,w.revision,s.project_id,s.title,s.criteria
           FROM connectivity_executions e
           LEFT JOIN execution_assignment_context s ON s.execution_id=e.id AND s.world_id=e.world_id
           LEFT JOIN palace_work w ON w.world_id=e.world_id AND w.id=e.work_id
           LEFT JOIN palace_employees o ON o.world_id=e.world_id AND o.id=w.owner
           LEFT JOIN palace_employees x ON x.world_id=e.world_id AND x.id=e.employee_id
           LEFT JOIN provider_accounts a ON a.world_id=e.world_id AND a.id=e.account_id
          WHERE e.world_id=?1
            AND (?2 IS NULL OR e.work_id=?2)
            AND (?3 IS NULL OR e.employee_id=?3)
            AND (?4 IS NULL OR e.account_id=?4)
            AND (?5 IS NULL OR e.runtime=?5)
            AND (?6 IS NULL OR e.status=?6)
            AND (?7 IS NULL OR e.id=?7)
            AND e.started_at<=?8
            AND (?9 IS NULL OR (e.started_at,e.rowid) < (
                SELECT started_at,rowid FROM connectivity_executions
                 WHERE world_id=?1 AND id=?9 AND started_at=?8))
          ORDER BY e.started_at DESC,e.rowid DESC LIMIT ?10",
    )?;
    let rows = statement.query_map(
        params![
            company,
            query.work_id,
            query.employee_id,
            query.account_id,
            query.runtime,
            query.status,
            query.run_id,
            query.before.as_ref().map_or(i64::MAX, |c| c.started_at),
            query.before.as_ref().map(|c| &c.id),
            (limit + 1) as i64
        ],
        |r| {
            Ok(Attempt {
                id: r.get(0)?,
                work_id: r.get(1)?,
                work_title: r.get(2)?,
                owner_id: r.get(3)?,
                owner_name: r.get(4)?,
                employee_id: r.get(5)?,
                employee_name: r.get(6)?,
                account_id: r.get(7)?,
                account_label: r.get(8)?,
                runtime: r.get(9)?,
                permission_mode: r.get(10)?,
                working_directory: r.get(11)?,
                status: r.get(12)?,
                exit_code: r.get(13)?,
                started_at: r.get(14)?,
                finished_at: r.get(15)?,
                assignment_revision: r.get(16)?,
                assignment_revision_current: r.get(17)?,
                assignment_project_id: r.get(18)?,
                assignment_title_at_start: r.get(19)?,
                assignment_criteria_at_start: r.get(20)?,
            })
        },
    )?;
    let mut rows = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    let has_more = rows.len() > limit;
    rows.truncate(limit);
    Ok(Page { rows, has_more })
}

#[tauri::command]
pub fn connectivity_execution_page(
    world_id: String,
    query: RunFilter,
    db: State<crate::Db>,
) -> Result<Page, String> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    page(&conn, &world_id, query).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read execution history.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seed() -> Connection {
        let db = crate::db::memory();
        db.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','Studio',''),('z','Other','');
            INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Engineering'),('z','d','Engineering');
            INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason)
            VALUES('w','a','d','Owner','Reviewer','','',2,'active','reviewed'),
            ('w','b','d','Executor','Coordinator','','',2,'active','reviewed'),
            ('z','a','d','Other owner','Reviewer','','',1,'active','reviewed'),
            ('z','b','d','Other executor','Coordinator','','',1,'active','reviewed');
            INSERT INTO palace_work(world_id,id,project_id,title,criteria,owner,contributor,original_request)
            VALUES('w','task','p','Brief','Review','a','b','Test'),('z','task','p','Other brief','Review','a','b','Test');
            INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status,started_at,employee_id,work_id,output)
            VALUES('foreign','z','account','codex','.', 'read_only','running',9,'b','task','excluded'),
            ('first','w','account','codex','.', 'read_only','failed',1,'b','task','secret output');").unwrap();
        for i in 0..107 {
            db.execute("INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status,started_at,employee_id,work_id)
                VALUES(?1,'w','account','codex','.','read_only','succeeded',?2,'b','task')",params![format!("id-{i}"),2+i/25]).unwrap();
        }
        db
    }
    #[test]
    fn run_revision_is_preserved_and_scoped_when_work_changes() {
        let db = seed();
        db.execute("INSERT INTO execution_assignment_context(execution_id,world_id,work_id,project_id,work_revision,title,criteria) VALUES('first','w','task','p',1,'Original','Original criteria')", []).unwrap();
        db.execute("UPDATE palace_work SET revision=revision+1 WHERE world_id='w' AND id='task'", []).unwrap();
        let result = page(&db, "w", RunFilter { run_id: Some("first".into()), ..Default::default() }).unwrap();
        let row = &result.rows[0];
        assert_eq!(row.assignment_revision, Some(1));
        assert!(row.assignment_revision_current.unwrap() > 1);
        assert_eq!(row.assignment_title_at_start.as_deref(), Some("Original"));
        assert_eq!(row.assignment_criteria_at_start.as_deref(), Some("Original criteria"));
        assert!(page(&db,"z",RunFilter {run_id:Some("first".into()),..Default::default()}).unwrap().rows.is_empty());
        assert!(page(&db,"z",RunFilter {run_id:Some("foreign".into()),..Default::default()}).unwrap().rows[0].assignment_revision.is_none());
    }
    #[test]
    fn scoped_keyset_preserves_repeated_timestamps_and_attempts_older_than_100() {
        let db = seed();
        let mut before = None;
        let mut ids = Vec::new();
        loop {
            let batch = page(
                &db,
                "w",
                RunFilter {
                    before,
                    limit: Some(12),
                    work_id: Some("task".into()),
                    employee_id: Some("b".into()),
                    ..Default::default()
                },
            )
            .unwrap();
            assert!(batch.rows.len() <= 12);
            ids.extend(batch.rows.iter().map(|r| r.id.clone()));
            if !batch.has_more {
                break;
            }
            let last = batch.rows.last().unwrap();
            before = Some(Cursor {
                id: last.id.clone(),
                started_at: last.started_at,
            });
            assert!(ids.len() < 109);
        }
        let mut expected = (0..107)
            .rev()
            .map(|i| format!("id-{i}"))
            .collect::<Vec<_>>();
        expected.push("first".into());
        assert_eq!(ids, expected);
    }
    #[test]
    fn resolves_current_owner_separately_and_excludes_output_and_foreign_links() {
        let db = seed();
        let result = page(
            &db,
            "w",
            RunFilter {
                status: Some("failed".into()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(result.rows.len(), 1);
        let row = &result.rows[0];
        assert_eq!(row.owner_name.as_deref(), Some("Owner"));
        assert_eq!(row.employee_name.as_deref(), Some("Executor"));
        assert_eq!(row.work_title.as_deref(), Some("Brief"));
        assert!(row.account_label.is_none());
        let json = serde_json::to_value(&result).unwrap();
        assert!(json["rows"][0].get("output").is_none());
        for query in [
            RunFilter {
                run_id: Some("foreign".into()),
                ..Default::default()
            },
            RunFilter {
                employee_id: Some("a".into()),
                ..Default::default()
            },
            RunFilter {
                before: Some(Cursor {
                    id: "foreign".into(),
                    started_at: 9,
                }),
                ..Default::default()
            },
            RunFilter {
                work_id: Some("missing".into()),
                ..Default::default()
            },
        ] {
            assert!(page(&db, "w", query).unwrap().rows.is_empty())
        }
        assert_eq!(
            page(
                &db,
                "w",
                RunFilter {
                    limit: Some(1000),
                    ..Default::default()
                }
            )
            .unwrap()
            .rows
            .len(),
            100
        );
    }
}
