use crate::{with,Db};
use rusqlite::{params,Connection,OptionalExtension};
use serde::{Deserialize,Serialize};
use tauri::State;

#[derive(Serialize,Deserialize)]
#[serde(rename_all="camelCase",deny_unknown_fields)]
pub struct Instructions { instructions:String, skill_text:String, revision:i64 }

pub(crate) fn validate_scope(c:&Connection,w:&str,d:&str)->Result<(),String>{
 let ok:bool=c.query_row("SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0) AND (?2='' OR EXISTS(SELECT 1 FROM palace_departments WHERE world_id=?1 AND id=?2 AND archived=0))",params![w,d],|r|r.get(0)).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to check scope.")?;
 if ok {Ok(())} else {Err("Company or department is unavailable.".into())}
}
fn get(c:&Connection,w:&str,d:&str)->Result<Instructions,String>{
 validate_scope(c,w,d)?;
 c.query_row("SELECT instructions,skill_text,revision FROM operating_instructions WHERE world_id=?1 AND department_id=?2",params![w,d],|r|Ok(Instructions{instructions:r.get(0)?,skill_text:r.get(1)?,revision:r.get(2)?})).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Instructions unavailable.".into()).map(|v|v.unwrap_or(Instructions{instructions:String::new(),skill_text:String::new(),revision:0}))
}
fn save(c:&Connection,w:&str,d:&str,v:Instructions)->Result<(),String>{
 validate_scope(c,w,d)?;
 if v.instructions.chars().count()>8000 || v.skill_text.chars().count()>16000 || v.instructions.contains('\0') || v.skill_text.contains('\0') {return Err("Instructions exceed the limit or contain invalid characters.".into())}
 let n=if v.revision==0 {c.execute("INSERT OR IGNORE INTO operating_instructions(world_id,department_id,instructions,skill_text) VALUES(?1,?2,?3,?4)",params![w,d,v.instructions,v.skill_text])} else {c.execute("UPDATE operating_instructions SET instructions=?3,skill_text=?4,revision=revision+1 WHERE world_id=?1 AND department_id=?2 AND revision=?5",params![w,d,v.instructions,v.skill_text,v.revision])}.inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to save instructions.")?;
 if n==1 {Ok(())} else {Err("Instructions changed. Reload before saving.".into())}
}
#[tauri::command]
pub fn get_instructions(world_id:String,department_id:String,db:State<Db>)->Result<Instructions,String>{with(&db,|c|get(c,&world_id,&department_id))}
#[tauri::command]
pub fn save_instructions(world_id:String,department_id:String,value:Instructions,db:State<Db>)->Result<(),String>{with(&db,|c|save(c,&world_id,&department_id,value))}
pub(crate) fn context(c:&Connection,w:&str,d:&str)->Result<String,String>{
 let mut out=String::new();
 for (id,label) in [("","Company"),(d,"Department")] {if label=="Department" && d.is_empty(){continue} let v=get(c,w,id)?; if !v.instructions.trim().is_empty(){out.push_str(&format!("\n{label} instructions:\n{}\n",v.instructions));} if !v.skill_text.trim().is_empty(){out.push_str(&format!("\n{label} supplied skill instructions:\n{}\n",v.skill_text));}}
 Ok(out)
}
#[cfg(test)] mod tests {use super::*; #[test] fn scoped_versioned(){let c=crate::db::memory();c.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('w','A',''),('z','B',''); INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Design');").unwrap();save(&c,"w","d",Instructions{instructions:"Test".into(),skill_text:"Skill".into(),revision:0}).unwrap(); assert!(context(&c,"w","d").unwrap().contains("Skill"));assert!(get(&c,"z","d").is_err());assert!(save(&c,"w","d",Instructions{instructions:String::new(),skill_text:String::new(),revision:0}).is_err());}}

#[cfg(test)]
#[test]
fn skill_snapshots_are_scoped_versioned_and_removable() {
    let c = crate::db::memory();
    c.execute_batch(
        "INSERT INTO palace_worlds(id,name,description) VALUES('w','A',''),('z','B','');
         INSERT INTO palace_departments(world_id,id,name) VALUES
            ('w','d','Design'),('w','q','QA'),('z','b','Design');"
    ).unwrap();
    let snapshot = |text: &str, revision| Instructions {
        instructions: String::new(),
        skill_text: text.into(),
        revision,
    };
    save(&c, "w", "", snapshot("Company only", 0)).unwrap();
    save(&c, "w", "d", snapshot("First\n\nSecond", 0)).unwrap();
    let design = context(&c, "w", "d").unwrap();
    assert!(design.contains("Company only"));
    assert!(design.contains("First\n\nSecond"));
    assert!(context(&c, "w", "q").unwrap().contains("Company only"));
    assert!(!context(&c, "w", "q").unwrap().contains("First"));
    assert!(!context(&c, "w", "").unwrap().contains("First"));
    assert!(context(&c, "z", "b").unwrap().is_empty());
    assert!(save(&c, "z", "d", snapshot("foreign", 0)).is_err());
    assert!(save(&c, "w", "d", snapshot("bad\0", 1)).is_err());
    assert!(save(&c, "w", "d", snapshot(&"x".repeat(16_001), 1)).is_err());
    assert_eq!(get(&c, "w", "d").unwrap().revision, 1);
    save(&c, "w", "d", snapshot("", 1)).unwrap();
    assert!(save(&c, "w", "d", snapshot("stale", 1)).is_err());
    assert_eq!(context(&c, "w", "d").unwrap(), context(&c, "w", "").unwrap());
    c.execute_batch("UPDATE palace_departments SET archived=1,revision=revision+1 WHERE id='d'").unwrap();
    assert!(save(&c, "w", "d", snapshot("archived", 2)).is_err());
}
