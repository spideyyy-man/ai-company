use super::*;
use crate::connectivity::build_employee_context;

fn details(dependencies: Vec<String>) -> assignment::Details {
    assignment::Details {
        version: 1,
        brief: "Audit inventory".into(),
        inputs: "Inventory.csv".into(),
        deliverable: "Signed count report".into(),
        priority: "high".into(),
        dependencies,
    }
}
fn request(owner: &str, deps: Vec<String>) -> Contract {
    Contract {
        owner: owner.into(),
        details: Some(details(deps)),
        ..brief()
    }
}
fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[test]
fn replacing_dependencies_is_atomic_and_keeps_past_requirements() {
    let c = fixture();
    let accepted = id();
    let pending = id();
    let work = id();
    delegate(&c, "w", &accepted, brief()).unwrap();
    action(&c, "w", &accepted, step("run", 1)).unwrap();
    action(&c, "w", &accepted, step("accept", 2)).unwrap();
    delegate(&c, "w", &pending, brief()).unwrap();
    let original = vec![accepted.clone(), pending.clone()];
    delegate(&c, "w", &work, request("b", original.clone())).unwrap();
    for invalid in [vec![accepted.clone(), accepted.clone()], vec![id()]] {
        assert!(assignment::edit(&c, "w", &work, 1, "Bad", "Changed", &details(invalid)).is_err());
        let row = board(&c, "w")
            .unwrap()
            .into_iter()
            .find(|row| row.id == work)
            .unwrap();
        assert_eq!(row.revision, 1);
        assert_eq!(row.title, "Check");
        assert_eq!(row.events.len(), 1);
        assert_eq!(row.blocked_by, vec![pending.clone()]);
        assert_eq!(row.details.unwrap().dependencies, original);
    }
    let revised = details(vec![accepted]);
    assert!(assignment::edit(&c, "z", &work, 1, "Other", "Foreign", &revised).is_err());
    assignment::edit(&c, "w", &work, 1, "Ready", "Check count", &revised).unwrap();
    assert!(assignment::blocked(&c, "w", &work).unwrap().is_empty());
    let context = build_employee_context(&c, "w", "b", Some(&work), Some(2)).unwrap();
    assert!(context.contains("Check count"));
    let raw: String = c.query_row(
        "SELECT details FROM palace_contract_revisions WHERE world_id='w' AND work_id=?1 AND revision=1",
        [&work], |r| r.get(0),
    ).unwrap();
    assert_eq!(
        serde_json::from_str::<assignment::Details>(&raw)
            .unwrap()
            .dependencies,
        original
    );
}

#[test]
fn downgrade_refuses_open_work_and_reopening_restores_closed_contracts() {
    let c = fixture();
    assert!(c.execute_batch(include_str!("company_project_v9_down.sql")).is_err());
    crate::db::empty_features_to_v9(&c);
    c.execute_batch(include_str!("company_project_v9_down.sql")).unwrap();
    let work = id();
    delegate(&c, "w", &work, request("a", vec![])).unwrap();
    let rollback = include_str!("assignment_v8_down.sql");
    assert!(c.execute_batch(rollback).is_err());
    assert!(c.is_autocommit());
    assert!(assignment::load(&c, "w", &work).unwrap().is_some());
    // This is a historical schema fixture, not the current review API.
    c.execute("UPDATE palace_work SET state='review',revision=revision+1 WHERE world_id='w' AND id=?1", [&work]).unwrap();
    c.execute("UPDATE palace_work SET state='accepted',revision=revision+1 WHERE world_id='w' AND id=?1", [&work]).unwrap();
    c.execute_batch(rollback).unwrap();
    assert_eq!(
        c.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        7
    );
    let path = std::env::temp_dir().join(format!("contract-{}.sqlite", id()));
    c.execute("VACUUM INTO ?1", [path.to_str().unwrap()])
        .unwrap();
    for _ in 0..2 {
        let migrated = crate::db::open(&path).unwrap();
        let row = board(&migrated, "w").unwrap().remove(0);
        assert_eq!(row.state, "accepted");
        assert_eq!(row.details.unwrap().deliverable, "Signed count report");
        assert_eq!(row.revision, 3);
        assert_eq!(row.events.len(), 3);
        assert_eq!(
            migrated
                .query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            15
        );
    }
    std::fs::remove_file(path).unwrap();
}

#[test]
fn routed_contract_rejects_nul_and_requires_current_revision_at_each_stage() {
    let (c, work, mut stages) = routed_fixture();
    let original = stages[1].title.clone();
    stages[1].title = "Review\0hidden".into();
    assert!(delegate_stages(&c, "w", &work, request("a", vec![]), &stages).is_err());
    assert!(board(&c, "w").unwrap().is_empty());
    stages[1].title = original;
    delegate_stages(&c, "w", &work, request("a", vec![]), &stages).unwrap();
    assert!(build_employee_context(&c, "w", "a", Some(&work), None).is_err());
    let first = build_employee_context(&c, "w", "a", Some(&work), Some(1)).unwrap();
    assert!(first.contains(&stages[0].title));
    action(&c, "w", &work, step("run", 1)).unwrap();
    action(&c, "w", &work, step("accept", 2)).unwrap();
    assert!(build_employee_context(&c, "w", "q", Some(&work), None).is_err());
    assert!(build_employee_context(&c, "w", "q", Some(&work), Some(1)).is_err());
    let next = build_employee_context(&c, "w", "q", Some(&work), Some(3)).unwrap();
    assert!(next.contains(&stages[1].title));
    assert!(next.contains("Inventory.csv"));
}

#[test]
fn legacy_retries_and_explicit_upgrade_preserve_evidence() {
    let c = fixture();
    let work = id();
    let legacy = r#"{"project":"p","title":"Check","criteria":"Show status","owner":"a","contributor":null}"#;
    let old = serde_json::from_str(legacy).unwrap();
    delegate(&c, "w", &work, old).unwrap();
    assert_eq!(serde_json::to_string(&brief()).unwrap(), legacy);
    assert!(board(&c, "w").unwrap()[0].details.is_none());
    let original = build_employee_context(&c, "w", "a", Some(&work), None).unwrap();
    assert!(!original.contains("Expected deliverable:"));
    assignment::edit(
        &c,
        "w",
        &work,
        1,
        "Count stock",
        "Match all SKUs",
        &details(vec![]),
    )
    .unwrap();
    delegate(&c, "w", &work, brief()).unwrap();
    let row = board(&c, "w").unwrap().remove(0);
    assert_eq!(row.events.len(), 2);
    assert_eq!(row.title, "Count stock");
    assert_eq!(row.details.unwrap().brief, "Audit inventory");
    assert!(build_employee_context(&c, "w", "a", Some(&work), None).is_err());
    assert!(assignment::edit(&c, "w", &work, 1, "Conflict", "Stale", &details(vec![])).is_err());
    assert!(build_employee_context(&c, "w", "a", Some(&work), Some(1)).is_err());
    assert!(build_employee_context(&c, "w", "b", Some(&work), Some(2)).is_err());
    assert!(build_employee_context(&c, "z", "z-only", Some(&work), None).is_err());
    let context = build_employee_context(&c, "w", "a", Some(&work), Some(2)).unwrap();
    for expected in [
        "Match all SKUs",
        "Count stock",
        "Signed count report",
        "Audit inventory",
        "Inventory.csv",
        "Priority: high",
    ] {
        assert!(context.contains(expected));
    }
    assert!(!context.contains("Show status"));
    assert_eq!(
        c.query_row("SELECT title FROM tasks", [], |r| r.get::<_, String>(0))
            .unwrap(),
        "Count stock"
    );
}

#[test]
fn dependencies_block_both_execution_paths_until_director_accepts() {
    let c = fixture();
    let first = id();
    let second = id();
    delegate(&c, "w", &first, brief()).unwrap();
    delegate(&c, "w", &second, request("b", vec![first.clone()])).unwrap();
    assert_eq!(board(&c, "w").unwrap()[0].blocked_by, vec![first.clone()]);
    assert!(action(&c, "w", &second, step("run", 1))
        .unwrap_err()
        .contains("blocked"));
    assert!(build_employee_context(&c, "w", "b", Some(&second), Some(1))
        .unwrap_err()
        .contains("blocked"));
    action(&c, "w", &first, step("run", 1)).unwrap();
    assert!(action(&c, "w", &second, step("run", 1)).is_err());
    action(&c, "w", &first, step("accept", 2)).unwrap();
    assert!(board(&c, "w").unwrap()[0].blocked_by.is_empty());
    build_employee_context(&c, "w", "b", Some(&second), Some(1)).unwrap();
    action(&c, "w", &second, step("run", 1)).unwrap();
    assert!(board(&c, "w").unwrap()[0].deliveries[0]
        .content
        .contains("Inventory.csv"));
    assert!(assignment::edit(&c, "w", &second, 2, "T", "C", &details(vec![])).is_err());
}

#[test]
fn invalid_contracts_fail_atomically() {
    let c = fixture();
    let work = id();
    for (key, value) in [
        ("brief", "  "),
        ("deliverable", ""),
        ("priority", "critical"),
    ] {
        let mut contract = request("a", vec![]);
        let d = contract.details.as_mut().unwrap();
        match key {
            "brief" => d.brief = value.into(),
            "priority" => d.priority = value.into(),
            _ => d.deliverable = value.into(),
        }
        assert!(delegate(&c, "w", &work, contract).is_err());
    }
    let mut wrong = request("a", vec![]);
    wrong.details.as_mut().unwrap().version = 2;
    assert!(delegate(&c, "w", &work, wrong).is_err());
    assert!(delegate(&c, "w", &work, request("a", vec![work.clone()])).is_err());
    let foreign = id();
    c.execute("INSERT INTO palace_work(world_id,id,project_id,title,criteria,owner,original_request) VALUES ('z',?1,'other','Foreign','Scope','z-only','{}')",[&foreign]).unwrap();
    assert!(delegate(&c, "w", &work, request("a", vec![foreign])).is_err());
    assert_eq!(
        c.query_row("SELECT count(*) FROM tasks", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        0
    );
}

#[test]
fn cycles_and_active_runs_cannot_overwrite_requirements() {
    let c = fixture();
    let first = id();
    let second = id();
    delegate(&c, "w", &first, request("a", vec![])).unwrap();
    delegate(&c, "w", &second, request("b", vec![first.clone()])).unwrap();
    assert!(
        assignment::edit(&c, "w", &first, 1, "Cycle", "Fail", &details(vec![second]))
            .unwrap_err()
            .contains("cycle")
    );
    assert_eq!(board(&c, "w").unwrap()[1].revision, 1);
    c.execute("INSERT INTO connectivity_executions(id,world_id,account_id,work_id,runtime,working_directory,permission_mode,status) VALUES('r','w','acct',?1,'codex','C:/fixture','read_only','running')",[&first]).unwrap();
    assert!(assignment::edit(&c, "w", &first, 1, "Changed", "Updated", &details(vec![])).is_err());
    c.execute(
        "UPDATE connectivity_executions SET status='failed' WHERE id='r'",
        [],
    )
    .unwrap();
    assignment::edit(&c, "w", &first, 1, "Changed", "Updated", &details(vec![])).unwrap();
    assert_eq!(
        c.query_row(
            "SELECT count(*) FROM palace_contract_revisions WHERE work_id=?1",
            [&first],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        2
    );
    c.execute(
        "UPDATE palace_operating_policy SET can_report=0,revision=revision+1",
        [],
    )
    .unwrap();
    assert!(action(&c, "w", &first, step("run", 2)).is_err());
}
