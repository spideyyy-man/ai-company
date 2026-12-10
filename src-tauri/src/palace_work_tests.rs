use super::*;

fn fixture() -> Connection {
    let db = crate::db::memory();
    db.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','Studio',''),('z','Elsewhere','');
        INSERT INTO projects(id,name,created_at,updated_at) VALUES('p','Atlas',1,1);
        INSERT INTO palace_world_projects(world_id,project_id) VALUES('w','p');
        INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Engineering'),('z','d','Other');
        INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason)
        VALUES('w','a','d','Alpha','Reviewer','','',1,'active','reviewed'),('w','b','d','Beta','Coordinator','','',1,'active','reviewed'),
        ('z','z-only','d','Echo','Reviewer','','',1,'active','reviewed');").unwrap();
    db.execute(
        "UPDATE palace_operating_policy SET can_report=1,revision=revision+1",
        [],
    )
    .unwrap();
    db
}
fn brief() -> Contract {
    Contract {
        project: "p".into(),
        title: "Check".into(),
        criteria: "Show status".into(),
        owner: "a".into(),
        contributor: None,
    }
}
fn step(kind: &str, revision: i64) -> Action {
    Action {
        kind: kind.into(),
        revision,
        note: Some("Reviewed against criteria".into()),
        owner: None,
        contributor: None,
    }
}
#[test]
fn retries_capacity_scope_and_host_rollback() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, brief()).unwrap();
    delegate(&c, "w", &id, brief()).unwrap();
    let next = uuid::Uuid::new_v4().to_string();
    assert!(delegate(&c, "w", &next, brief()).is_err());
    assert!(delegate(
        &c,
        "w",
        &id,
        Contract {
            title: "Other".into(),
            ..brief()
        }
    )
    .is_err());
    assert!(delegate(&c, "z", &next, brief()).is_err());
    assert!(delegate(
        &c,
        "w",
        &next,
        Contract {
            owner: "z-only".into(),
            ..brief()
        }
    )
    .is_err());
    assert_eq!(
        c.query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        1
    );
    c.execute_batch("CREATE TRIGGER testing_abort BEFORE UPDATE OF status ON tasks BEGIN SELECT RAISE(ABORT,'fixture'); END;").unwrap();
    assert!(action(&c, "w", &id, step("run", 1)).is_err());
    assert_eq!(board(&c, "w").unwrap()[0].state, "ready");
    assert!(board(&c, "w").unwrap()[0].deliveries.is_empty());
}
#[test]
fn retirement_revisions_attribution_and_handoff() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, brief()).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    assert!(action(&c, "w", &id, step("run", 1)).is_err());
    c.execute("UPDATE palace_employees SET status='retired',revision=revision+1 WHERE world_id='w' AND id='a'",[]).unwrap();
    assert_eq!(board(&c, "w").unwrap()[0].state, "held");
    assert!(action(&c, "w", &id, step("accept", 3)).is_err());
    action(
        &c,
        "w",
        &id,
        Action {
            owner: Some("b".into()),
            ..step("handoff", 3)
        },
    )
    .unwrap();
    action(&c, "w", &id, step("run", 4)).unwrap();
    action(&c, "w", &id, step("accept", 5)).unwrap();
    let rows = board(&c, "w").unwrap();
    assert_eq!(rows[0].deliveries[0].author, "b");
    assert_eq!(rows[0].deliveries[1].author, "a");
    assert_eq!(rows[0].events.len(), 6);
    assert_eq!(rows[0].state, "accepted");
    assert!(board(&c, "z").unwrap().is_empty());
}
#[test]
fn removing_project_and_closing_or_deleting_host_task_preserves_history() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, brief()).unwrap();
    c.execute("DELETE FROM palace_world_projects WHERE project_id='p'", [])
        .unwrap();
    assert_eq!(board(&c, "w").unwrap()[0].state, "held");
    assert!(action(&c, "w", &id, step("run", 2)).is_err());
    c.execute("DELETE FROM tasks", []).unwrap();
    assert_eq!(board(&c, "w").unwrap()[0].state, "cancelled");
    assert!(board(&c, "w").unwrap()[0].events.len() >= 3);
}
