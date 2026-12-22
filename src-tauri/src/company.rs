use crate::{with, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::State;
type R<T> = Result<T, String>;
fn err(_: rusqlite::Error) -> String {
    "Unable to access company work areas.".into()
}
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Area {
    project: String,
    department: String,
    mandate: String,
    skill: String,
    revision: i64,
}
#[tauri::command]
pub fn company_areas(world_id: String, db: State<Db>) -> R<Vec<Area>> {
    with(&db, |c| {
        let mut st=c.prepare("SELECT project_id,department_id,mandate,skill,revision FROM company_areas WHERE world_id=?1 ORDER BY project_id").map_err(err)?;
        let rows = st
            .query_map([world_id], |r| {
                Ok(Area {
                    project: r.get(0)?,
                    department: r.get(1)?,
                    mandate: r.get(2)?,
                    skill: r.get(3)?,
                    revision: r.get(4)?,
                })
            })
            .map_err(err)?;
        rows.collect::<rusqlite::Result<_>>().map_err(err)
    })
}
fn save(c: &Connection, w: &str, a: Area) -> R<()> {
    let tx = c.unchecked_transaction().map_err(err)?;
    let mandate = a.mandate.trim();
    let skill = a.skill.trim();
    if mandate.is_empty() || mandate.chars().count() > 1200 || skill.chars().count() > 100 {
        return Err(
            "Enter a mandate of 1–1200 characters and a skill title of at most 100 characters."
                .into(),
        );
    }
    let ok:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_world_projects l JOIN projects p ON p.id=l.project_id JOIN palace_worlds w ON w.id=l.world_id JOIN palace_departments d ON d.world_id=w.id WHERE l.project_id=?2 AND w.id=?1 AND d.id=?3 AND d.archived=0 AND w.archived=0 AND p.status<>'archived')",params![w,a.project,a.department],|r|r.get(0)).map_err(err)?;
    if !ok {
        return Err("Choose an active local department and an assigned project.".into());
    }
    let old=tx.query_row("SELECT revision,department_id,mandate,skill FROM company_areas WHERE world_id=?1 AND project_id=?2",[w,&a.project],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,String>(1)?,r.get::<_,String>(2)?,r.get::<_,String>(3)?))).optional().map_err(err)?;
    if old.as_ref().map_or(0, |x| x.0) != a.revision {
        return Err("Area changed. Reload before saving.".into());
    }
    if old.is_some_and(|x| x.1 == a.department && x.2 == mandate && x.3 == skill) {
        return Ok(());
    }
    tx.execute("INSERT INTO company_areas VALUES(?1,?2,?3,?4,?5,1) ON CONFLICT(world_id,project_id) DO UPDATE SET department_id=excluded.department_id,mandate=excluded.mandate,skill=excluded.skill,revision=revision+1",params![w,a.project,a.department,mandate,skill]).map_err(err)?;
    tx.execute("UPDATE palace_work SET state='held',revision=revision+1,reason='Work area changed. Review the new mandate before handoff.' WHERE world_id=?1 AND project_id=?2 AND state IN ('ready','review')",[w,&a.project]).map_err(err)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub fn company_assign_area(world_id: String, area: Area, db: State<Db>) -> R<()> {
    with(&db, |c| save(c, &world_id, area))
}
pub fn member(c: &Connection, w: &str, p: &str, e: &str, owner: bool) -> R<()> {
    let rule = c
        .query_row(
            "SELECT department_id,skill FROM company_areas WHERE world_id=?1 AND project_id=?2",
            [w, p],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(err)?;
    let Some((d, s)) = rule else { return Ok(()) };
    if owner&&!c.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees WHERE world_id=?1 AND id=?2 AND department_id=?3)",params![w,e,d],|r|r.get::<_,bool>(0)).map_err(err)?{return Err("The owner must belong to the accountable department. Another department may contribute.".into())}
    if !s.is_empty()&&!c.query_row("SELECT EXISTS(SELECT 1 FROM palace_skill_checks k JOIN palace_employees e ON e.world_id=k.world_id AND e.id=k.employee_id WHERE k.world_id=?1 AND k.employee_id=?2 AND k.title=?3 COLLATE NOCASE AND k.withdrawn='' AND e.status='active' AND COALESCE((SELECT a.score FROM palace_skill_attempts a JOIN palace_employee_revisions v ON v.world_id=a.world_id AND v.id=a.employee_id AND v.revision=a.profile_revision WHERE a.skill_id=k.id AND a.world_id=k.world_id AND a.employee_id=k.employee_id AND a.profile_revision=e.revision-1 AND v.status IN ('probation','suspended') ORDER BY a.id DESC LIMIT 1),-1)>=k.threshold)",params![w,e,s],|r|r.get::<_,bool>(0)).map_err(err)?{return Err(format!("This assignment requires a passing '{s}' sample for the employee's current activation."))}
    Ok(())
}
pub fn check_job(c: &Connection, w: &str, id: &str) -> R<()> {
    let (p, o, k): (String, String, Option<String>) = c
        .query_row(
            "SELECT project_id,owner,contributor FROM palace_work WHERE world_id=?1 AND id=?2",
            [w, id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(err)?;
    member(c, w, &p, &o, true)?;
    if let Some(e) = k {
        member(c, w, &p, &e, false)?
    }
    Ok(())
}
#[cfg(test)]
mod company_tests {
    use super::*;
    fn fixture() -> Connection {
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','Studio',''),('z','Other','');
 INSERT INTO projects(id,name,created_at,updated_at) VALUES('p','Alpha',1,1);
 INSERT INTO palace_world_projects(world_id,project_id) VALUES('w','p');
 INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Design'),('w','q','Quality'),('z','d','Other');
 INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason) VALUES('w','a','d','Ada','Owner','','',2,'probation','hire'),('w','b','q','Bea','QA','','',2,'probation','hire');
 INSERT INTO palace_skill_checks(id,world_id,employee_id,title,rubric,threshold,required) VALUES('k','w','a','Review','Inspect sample',80,1);
 INSERT INTO palace_skill_attempts(world_id,employee_id,skill_id,profile_revision,score,evidence) VALUES('w','a','k',1,85,'Reviewed sample');
 UPDATE palace_employees SET status='active',revision=2;").unwrap();
        c
    }
    fn rule(revision: i64, skill: &str) -> Area {
        Area {
            project: "p".into(),
            department: "d".into(),
            mandate: "Own the brief".into(),
            skill: skill.into(),
            revision,
        }
    }
    #[test]
    fn shared_project_areas_are_isolated_on_unlink() {
        let c = fixture();
        c.execute_batch("INSERT INTO palace_world_projects(world_id,project_id) VALUES('z','p');
            INSERT INTO company_areas(world_id,project_id,department_id,mandate,skill,revision) VALUES
              ('w','p','d','First company','',1),('z','p','d','Second company','',1);").unwrap();
        assert!(c.execute_batch(include_str!("company_project_v9_down.sql")).is_err());
        assert!(c.is_autocommit());
        c.execute("DELETE FROM palace_world_projects WHERE world_id='w' AND project_id='p'", []).unwrap();
        let remaining: (i64,String) = c.query_row("SELECT count(*),mandate FROM company_areas WHERE world_id='z' AND project_id='p'", [], |r| Ok((r.get(0)?,r.get(1)?))).unwrap();
        assert_eq!(remaining, (1, "Second company".into()));
        assert_eq!(c.query_row("SELECT count(*) FROM projects WHERE id='p'",[],|r| r.get::<_,i64>(0)).unwrap(),1);
        assert_eq!(c.query_row("SELECT count(*) FROM company_areas WHERE world_id='w'",[],|r| r.get::<_,i64>(0)).unwrap(),0);
        assert!(c.prepare("PRAGMA foreign_key_check").unwrap().query([]).unwrap().next().unwrap().is_none());
    }
    #[test]
    fn covered_owner_and_cross_team_contributor() {
        let c = fixture();
        save(&c, "w", rule(0, "")).unwrap();
        assert!(member(&c, "w", "p", "a", true).is_ok());
        assert!(member(&c, "w", "p", "b", true).is_err());
        assert!(member(&c, "w", "p", "b", false).is_ok());
        save(&c, "w", rule(1, "Review")).unwrap();
        assert!(member(&c, "w", "p", "a", true).is_ok());
        assert!(member(&c, "w", "p", "b", false).is_err());
        c.execute(
            "UPDATE palace_employees SET revision=3,mission='Different role' WHERE id='a'",
            [],
        )
        .unwrap();
        assert!(member(&c, "w", "p", "a", true).is_err());
    }
    #[test]
    fn changing_responsibility_holds_only_open_records_and_keeps_history() {
        let c = fixture();
        c.execute_batch("INSERT INTO palace_work(world_id,id,project_id,title,criteria,owner,original_request,state) VALUES('w','open','p','Brief','Status','a','open','review'),('w','done','p','Prior','Status','a','done','accepted');").unwrap();
        save(&c, "w", rule(0, "Review")).unwrap();
        let state = |id: &str| {
            c.query_row(
                "SELECT state,revision FROM palace_work WHERE id=?1",
                [id],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)),
            )
            .unwrap()
        };
        assert_eq!(state("open"), ("held".into(), 2));
        assert_eq!(state("done"), ("accepted".into(), 1));
        save(&c, "w", rule(1, "Review")).unwrap();
        assert_eq!(
            c.query_row("SELECT revision FROM company_areas", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert_eq!(
            c.query_row(
                "SELECT count(*) FROM palace_work_events WHERE work_id='open'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            2
        );
    }
    #[test]
    fn stale_scope_and_department_archive() {
        let c = fixture();
        assert!(save(&c, "z", rule(0, "")).is_err());
        save(&c, "w", rule(0, "")).unwrap();
        assert!(save(&c, "w", rule(0, "Changed")).is_err());
        assert!(c
            .execute(
                "UPDATE palace_departments SET archived=1 WHERE world_id='w' AND id='d'",
                []
            )
            .is_err());
        c.execute("DELETE FROM palace_world_projects WHERE project_id='p'", [])
            .unwrap();
        assert_eq!(
            c.query_row("SELECT count(*) FROM company_areas", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}

#[derive(Serialize)]
pub struct Link {
    name: String,
    role: String,
    manager: String,
    adapter: String,
}
#[tauri::command]
pub fn company_connections(world_id: String, db: State<Db>) -> R<Vec<Link>> {
    with(&db, |c| {
        let mut stmt=c.prepare("SELECT e.name,e.role,CASE WHEN p.manager_id IS NULL THEN 'Director' ELSE coalesce(m.name,'Unavailable') || ' (' || coalesce(m.status,'unavailable') || ')' END,CASE WHEN e.status<>'active' THEN 'Inactive: ' || e.status WHEN coalesce(p.can_report,0)=0 THEN 'Reports disabled' WHEN p.model='' THEN 'Project snapshot' WHEN p.model LIKE 'api/%' THEN 'Configured API: ' || substr(p.model,5) ELSE 'Local model: ' || p.model END FROM palace_employees e LEFT JOIN palace_operating_policy p ON p.world_id=e.world_id AND p.employee_id=e.id LEFT JOIN palace_employees m ON m.world_id=p.world_id AND m.id=p.manager_id WHERE e.world_id=?1 AND e.status<>'retired' ORDER BY e.name,e.id").map_err(err)?;
        let rows = stmt
            .query_map([world_id], |r| {
                Ok(Link {
                    name: r.get(0)?,
                    role: r.get(1)?,
                    manager: r.get(2)?,
                    adapter: r.get(3)?,
                })
            })
            .map_err(err)?;
        rows.collect::<rusqlite::Result<_>>().map_err(err)
    })
}
