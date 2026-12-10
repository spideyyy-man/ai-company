use super::*;
fn fixture() -> Connection {
    let c = crate::db::memory();
    c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','Fixture','');
    INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Test');
    INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason)
    VALUES('w','a','d','Ada','Lead','','',1,'active','test'),('w','b','d','Bea','Analyst','','',1,'active','test');").unwrap();
    c
}
#[test]
fn reporting_cycle_stale_updates_and_retirement_revoke_tools() {
    let c = fixture();
    assert!(authorize_report(&c, "w", "a", "test").is_err());
    let first = get(&c, "w", "a").unwrap();
    save(
        &c,
        "w",
        "a",
        Policy {
            manager_id: Some("b".into()),
            can_report: true,
            ..first
        },
    )
    .unwrap();
    let second = get(&c, "w", "b").unwrap();
    assert!(save(
        &c,
        "w",
        "b",
        Policy {
            manager_id: Some("a".into()),
            ..second
        }
    )
    .is_err());
    assert!(save(
        &c,
        "w",
        "a",
        Policy {
            revision: 1,
            ..get(&c, "w", "a").unwrap()
        }
    )
    .is_err());
    assert!(authorize_report(&c, "w", "a", "test").is_ok());
    c.execute("UPDATE palace_employees SET status='retired',revision=revision+1 WHERE world_id='w' AND id='b'",[]).unwrap();
    assert!(get(&c, "w", "a").unwrap().manager_id.is_none());
    c.execute("UPDATE palace_employees SET status='retired',revision=revision+1 WHERE world_id='w' AND id='a'",[]).unwrap();
    assert!(!get(&c, "w", "a").unwrap().can_report);
}
#[test]
fn bounds_on_models_and_artifact_budget() {
    let c = fixture();
    for model in ["../model;run", "remote-cloud:model", "http://server model"] {
        assert!(save(
            &c,
            "w",
            "a",
            Policy {
                model: model.into(),
                ..get(&c, "w", "a").unwrap()
            }
        )
        .is_err());
    }
    for budget in [0, 21] {
        assert!(save(
            &c,
            "w",
            "a",
            Policy {
                version_budget: budget,
                ..get(&c, "w", "a").unwrap()
            }
        )
        .is_err())
    }
    save(
        &c,
        "w",
        "a",
        Policy {
            can_report: true,
            version_budget: 1,
            model: "local:small".into(),
            ..get(&c, "w", "a").unwrap()
        },
    )
    .unwrap();
    c.execute("INSERT INTO palace_work(world_id,id,project_id,title,criteria,owner,original_request) VALUES('w','job','p','brief','check','a','{}')",[]).unwrap();
    c.execute("INSERT INTO palace_deliveries(world_id,work_id,version,content,owner,profile_revision) VALUES('w','job',1,'a snapshot','a',1)",[]).unwrap();
    assert!(authorize_report(&c, "w", "a", "job").is_err());
}
