//! Director-managed departments, versioned employee profiles, and employment history.
use crate::{with, Db};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

const DB_ERROR: &str = "Workforce records are unavailable.";
const CONFLICT: &str = "This record has changed. Refresh before saving.";
const DEPARTMENT_FIELDS: &str = "id,name,archived,revision";
const EMPLOYEE_FIELDS: &str =
    "id,revision,status,name,role,department_id,mission,instructions,capacity";

#[derive(Debug, PartialEq, Serialize)]
pub struct Department {
    id: String,
    name: String,
    archived: bool,
    revision: i64,
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Profile {
    name: String,
    role: String,
    department_id: String,
    mission: String,
    instructions: String,
    capacity: i64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Employee {
    id: String,
    revision: i64,
    status: String,
    #[serde(flatten)]
    profile: Profile,
}

#[derive(Serialize)]
pub struct Roster {
    departments: Vec<Department>,
    employees: Vec<Employee>,
    heads: Vec<(String, String)>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmployeeRevision {
    #[serde(flatten)]
    employee: Employee,
    reason: String,
    recorded_at: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DepartmentRevision {
    #[serde(flatten)]
    department: Department,
    recorded_at: String,
}

fn department(row: &Row<'_>) -> rusqlite::Result<Department> {
    Ok(Department {
        id: row.get(0)?,
        name: row.get(1)?,
        archived: row.get(2)?,
        revision: row.get(3)?,
    })
}

fn employee(row: &Row<'_>) -> rusqlite::Result<Employee> {
    Ok(Employee {
        id: row.get(0)?,
        revision: row.get(1)?,
        status: row.get(2)?,
        profile: Profile {
            name: row.get(3)?,
            role: row.get(4)?,
            department_id: row.get(5)?,
            mission: row.get(6)?,
            instructions: row.get(7)?,
            capacity: row.get(8)?,
        },
    })
}

fn get_department(c: &Connection, world: &str, id: &str) -> Result<Department, String> {
    c.query_row(
        &format!("SELECT {DEPARTMENT_FIELDS} FROM palace_departments WHERE world_id=?1 AND id=?2"),
        params![world, id],
        department,
    )
    .optional()
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?
    .ok_or_else(|| "Department not found in this world.".into())
}

fn get_employee(c: &Connection, world: &str, id: &str) -> Result<Employee, String> {
    c.query_row(
        &format!("SELECT {EMPLOYEE_FIELDS} FROM palace_employees WHERE world_id=?1 AND id=?2"),
        params![world, id],
        employee,
    )
    .optional()
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?
    .ok_or_else(|| "Employee not found in this world.".into())
}

fn check_world(c: &Connection, world: &str, editing: bool) -> Result<(), String> {
    let archived: bool = c
        .query_row(
            "SELECT archived FROM palace_worlds WHERE id=?1",
            [world],
            |r| r.get(0),
        )
        .optional()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?
        .ok_or("World not found.")?;
    if editing && archived {
        return Err("Restore this world before changing its workforce.".into());
    }
    Ok(())
}

fn live_department(c: &Connection, world: &str, id: &str) -> Result<(), String> {
    if get_department(c, world, id)?.archived {
        return Err("Restore or select an active department.".into());
    }
    Ok(())
}

fn checked_id(id: &str) -> Result<String, String> {
    Uuid::parse_str(id)
        .map(|v| v.to_string())
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Invalid workforce ID.".into())
}

fn label(value: &str) -> Result<String, String> {
    let s = value.trim();
    if s.is_empty() || s.chars().count() > 100 || s.chars().any(char::is_control) {
        return Err("Enter a name or role of 1 to 100 characters on a single line.".into());
    }
    Ok(s.to_owned())
}

fn prose(value: &str, max: usize) -> Result<String, String> {
    let value = value.trim();
    if value.chars().count() > max
        || value
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\r' | '\n' | '\t'))
    {
        return Err(format!("Enter plain text of up to {max} characters."));
    }
    Ok(value.to_owned())
}

impl Profile {
    fn validated(self) -> Result<Self, String> {
        if !(1..=32).contains(&self.capacity) {
            return Err("Set capacity between 1 and 32 assignments.".into());
        }
        Ok(Self {
            name: label(&self.name)?,
            role: label(&self.role)?,
            department_id: checked_id(&self.department_id)?,
            mission: prose(&self.mission, 2000)?,
            instructions: prose(&self.instructions, 8000)?,
            capacity: self.capacity,
        })
    }
}

fn roster(c: &Connection, world: &str) -> Result<Roster, String> {
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let result = roster_in_transaction(&tx, world)?;
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

fn roster_in_transaction(tx: &Connection, world: &str) -> Result<Roster, String> {
    check_world(tx, world, false)?;
    let read = || -> rusqlite::Result<Roster> {
        let mut d = tx.prepare(&format!("SELECT {DEPARTMENT_FIELDS} FROM palace_departments WHERE world_id=?1 ORDER BY archived,name COLLATE NOCASE,id"))?;
        let departments = d
            .query_map([world], department)?
            .collect::<rusqlite::Result<_>>()?;
        let mut e = tx.prepare(&format!("SELECT {EMPLOYEE_FIELDS} FROM palace_employees WHERE world_id=?1 ORDER BY name COLLATE NOCASE,id"))?;
        let employees = e
            .query_map([world], employee)?
            .collect::<rusqlite::Result<_>>()?;
        let mut h = tx.prepare("SELECT h.department_id,h.employee_id FROM department_heads h JOIN palace_employees e ON e.world_id=h.world_id AND e.id=h.employee_id AND e.department_id=h.department_id AND e.status<>'retired' WHERE h.world_id=?1")?;
        let heads = h
            .query_map([world], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(Roster {
            departments,
            employees,
            heads,
        })
    };
    read().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

fn create_department(
    c: &Connection,
    world: &str,
    id: &str,
    name: &str,
) -> Result<Department, String> {
    let id = checked_id(id)?;
    let name = label(name)?;
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    check_world(&tx, world, true)?;
    let first: Option<String> = tx.query_row("SELECT name FROM palace_department_revisions WHERE world_id=?1 AND id=?2 AND revision=1",
        params![world,id],|r| r.get(0)).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if let Some(existing) = first {
        if existing != name {
            return Err(CONFLICT.into());
        }
    } else {
        check_department_name(&tx, world, &id, &name)?;
        tx.execute(
            "INSERT INTO palace_departments(world_id,id,name) VALUES(?1,?2,?3)",
            params![world, id, name],
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    }
    let result = get_department(&tx, world, &id)?;
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

fn check_department_name(c: &Connection, world: &str, id: &str, name: &str) -> Result<(), String> {
    let used: bool = c.query_row("SELECT EXISTS(SELECT 1 FROM palace_departments WHERE world_id=?1 AND id<>?2 AND name=?3 COLLATE NOCASE AND archived=0)",
        params![world,id,name],|r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    if used {
        return Err("An active department already has that name.".into());
    }
    Ok(())
}

fn configure_department(
    c: &Connection,
    world: &str,
    id: &str,
    revision: i64,
    name: &str,
    archived: bool,
) -> Result<Department, String> {
    let name = label(name)?;
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    check_world(&tx, world, true)?;
    let current = get_department(&tx, world, id)?;
    if current.revision != revision {
        return Err(CONFLICT.into());
    }
    if archived {
        let members: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees WHERE world_id=?1 AND department_id=?2 AND status<>'retired')",
            params![world,id],|r| r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
        if members {
            return Err(
                "Transfer or retire this department’s employees before archiving it.".into(),
            );
        }
    } else {
        check_department_name(&tx, world, id, &name)?;
    }
    if current.name != name || current.archived != archived {
        tx.execute("UPDATE palace_departments SET name=?3,archived=?4,revision=revision+1 WHERE world_id=?1 AND id=?2 AND revision=?5",
            params![world,id,name,archived,revision]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    }
    let result = get_department(&tx, world, id)?;
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

fn save(
    c: &Connection,
    world: &str,
    id: &str,
    revision: i64,
    profile: Profile,
) -> Result<Employee, String> {
    let id = checked_id(id)?;
    let p = profile.validated()?;
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    check_world(&tx, world, true)?;
    if revision == 0 {
        let first = tx.query_row(&format!("SELECT {EMPLOYEE_FIELDS} FROM palace_employee_revisions WHERE world_id=?1 AND id=?2 AND revision=1"),
            params![world,id],employee).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
        if let Some(existing) = first {
            if existing.profile != p {
                return Err(CONFLICT.into());
            }
        } else {
            live_department(&tx, world, &p.department_id)?;
            tx.execute("INSERT INTO palace_employees(world_id,id,name,role,department_id,mission,instructions,capacity,reason)
                VALUES(?1,?2,?3,?4,?5,?6,?7,?8,'Hired on probation')",
                params![world,id,p.name,p.role,p.department_id,p.mission,p.instructions,p.capacity]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
        }
    } else {
        let current = get_employee(&tx, world, &id)?;
        if current.revision != revision {
            return Err(CONFLICT.into());
        }
        if current.status == "retired" {
            return Err("Restore this employee to probation before editing.".into());
        }
        live_department(&tx, world, &p.department_id)?;
        if current.profile != p {
            tx.execute("UPDATE palace_employees SET name=?3,role=?4,department_id=?5,mission=?6,instructions=?7,capacity=?8,
                reason='Profile edited',revision=revision+1 WHERE world_id=?1 AND id=?2 AND revision=?9",
                params![world,id,p.name,p.role,p.department_id,p.mission,p.instructions,p.capacity,revision]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
        }
    }
    let result = get_employee(&tx, world, &id)?;
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

fn transition(
    c: &Connection,
    world: &str,
    id: &str,
    revision: i64,
    status: &str,
    reason: &str,
) -> Result<Employee, String> {
    let reason = prose(reason, 1000)?;
    if reason.is_empty() {
        return Err("Record a reason for the employment change.".into());
    }
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    check_world(&tx, world, true)?;
    let current = get_employee(&tx, world, id)?;
    if current.revision != revision {
        return Err(CONFLICT.into());
    }
    let allowed = matches!(
        (current.status.as_str(), status),
        ("probation", "active" | "suspended" | "retired")
            | ("active", "suspended" | "retired")
            | ("suspended", "probation" | "active" | "retired")
            | ("retired", "probation")
    );
    if !allowed {
        return Err("That employment change is unavailable from the current status.".into());
    }
    if status == "active" {
        crate::palace_skills::activation_gate(&tx, world, id, revision)?;
    }
    if status != "retired" {
        live_department(&tx, world, &current.profile.department_id)?;
    }
    tx.execute("UPDATE palace_employees SET status=?3,reason=?4,revision=revision+1 WHERE world_id=?1 AND id=?2 AND revision=?5",
        params![world,id,status,reason,revision]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let result = get_employee(&tx, world, id)?;
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

fn employee_history(
    c: &Connection,
    world: &str,
    id: &str,
) -> Result<Vec<EmployeeRevision>, String> {
    get_employee(c, world, id)?;
    let mut s = c.prepare(&format!("SELECT {EMPLOYEE_FIELDS},reason,recorded_at FROM palace_employee_revisions WHERE world_id=?1 AND id=?2 ORDER BY revision DESC")).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let rows = s
        .query_map(params![world, id], |r| {
            Ok(EmployeeRevision {
                employee: employee(r)?,
                reason: r.get(9)?,
                recorded_at: r.get(10)?,
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    rows.collect::<rusqlite::Result<_>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

fn department_history(
    c: &Connection,
    world: &str,
    id: &str,
) -> Result<Vec<DepartmentRevision>, String> {
    get_department(c, world, id)?;
    let mut s = c.prepare(&format!("SELECT {DEPARTMENT_FIELDS},recorded_at FROM palace_department_revisions WHERE world_id=?1 AND id=?2 ORDER BY revision DESC")).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let rows = s
        .query_map(params![world, id], |r| {
            Ok(DepartmentRevision {
                department: department(r)?,
                recorded_at: r.get(4)?,
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    rows.collect::<rusqlite::Result<_>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}

#[derive(Serialize)]
pub struct CampusSnapshot {
    token: String,
    roster: Roster,
    board: Vec<crate::palace_work::Work>,
}

fn read_campus(
    c: &Connection,
    world: &str,
    previous: Option<&str>,
) -> Result<Option<CampusSnapshot>, String> {
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    // Other connections advance data_version. This connection advances total_changes.
    // Running jobs may also cross the six-minute interruption threshold without a write.
    let external: i64 = tx
        .query_row("PRAGMA data_version", [], |r| r.get(0))
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let (changes, expired): (i64, i64) = tx
        .query_row(
            "SELECT total_changes(), count(*) FROM palace_local_runs
         WHERE world_id=?1 AND state='running' AND started<unixepoch()-360",
            [world],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    let token = format!("{world}:{changes}:{external}:{expired}");
    let result = if previous == Some(&token) {
        None
    } else {
        Some(CampusSnapshot {
            token,
            roster: roster_in_transaction(&tx, world)?,
            board: crate::palace_work::board(&tx, world)?,
        })
    };
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    Ok(result)
}

#[tauri::command]
pub fn campus_snapshot(
    world_id: String,
    previous: Option<String>,
    db: State<Db>,
) -> Result<Option<CampusSnapshot>, String> {
    with(&db, |c| read_campus(c, &world_id, previous.as_deref()))
}
#[tauri::command]
pub fn palace_roster(world_id: String, db: State<Db>) -> Result<Roster, String> {
    with(&db, |c| roster(c, &world_id))
}
#[tauri::command]
pub fn palace_create_department(
    world_id: String,
    id: String,
    name: String,
    db: State<Db>,
) -> Result<Department, String> {
    with(&db, |c| create_department(c, &world_id, &id, &name))
}
// A head must belong to the department and still work there; an empty id clears it.
fn set_head(c: &Connection, world: &str, department: &str, employee: &str) -> Result<(), String> {
    let tx = c.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    check_world(&tx, world, true)?;
    live_department(&tx, world, department)?;
    if employee.is_empty() {
        tx.execute("DELETE FROM department_heads WHERE world_id=?1 AND department_id=?2", params![world, department]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    } else {
        let member = get_employee(&tx, world, employee)?;
        if member.profile.department_id != department || member.status == "retired" {
            return Err("Choose someone who works in this department.".into());
        }
        tx.execute("INSERT INTO department_heads(world_id,department_id,employee_id) VALUES(?1,?2,?3) ON CONFLICT(world_id,department_id) DO UPDATE SET employee_id=excluded.employee_id",
            params![world, department, employee]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR)?;
    }
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| DB_ERROR.into())
}
#[tauri::command]
pub fn palace_set_department_head(world_id: String, department_id: String, employee_id: String, db: State<Db>) -> Result<(), String> {
    with(&db, |c| set_head(c, &world_id, &department_id, &employee_id))
}
#[tauri::command]
pub fn palace_configure_department(
    world_id: String,
    id: String,
    revision: i64,
    name: String,
    archived: bool,
    db: State<Db>,
) -> Result<Department, String> {
    with(&db, |c| {
        configure_department(c, &world_id, &id, revision, &name, archived)
    })
}
#[tauri::command]
pub fn palace_save_employee(
    world_id: String,
    id: String,
    revision: i64,
    profile: Profile,
    db: State<Db>,
) -> Result<Employee, String> {
    with(&db, |c| save(c, &world_id, &id, revision, profile))
}
#[tauri::command]
pub fn palace_transition_employee(
    world_id: String,
    id: String,
    revision: i64,
    status: String,
    reason: String,
    db: State<Db>,
) -> Result<Employee, String> {
    with(&db, |c| {
        if status == "suspended" || status == "retired" { crate::connectivity::ensure_nothing_running(c, &world_id, Some(&id))?; }
        transition(c, &world_id, &id, revision, &status, &reason)
    })
}
#[tauri::command]
pub fn palace_employee_history(
    world_id: String,
    id: String,
    db: State<Db>,
) -> Result<Vec<EmployeeRevision>, String> {
    with(&db, |c| employee_history(c, &world_id, &id))
}
#[tauri::command]
pub fn palace_department_history(
    world_id: String,
    id: String,
    db: State<Db>,
) -> Result<Vec<DepartmentRevision>, String> {
    with(&db, |c| department_history(c, &world_id, &id))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn id() -> String {
        Uuid::new_v4().to_string()
    }

    fn setup(c: &Connection) -> (String, String) {
        let (world, department) = (id(), id());
        crate::palace::create(c, &world, "Studio", "").unwrap();
        create_department(c, &world, &department, "Engineering").unwrap();
        (world, department)
    }

    #[test]
    fn heads_belong_to_their_department() {
        let c = crate::db::memory();
        let (world, dept) = setup(&c);
        let other = id();
        create_department(&c, &world, &other, "Design").unwrap();
        let (mae, ian) = (id(), id());
        save(&c, &world, &mae, 0, profile(&dept)).unwrap();
        save(&c, &world, &ian, 0, profile(&other)).unwrap();
        assert!(set_head(&c, &world, &dept, &ian).is_err(), "someone from another department");
        set_head(&c, &world, &dept, &mae).unwrap();
        assert_eq!(roster(&c, &world).unwrap().heads, vec![(dept.clone(), mae.clone())]);
        transition(&c, &world, &mae, 1, "retired", "left").unwrap();
        assert!(roster(&c, &world).unwrap().heads.is_empty(), "retired heads are not shown");
        set_head(&c, &world, &dept, "").unwrap();
    }

    fn profile(department: &str) -> Profile {
        Profile {
            name: "Mae".into(),
            role: "Reviewer".into(),
            department_id: department.into(),
            mission: "Check acceptance evidence".into(),
            instructions: "Write a review".into(),
            capacity: 2,
        }
    }

    #[test]
    fn campus_poll_skips_unchanged_data_and_isolates_each_company() {
        let c = crate::db::memory();
        let (world, dept) = setup(&c);
        let (other, _) = setup(&c);
        let before = read_campus(&c, &world, None).unwrap().unwrap();
        assert!(read_campus(&c, &world, Some(&before.token))
            .unwrap()
            .is_none());
        save(&c, &world, &id(), 0, profile(&dept)).unwrap();
        let after = read_campus(&c, &world, Some(&before.token))
            .unwrap()
            .unwrap();
        assert_eq!(after.roster.employees.len(), 1);
        assert!(read_campus(&c, &other, Some(&after.token))
            .unwrap()
            .unwrap()
            .roster
            .employees
            .is_empty());
    }

    #[test]
    fn lifecycle_preserves_identity_audit_revisions_and_restores_only_to_probation() {
        let c = crate::db::memory();
        let (w, d) = setup(&c);
        let e = id();
        let hire = save(&c, &w, &e, 0, profile(&d)).unwrap();
        assert_eq!((hire.status.as_str(), hire.revision), ("probation", 1));
        assert_eq!(hire, save(&c, &w, &e, 0, profile(&d)).unwrap());
        let mut conflicting = profile(&d);
        conflicting.name = "Other".into();
        assert!(save(&c, &w, &e, 0, conflicting).is_err());
        assert!(transition(&c, &w, &e, 1, "active", " ").is_err());
        assert!(transition(&c, &w, &e, 1, "invented", "Invalid").is_err());
        transition(&c, &w, &e, 1, "active", "Evaluation passed").unwrap();
        assert!(save(&c, &w, &e, 1, profile(&d)).is_err());
        let mut edited = profile(&d);
        edited.capacity = 3;
        save(&c, &w, &e, 2, edited).unwrap();
        transition(&c, &w, &e, 3, "suspended", "Coverage changed").unwrap();
        transition(&c, &w, &e, 4, "retired", "Position closed").unwrap();
        assert!(save(&c, &w, &e, 5, profile(&d)).is_err());
        assert!(transition(&c, &w, &e, 5, "active", "Shortcut").is_err());
        configure_department(&c, &w, &d, 1, "Reviews", true).unwrap();
        assert!(transition(&c, &w, &e, 5, "probation", "Rehire").is_err());
        configure_department(&c, &w, &d, 2, "Reviews", false).unwrap();
        let restored = transition(&c, &w, &e, 5, "probation", "Rehire").unwrap();
        assert_eq!(restored.id, e);
        let records = employee_history(&c, &w, &e).unwrap();
        assert_eq!(records.len(), 6);
        assert_eq!(records[0].reason, "Rehire");
        assert_eq!(records[1].employee.status, "retired");
        assert_eq!(records[2].employee.status, "suspended");
        assert_eq!(records[5].employee.profile.capacity, 2);
        assert_eq!(records[0].employee.profile.capacity, 3);
        assert_eq!(department_history(&c, &w, &d).unwrap().len(), 3);
    }

    #[test]
    fn archived_world_and_cross_world_mutations_are_rejected() {
        let c = crate::db::memory();
        let (w, d) = setup(&c);
        let (other, other_d) = setup(&c);
        let e = id();
        assert!(save(&c, &w, &e, 0, profile(&other_d)).is_err());
        save(&c, &w, &e, 0, profile(&d)).unwrap();
        assert!(employee_history(&c, &other, &e).is_err());
        assert!(transition(&c, &other, &e, 1, "active", "Wrong world").is_err());
        assert!(configure_department(&c, &w, &d, 1, "Reviews", true).is_err());
        assert!(create_department(&c, &w, &id(), "engineering").is_err());
        crate::palace::set_archived(&c, &w, 1, true).unwrap();
        assert!(save(&c, &w, &e, 1, profile(&d)).is_err());
        assert!(create_department(&c, &w, &id(), "Design").is_err());
        assert!(configure_department(&c, &w, &d, 1, "Design", false).is_err());
        assert!(transition(&c, &w, &e, 1, "active", "Blocked").is_err());
        assert_eq!(roster(&c, &w).unwrap().employees.len(), 1);
        assert_eq!(roster(&c, &other).unwrap().employees.len(), 0);
        assert!(roster(&c, &id()).is_err());
    }

    #[test]
    fn disk_reopen_preserves_profiles_and_history_and_rejects_invalid_fields() {
        let path = std::env::temp_dir().join(format!("workforce-{}.sqlite", id()));
        let c = crate::db::open(&path).unwrap();
        let (w, d) = setup(&c);
        let e = id();
        let mut invalid = profile(&d);
        invalid.capacity = 0;
        assert!(save(&c, &w, &e, 0, invalid).is_err());
        let mut invalid = profile(&d);
        invalid.instructions = "x".repeat(8001);
        assert!(save(&c, &w, &e, 0, invalid).is_err());
        let saved = save(&c, &w, &e, 0, profile(&d)).unwrap();
        drop(c);
        let reopened = crate::db::open(&path).unwrap();
        assert_eq!(roster(&reopened, &w).unwrap().employees, vec![saved]);
        assert_eq!(employee_history(&reopened, &w, &e).unwrap().len(), 1);
        drop(reopened);
        std::fs::remove_file(&path).unwrap();
    }
}
