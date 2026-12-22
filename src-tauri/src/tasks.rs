use rusqlite::{params, Connection};
pub struct Task {
    pub id: String,
    pub title: String,
}
pub fn create_in_transaction(c: &Connection, project: &str, title: &str) -> Result<Task, String> {
    let title = title.trim();
    if title.is_empty() || title.chars().count() > 200 {
        return Err("Give this assignment a title of 1–200 characters.".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    c.execute(
        "INSERT INTO tasks(id,project_id,title,status) VALUES(?1,?2,?3,'ready')",
        params![id, project, title],
    )
    .map_err(|e| e.to_string())?;
    Ok(Task {
        id,
        title: title.into(),
    })
}
pub fn status_in_transaction(c: &Connection, id: &str, status: &str) -> Result<(), String> {
    if c.execute("UPDATE tasks SET status=?2 WHERE id=?1", [id, status])
        .map_err(|e| e.to_string())?
        != 1
    {
        return Err("Assignment no longer exists.".into());
    }
    Ok(())
}
