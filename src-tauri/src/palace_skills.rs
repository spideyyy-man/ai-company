//! Director-scored work samples. Employee/model output cannot certify a capability.
use crate::{with, Db};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Serialize)]
pub struct Attempt {
    id: i64,
    revision: i64,
    score: i64,
    evidence: String,
    created: String,
}
#[derive(Serialize)]
pub struct Check {
    id: String,
    title: String,
    rubric: String,
    threshold: i64,
    required: bool,
    withdrawn: String,
    attempts: Vec<Attempt>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Change {
    kind: String,
    check_id: String,
    revision: i64,
    last_attempt: i64,
    title: Option<String>,
    rubric: Option<String>,
    threshold: Option<i64>,
    required: Option<bool>,
    score: Option<i64>,
    evidence: Option<String>,
}
fn bounded(v: &Option<String>, max: usize) -> Result<&str, String> {
    let t = v.as_deref().unwrap_or("").trim();
    if t.is_empty() || t.chars().count() > max {
        Err(format!("Enter between 1 and {max} characters."))
    } else {
        Ok(t)
    }
}
fn list(c: &Connection, w: &str, e: &str) -> Result<Vec<Check>, String> {
    let mut q=c.prepare("SELECT id,title,rubric,threshold,required,withdrawn FROM palace_skill_checks WHERE world_id=?1 AND employee_id=?2 ORDER BY withdrawn<>'',title COLLATE NOCASE").inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Checks unavailable.")?;
    let mut rows = q
        .query_map([w, e], |r| {
            Ok(Check {
                id: r.get(0)?,
                title: r.get(1)?,
                rubric: r.get(2)?,
                threshold: r.get(3)?,
                required: r.get(4)?,
                withdrawn: r.get(5)?,
                attempts: vec![],
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Checks unavailable.")?
        .collect::<rusqlite::Result<Vec<_>>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Checks unavailable.")?;
    let mut attempts=c.prepare("SELECT id,profile_revision,score,evidence,created FROM palace_skill_attempts WHERE world_id=?1 AND employee_id=?2 AND skill_id=?3 ORDER BY id DESC LIMIT 12").inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Evidence unavailable.")?;
    for row in &mut rows {
        row.attempts = attempts
            .query_map([w, e, &row.id], |r| {
                Ok(Attempt {
                    id: r.get(0)?,
                    revision: r.get(1)?,
                    score: r.get(2)?,
                    evidence: r.get(3)?,
                    created: r.get(4)?,
                })
            })
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Evidence unavailable.")?
            .collect::<rusqlite::Result<Vec<_>>>()
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Evidence unavailable.")?;
    }
    Ok(rows)
}
pub fn activation_gate(c: &Connection, w: &str, e: &str, revision: i64) -> Result<(), String> {
    let missing:i64=c.query_row("SELECT count(*) FROM palace_skill_checks k WHERE world_id=?1 AND employee_id=?2 AND withdrawn='' AND required=1 AND COALESCE((SELECT score FROM palace_skill_attempts a WHERE a.world_id=k.world_id AND a.employee_id=k.employee_id AND a.skill_id=k.id AND profile_revision=?3 ORDER BY a.id DESC LIMIT 1),-1)<threshold",params![w,e,revision],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Cannot verify the employee's skill checks.")?;
    if missing > 0 {
        Err(format!(
            "Pass {missing} required skill check(s) for this profile before activation."
        ))
    } else {
        Ok(())
    }
}
fn change(c: &Connection, w: &str, e: &str, x: Change) -> Result<(), String> {
    if uuid::Uuid::parse_str(&x.check_id).is_err() {
        return Err("Invalid skill check.".into());
    }
    let tx = c
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Skill checks are busy.")?;
    let ok:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees e JOIN palace_worlds w ON w.id=e.world_id WHERE e.world_id=?1 AND e.id=?2 AND e.revision=?3 AND e.status IN ('probation','suspended') AND w.archived=0)",params![w,e,x.revision],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Employee unavailable.")?;
    if !ok {
        return Err("Reopen the current employee profile. Only probationary or suspended employees can be assessed.".into());
    }
    match x.kind.as_str() {
        "create" => {
            let title = bounded(&x.title, 100)?;
            let rubric = bounded(&x.rubric, 1200)?;
            let threshold = x
                .threshold
                .filter(|n| (1..=100).contains(n))
                .ok_or("Choose a pass mark from 1 to 100.")?;
            let n:i64=tx.query_row("SELECT count(*) FROM palace_skill_checks WHERE world_id=?1 AND employee_id=?2 AND withdrawn=''",[w,e],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Checks unavailable.")?;
            if n >= 32 {
                return Err("At most 32 current checks are supported per employee.".into());
            }
            tx.execute("INSERT INTO palace_skill_checks(id,world_id,employee_id,title,rubric,threshold,required) VALUES(?1,?2,?3,?4,?5,?6,?7)",params![x.check_id,w,e,title,rubric,threshold,x.required.unwrap_or(true)]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"A check with that name or ID already exists.")?;
        }
        "assess" | "withdraw" => {
            let evidence = bounded(&x.evidence, 1600)?;
            let last:i64=tx.query_row("SELECT COALESCE((SELECT max(a.id) FROM palace_skill_attempts a WHERE a.world_id=k.world_id AND a.employee_id=k.employee_id AND a.skill_id=k.id),0) FROM palace_skill_checks k WHERE world_id=?1 AND employee_id=?2 AND id=?3 AND withdrawn=''",params![w,e,x.check_id],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Check unavailable.")?;
            if last != x.last_attempt {
                return Err(
                    "A newer assessment was recorded. Reopen the checks before saving.".into(),
                );
            }
            if x.kind == "withdraw" {
                tx.execute("UPDATE palace_skill_checks SET withdrawn=?4 WHERE world_id=?1 AND employee_id=?2 AND id=?3",params![w,e,x.check_id,evidence]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to withdraw check.")?;
            } else {
                let score = x
                    .score
                    .filter(|n| (0..=100).contains(n))
                    .ok_or("Score must be from 0 to 100.")?;
                tx.execute("INSERT INTO palace_skill_attempts(world_id,employee_id,skill_id,profile_revision,score,evidence) VALUES(?1,?2,?3,?4,?5,?6)",params![w,e,x.check_id,x.revision,score,evidence]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to save assessment.")?;
            }
        }
        _ => return Err("Unknown assessment action.".into()),
    }
    tx.commit()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to save the skill check.".into())
}
#[tauri::command]
pub fn palace_skill_checks(
    world_id: String,
    id: String,
    db: State<Db>,
) -> Result<Vec<Check>, String> {
    with(&db, |c| list(c, &world_id, &id))
}
#[tauri::command]
pub fn palace_change_skill(
    world_id: String,
    id: String,
    input: Change,
    db: State<Db>,
) -> Result<(), String> {
    with(&db, |c| change(c, &world_id, &id, input))
}
#[cfg(test)]
mod tests {
    use super::*;
    const KEY: &str = "e1e05105-265a-4a9a-9a43-24013aa00001";
    fn fixture() -> Connection {
        let c = crate::db::memory();
        c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','Studio',''),('other','Other','');
 INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Reports'),('other','d','Reports');
 INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason)
 VALUES('w','e','d','Ada','Reviewer','','',1,'probation','hired'),('other','e','d','Ada','Reviewer','','',1,'probation','hired');").unwrap();
        c
    }
    fn input(kind: &str, score: i64, last: i64) -> Change {
        Change {
            kind: kind.into(),
            check_id: KEY.into(),
            revision: 1,
            last_attempt: last,
            title: Some("Reconcile totals".into()),
            rubric: Some("Show the source for each number".into()),
            threshold: Some(80),
            required: Some(true),
            score: Some(score),
            evidence: Some("Reviewed sample A".into()),
        }
    }
    #[test]
    fn gate_uses_latest_score_for_the_current_profile_only() {
        let c = fixture();
        change(&c, "w", "e", input("create", 0, 0)).unwrap();
        assert!(activation_gate(&c, "w", "e", 1).is_err());
        change(&c, "w", "e", input("assess", 80, 0)).unwrap();
        assert!(activation_gate(&c, "w", "e", 1).is_ok());
        let last = list(&c, "w", "e").unwrap()[0].attempts[0].id;
        assert!(change(&c, "w", "e", input("assess", 100, 0)).is_err());
        change(&c, "w", "e", input("assess", 79, last)).unwrap();
        assert!(activation_gate(&c, "w", "e", 1).is_err());
        assert!(change(&c, "other", "e", input("assess", 100, 0)).is_err());
        assert!(activation_gate(&c, "other", "e", 1).is_ok());
        let last = list(&c, "w", "e").unwrap()[0].attempts[0].id;
        change(&c, "w", "e", input("assess", 90, last)).unwrap();
        c.execute(
            "UPDATE palace_employees SET revision=2,role='Editor' WHERE world_id='w' AND id='e'",
            [],
        )
        .unwrap();
        assert!(activation_gate(&c, "w", "e", 2).is_err());
        assert!(change(&c, "w", "e", input("assess", 95, last)).is_err());
        assert_eq!(list(&c, "w", "e").unwrap()[0].attempts.len(), 3);
    }
    #[test]
    fn withdrawal_preserves_evidence_and_read_only_states_reject_changes() {
        let c = fixture();
        change(&c, "w", "e", input("create", 0, 0)).unwrap();
        assert!(change(&c, "w", "e", input("create", 0, 0)).is_err());
        assert!(change(&c, "w", "e", input("assess", 101, 0)).is_err());
        let mut no_note = input("withdraw", 0, 0);
        no_note.evidence = Some(" ".into());
        assert!(change(&c, "w", "e", no_note).is_err());
        change(&c, "w", "e", input("assess", 64, 0)).unwrap();
        let last = list(&c, "w", "e").unwrap()[0].attempts[0].id;
        change(&c, "w", "e", input("withdraw", 0, last)).unwrap();
        assert!(activation_gate(&c, "w", "e", 1).is_ok());
        assert_eq!(list(&c, "w", "e").unwrap()[0].attempts[0].score, 64);
        assert!(change(&c, "w", "e", input("assess", 99, last)).is_err());
        c.execute(
            "UPDATE palace_worlds SET archived=1,revision=revision+1 WHERE id='w'",
            [],
        )
        .unwrap();
        assert!(change(&c, "w", "e", input("create", 0, 0)).is_err());
        c.execute("UPDATE palace_employees SET status='retired',revision=revision+1 WHERE world_id='other'",[]).unwrap();
        let mut new = input("create", 0, 0);
        new.revision = 2;
        assert!(change(&c, "other", "e", new).is_err());
    }
}
