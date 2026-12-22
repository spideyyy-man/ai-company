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
        details: None,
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
        delivery_version: if kind == "accept" { Some(if revision >= 4 { 2 } else { 1 }) } else { None },
        criterion_evidence: if kind == "accept" { Some(vec![ReviewEntry { outcome: "met".into(), evidence: "Verified output".into() }]) } else { None },
    }
}

#[test]
fn submitted_cli_output_requires_matching_completed_revision_and_review() {
    let c=fixture();
    let work="00000000-0000-4000-8000-000000000001";
    delegate(&c,"w",work,brief()).unwrap();
    c.execute("INSERT INTO connectivity_executions(id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,output)
        VALUES('run','w','account','a',?1,'codex','/tmp','read_only','running','A useful result')",[work]).unwrap();
    c.execute("INSERT INTO execution_assignment_context(execution_id,world_id,work_id,project_id,work_revision,title,criteria)
        VALUES('run','w',?1,'p',1,'Check','Show status')",[work]).unwrap();
    assert!(submit_run(&c,"z","run").is_err());
    assert!(submit_run(&c,"w","run").is_err());
    c.execute("UPDATE connectivity_executions SET status='succeeded'",[]).unwrap();
    c.execute("UPDATE execution_assignment_context SET work_revision=0",[]).unwrap();
    assert!(submit_run(&c,"w","run").is_err());
    c.execute("UPDATE execution_assignment_context SET work_revision=1",[]).unwrap();
    c.execute("UPDATE connectivity_executions SET employee_id='b'",[]).unwrap();
    assert!(submit_run(&c,"w","run").is_err());
    c.execute("UPDATE connectivity_executions SET employee_id='a',output=' '",[]).unwrap();
    assert!(submit_run(&c,"w","run").is_err());
    c.execute("UPDATE connectivity_executions SET output='A useful result'",[]).unwrap();
    c.execute("UPDATE palace_operating_policy SET can_report=0,revision=revision+1",[]).unwrap();
    assert!(submit_run(&c,"w","run").is_err());
    c.execute("UPDATE palace_operating_policy SET can_report=1,revision=revision+1",[]).unwrap();
    submit_run(&c,"w","run").unwrap();
    let rows=board(&c,"w").unwrap();
    assert_eq!(rows[0].state,"review");
    assert_eq!(rows[0].deliveries[0].content,"A useful result");
    assert_eq!(rows[0].deliveries[0].adapter,"cli-run:run");
    assert!(submit_run(&c,"w","run").is_err());
    action(&c,"w",work,step("accept",2)).unwrap();
    assert_eq!(board(&c,"w").unwrap()[0].state,"accepted");
}
#[test]
fn review_requires_current_delivery_and_complete_met_evidence() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, Contract { criteria: "First check\nSecond check".into(), ..brief() }).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    let make = |version, entries: Vec<ReviewEntry>| Action {
        delivery_version: Some(version), criterion_evidence: Some(entries), ..step("accept", 2)
    };
    let entry = |outcome: &str, evidence: &str| ReviewEntry { outcome: outcome.into(), evidence: evidence.into() };
    assert!(action(&c, "z", &id, make(1, vec![entry("met", "a"), entry("met", "b")])).is_err());
    assert!(action(&c, "w", &id, make(2, vec![entry("met", "a"), entry("met", "b")])).is_err());
    assert!(action(&c, "w", &id, make(1, vec![entry("met", "a")])).is_err());
    assert!(action(&c, "w", &id, make(1, vec![entry("met", "a"), entry("unmet", "b")])).is_err());
    assert!(action(&c, "w", &id, make(1, vec![entry("met", "a"), entry("met", " ")])).is_err());
    assert_eq!(board(&c, "w").unwrap()[0].state, "review");
    assert_eq!(c.query_row("SELECT COUNT(*) FROM palace_review_evidence", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
    action(&c, "w", &id, make(1, vec![entry("met", "a"), entry("met", "b")])).unwrap();
    let work = board(&c, "w").unwrap().remove(0);
    assert_eq!(work.state, "accepted");
    assert_eq!(work.review_evidence.len(), 2);
}
#[test]
fn review_rejects_changed_delivery_snapshot_without_mutation() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, brief()).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    c.execute("UPDATE palace_work SET criteria='Changed criteria' WHERE world_id='w' AND id=?1", [&id]).unwrap();
    assert!(action(&c, "w", &id, step("accept", 2)).is_err());
    assert_eq!(board(&c, "w").unwrap()[0].state, "review");
    assert_eq!(c.query_row("SELECT COUNT(*) FROM palace_review_evidence", [], |r| r.get::<_, i64>(0)).unwrap(), 0);
}

#[test]
fn legacy_empty_criteria_can_be_reviewed_with_a_note() {
    let c = fixture();
    let id = uuid::Uuid::new_v4().to_string();
    delegate(&c, "w", &id, brief()).unwrap();
    c.execute("UPDATE palace_work SET criteria='' WHERE world_id='w' AND id=?1", [&id]).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    c.execute("UPDATE palace_deliveries SET work_revision=NULL, criteria_snapshot=NULL WHERE world_id='w' AND work_id=?1", [&id]).unwrap();
    let mut review = step("accept", 2);
    review.criterion_evidence = None;
    action(&c, "w", &id, review).unwrap();
    assert_eq!(board(&c, "w").unwrap()[0].state, "accepted");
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

fn routed_fixture() -> (Connection, String, Vec<StageSpec>) {
    let c = fixture();
    c.execute_batch("INSERT INTO palace_departments(world_id,id,name) VALUES('w','qa','Quality');
        INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason)
        VALUES('w','q','qa','Quinn','Tester','','',1,'active','reviewed');
        UPDATE palace_operating_policy SET can_report=1,revision=revision+1 WHERE employee_id='q';").unwrap();
    let stages = vec![
        StageSpec {
            department_id: "d".into(),
            owner: "a".into(),
            title: "Summarize scope".into(),
        },
        StageSpec {
            department_id: "qa".into(),
            owner: "q".into(),
            title: "Check evidence".into(),
        },
    ];
    (c, uuid::Uuid::new_v4().to_string(), stages)
}
#[test]
fn project_plan_scope_conflict_and_atomic_dispatch() {
    let (c, _, stages) = routed_fixture();
    let contract = || Contract {
        details: Some(assignment::Details {
            version: 1, brief: "Plan a check".into(), deliverable: "Report".into(),
            inputs: "".into(), priority: "normal".into(), dependencies: vec![],
        }),
        ..brief()
    };
    c.execute("INSERT INTO palace_world_projects(world_id,project_id) VALUES('z','p')", []).unwrap();
    let first = project_plan::save(&c,"w",0,contract(),&stages).unwrap();
    assert!(project_plan::load(&c,"z","p").unwrap().is_none());
    assert!(project_plan::save(&c,"z",0,contract(),&stages).is_err());
    assert!(project_plan::save(&c,"w",0,contract(),&stages).is_err());
    let next = project_plan::save(&c,"w",first.revision,Contract{title:"Revised".into(),..contract()},&stages).unwrap();
    assert!(project_plan::dispatch(&c,"w","p",first.revision).is_err());
    assert!(board(&c,"w").unwrap().is_empty());
    for _ in 0..2 {project_plan::dispatch(&c,"w","p",next.revision).unwrap();}
    let rows = board(&c,"w").unwrap();
    assert_eq!(rows.len(),1);
    assert_eq!(rows[0].title,"Revised");
    action(&c,"w",&next.id,step("run",1)).unwrap();
    action(&c,"w",&next.id,step("accept",2)).unwrap();
    assert_eq!(board(&c,"w").unwrap()[0].owner,"q");
    c.execute("DELETE FROM palace_world_projects WHERE world_id='w'",[]).unwrap();
    assert_eq!(c.query_row("SELECT count(*) FROM project_plans",[],|r|r.get::<_,i64>(0)).unwrap(),0);
}
#[test]
fn routed_approvals_forward_evidence_and_close_once() {
    let (c, id, stages) = routed_fixture();
    delegate_stages(&c, "w", &id, brief(), &stages).unwrap();
    delegate_stages(&c, "w", &id, brief(), &stages).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    action(&c, "w", &id, step("accept", 2)).unwrap();
    assert!(action(&c, "w", &id, step("accept", 2)).is_err());
    let w = board(&c, "w").unwrap().remove(0);
    assert_eq!(
        (
            w.owner.as_str(),
            w.state.as_str(),
            w.stages[0].state.as_str()
        ),
        ("q", "ready", "done")
    );
    action(&c, "w", &id, step("run", 3)).unwrap();
    let work = board(&c, "w").unwrap().remove(0);
    assert!(work.deliveries[0].content.contains("Incoming handoff"));
    assert!(work.deliveries[0]
        .content
        .contains("Reviewed against criteria"));
    action(&c, "w", &id, step("accept", 4)).unwrap();
    let final_work = board(&c, "w").unwrap().remove(0);
    assert_eq!(final_work.state, "accepted");
    assert!(final_work.stages.iter().all(|s| s.state == "done"));
}
#[test]
fn route_rejects_mismatched_teams_and_holds_unavailable_successor() {
    let (c, id, mut stages) = routed_fixture();
    stages[1].owner = "a".into();
    assert!(delegate_stages(&c, "w", &id, brief(), &stages).is_err());
    assert!(board(&c, "w").unwrap().is_empty());
    stages[1].owner = "q".into();
    delegate_stages(&c, "w", &id, brief(), &stages).unwrap();
    action(&c, "w", &id, step("run", 1)).unwrap();
    c.execute("UPDATE palace_employees SET status='suspended',revision=revision+1,reason='Leave' WHERE world_id='w' AND id='q'",[]).unwrap();
    action(&c, "w", &id, step("accept", 2)).unwrap();
    let w = board(&c, "w").unwrap().remove(0);
    assert_eq!(w.state, "held");
    assert_eq!(w.deliveries.len(), 1);
}

#[path = "assignment_tests.rs"]
mod structured;
