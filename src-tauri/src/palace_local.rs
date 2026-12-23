use crate::{palace_policy, worker, Db};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
};
use tauri::State;

const ENDPOINT: &str = "http://127.0.0.1:11434/api/";
pub(crate) fn local_request(method: &str, payload: Option<Value>) -> Result<Value, String> {
    // A fixed OS client and loopback destination. User input goes in the JSON body only.
    let exe = PathBuf::from(
        std::env::var_os("SystemRoot").ok_or("Windows system directory unavailable.")?,
    )
    .join("System32")
    .join("curl.exe");
    let mut command = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command.args([
        "--disable",
        "--silent",
        "--fail",
        "--noproxy",
        "*",
        "--proto",
        "=http",
        "--max-redirs",
        "0",
        "--connect-timeout",
        "3",
        "--max-time",
        "120",
        "--max-filesize",
        "4194304",
    ]);
    if payload.is_some() {
        command.args([
            "-H",
            "Content-Type: application/json",
            "--data-binary",
            "@-",
        ]);
    }
    let mut child = command
        .arg(format!("{ENDPOINT}{method}"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to reach the local Ollama client.")?;
    if let Some(v) = payload {
        if child
            .stdin
            .take()
            .ok_or("Request unavailable.")?
            .write_all(v.to_string().as_bytes())
            .is_err()
        {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Local model request interrupted.".into());
        }
    }
    let result = child
        .wait_with_output()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Local model response unavailable.")?;
    if !result.status.success() {
        return Err("Local Ollama is unavailable, timed out, or rejected the request.".into());
    }
    serde_json::from_slice(&result.stdout)
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unexpected response from local Ollama.".into())
}
pub fn valid_name(n: &str) -> bool {
    !n.is_empty()
        && n.len() <= 160
        && !n.to_ascii_lowercase().contains("cloud")
        && n.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._:-/".contains(&b))
}
pub(crate) fn installed() -> Result<Vec<String>, String> {
    let value = local_request("tags", None)?;
    Ok(value["models"]
        .as_array()
        .ok_or("Installed models unavailable.")?
        .iter()
        .filter(|m| m["remote_model"].is_null() && m["remote_host"].is_null())
        .filter_map(|m| m["name"].as_str())
        .filter(|n| valid_name(n) && !n.to_ascii_lowercase().contains("embed"))
        .map(str::to_string)
        .collect())
}
#[tauri::command]
pub async fn palace_local_models() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(installed)
        .await
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Local model list unavailable.")?
}

#[derive(PartialEq)]
struct Context {
    owner: String,
    model: String,
    profile: i64,
    policy: i64,
    system: String,
    prompt: String,
}
fn context(c: &Connection, w: &str, id: &str, rev: i64) -> Result<Context, String> {
    let mut entry=c.query_row("SELECT a.owner,p.model,e.revision,p.revision,e.role,e.mission,e.instructions,a.title,a.criteria,
        (SELECT content FROM palace_deliveries WHERE world_id=a.world_id AND work_id=a.id AND adapter='project-snapshot' ORDER BY version DESC LIMIT 1)
        FROM palace_work a JOIN palace_employees e ON e.world_id=a.world_id AND e.id=a.owner
        JOIN palace_operating_policy p ON p.world_id=e.world_id AND p.employee_id=e.id
        JOIN palace_world_projects l ON l.world_id=a.world_id AND l.project_id=a.project_id
        JOIN projects h ON h.id=l.project_id AND h.status<>'archived'
        JOIN palace_worlds world ON world.id=a.world_id AND world.archived=0
        WHERE a.world_id=?1 AND a.id=?2 AND a.revision=?3 AND a.state='review' AND e.status='active' AND p.can_report=1",
        params![w,id,rev],|r|Ok(Context{owner:r.get(0)?,model:r.get(1)?,profile:r.get(2)?,policy:r.get(3)?,
        system:format!("Write a concise project brief using only the supplied project snapshot. State unknowns plainly. Role: {}. Mission: {}. Operating instructions: {}.",r.get::<_,String>(4)?,r.get::<_,String>(5)?,r.get::<_,String>(6)?),
        prompt:format!("Brief: {}\nAcceptance criteria: {}\nProject record:\n{}",r.get::<_,String>(7)?,r.get::<_,String>(8)?,r.get::<_,String>(9)?)}))
        .optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Local brief unavailable.")?.ok_or("The assignment or permission changed. Refresh the work desk.")?;
    if !valid_name(&entry.model) {
        return Err("Select an installed model in the owner's operating policy.".into());
    }
    crate::company::check_job(c, w, id)?;
    crate::palace_work::assignment::requirements(c, w, id)?;
    let mandate:Option<String>=c.query_row("SELECT ar.mandate FROM company_areas ar JOIN palace_work a ON ar.world_id=a.world_id AND ar.project_id=a.project_id WHERE a.world_id=?1 AND a.id=?2",[w,id],|r|r.get(0)).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Work area unavailable.")?;
    if let Some(text) = mandate {
        entry
            .prompt
            .push_str("\nDirector-defined department responsibility: ");
        entry.prompt.push_str(&text);
    }

    palace_policy::authorize_report(c, w, &entry.owner, id)?;
    Ok(entry)
}

fn draft(c: &Connection, w: &str, id: &str, rev: i64, allow_cloud: bool) -> Result<(), String> {
    let tx = c
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Run queue unavailable.")?;
    let start = context(&tx, w, id, rev)?;
    tx.execute("UPDATE palace_local_runs SET state='interrupted',reason='Local run timed out or Project OS restarted.',finished=unixepoch()
        WHERE state='running' AND started<unixepoch()-360",[]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Run queue unavailable.")?;
    let run = uuid::Uuid::new_v4().to_string();
    // Reserve one device slot across worlds; bounded local inference shares memory with the desktop.
    let count=tx.execute("INSERT INTO palace_local_runs(id,world_id,work_id,model,state) SELECT ?1,?2,?3,?4,'running'
        WHERE NOT EXISTS (SELECT 1 FROM palace_local_runs WHERE state='running')",params![run,w,id,start.model]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Model is busy.")?;
    if count != 1 {
        return Err("A local model run already has the device slot.".into());
    }
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to reserve model.")?;
    let result = (|| -> Result<(), String> {
        let (adapter, content) = if let Some((provider, model)) = start
            .model
            .strip_prefix("api/")
            .and_then(|s| s.split_once('/'))
        {
            if !allow_cloud {
                return Err(
                    "Use the external provider action to authorize sending this brief.".into(),
                );
            }
            (
                provider,
                crate::providers::generate(w, provider, model, &start.system, &start.prompt)?,
            )
        } else {
            if allow_cloud {
                return Err(
                    "The employee uses a local model. Use the on-device draft action.".into(),
                );
            }
            if !installed()?.contains(&start.model) {
                return Err("The configured model is no longer installed.".into());
            }
            let info = local_request("show", Some(json!({"model":start.model})))?;
            if !info["remote_model"].is_null()
                || !info["remote_host"].is_null()
                || !info["capabilities"]
                    .as_array()
                    .is_some_and(|a| a.iter().any(|x| x == "completion"))
            {
                return Err("Choose an on-device text generation model.".into());
            }
            let generated = local_request(
                "generate",
                Some(
                    json!({"model":start.model,"prompt":start.prompt,"system":start.system,"stream":false,"think":false,
            "options":{"num_predict":384,"num_ctx":4096,"temperature":0.2},"keep_alive":"0s"}),
                ),
            )?;
            let content = generated["response"]
                .as_str()
                .map(str::trim)
                .filter(|v| !v.is_empty() && v.len() <= 32000)
                .ok_or("Model returned no usable brief.")?;
            if generated["done"] != true {
                return Err("The local model did not finish.".into());
            }
            ("ollama", content.to_owned())
        };
        let tx = c
            .unchecked_transaction()
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to record model response.")?;
        if context(&tx, w, id, rev)? != start {
            return Err(
                "Employee configuration changed during generation. The result was discarded."
                    .into(),
            );
        }
        tx.execute("INSERT INTO palace_deliveries(world_id,work_id,version,content,owner,profile_revision,adapter,model)
            SELECT ?1,?2,COALESCE(MAX(version),0)+1,?3,?4,?5,?7,?6 FROM palace_deliveries WHERE world_id=?1 AND work_id=?2",
            params![w,id,content,start.owner,start.profile,start.model,adapter]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to record model artifact.")?;
        tx.execute("UPDATE palace_work SET revision=revision+1,reason='Model draft ready for Director review.' WHERE world_id=?1 AND id=?2",[w,id]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to record draft.")?;
        tx.execute(
            "UPDATE palace_local_runs SET state='completed',finished=unixepoch() WHERE id=?1",
            [&run],
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to finish run.")?;
        tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Unable to finish run.".into())
    })();
    if let Err(reason) = &result {
        c.execute("UPDATE palace_local_runs SET state='failed',finished=unixepoch(),reason=?2 WHERE id=?1",params![run,reason]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Unable to record run failure.")?;
    }
    result
}
#[tauri::command]
pub async fn palace_local_draft(
    world_id: String,
    id: String,
    revision: i64,
    allow_cloud: Option<bool>,
    db: State<'_, Db>,
) -> Result<(), String> {
    worker(db.1.clone(), move |c| {
        draft(c, &world_id, &id, revision, allow_cloud.unwrap_or(false))
    })
    .await
}
