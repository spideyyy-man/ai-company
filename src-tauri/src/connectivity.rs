use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use std::{
    collections::HashMap,
    fs,
    process::Child,
    sync::{Arc, LazyLock, Mutex},
    path::{Path, PathBuf},
};
use tauri::State;

type R<T> = Result<T, String>;

#[derive(Serialize)]
pub struct ConnectedAccount {
    id: String,
    world_id: String,
    provider_id: String,
    label: String,
    auth_kind: String,
    status: String,
    runtime: Option<String>,
}

fn safe_label(value: &str) -> bool {
    let s = value.trim();
    !s.is_empty() && s.chars().count() <= 80 && !s.chars().any(char::is_control)
}

fn supported_api_provider(provider: &str) -> bool {
    matches!(
        provider,
        "openai" | "anthropic" | "google" | "openrouter" | "groq" | "deepseek" | "mistral" | "xai"
    )
}

#[cfg(windows)]
mod vault {
    use super::*;
    use std::{ffi::c_void, ptr};

    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    #[link(name = "Crypt32")]
    extern "system" {
        fn CryptProtectData(
            input: *const DataBlob,
            description: *const u16,
            entropy: *const DataBlob,
            reserved: *mut c_void,
            prompt: *mut c_void,
            flags: u32,
            output: *mut DataBlob,
        ) -> i32;
        fn CryptUnprotectData(
            input: *const DataBlob,
            description: *mut *mut u16,
            entropy: *const DataBlob,
            reserved: *mut c_void,
            prompt: *mut c_void,
            flags: u32,
            output: *mut DataBlob,
        ) -> i32;
    }
    #[link(name = "Kernel32")]
    extern "system" {
        fn LocalFree(memory: *mut c_void) -> *mut c_void;
    }

    pub fn store(root: &Path, id: &str, secret: &[u8]) -> R<String> {
        if secret.is_empty() || secret.len() > 16_384 {
            return Err("Credential size is invalid.".into());
        }
        let input = DataBlob {
            cb_data: secret.len() as u32,
            pb_data: secret.as_ptr() as *mut u8,
        };
        let mut output = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptProtectData(
                &input,
                ptr::null(),
                ptr::null(),
                ptr::null_mut(),
                ptr::null_mut(),
                1,
                &mut output,
            )
        };
        if ok == 0 || output.pb_data.is_null() {
            return Err("Windows credential encryption failed.".into());
        }
        let encrypted =
            unsafe { std::slice::from_raw_parts(output.pb_data, output.cb_data as usize).to_vec() };
        unsafe {
            LocalFree(output.pb_data as *mut c_void);
        }
        fs::create_dir_all(root).map_err(|_| "Credential vault unavailable.")?;
        let path = root.join(format!("{id}.dpapi"));
        let temp = root.join(format!("{id}.tmp"));
        fs::write(&temp, encrypted).map_err(|_| "Could not write encrypted credential.")?;
        fs::rename(&temp, &path).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| {
            let _ = fs::remove_file(&temp);
            "Could not commit encrypted credential."
        })?;
        Ok(path.to_string_lossy().into_owned())
    }

    pub fn load(path: &str) -> R<Vec<u8>> {
        let encrypted = fs::read(path).map_err(|_| "Encrypted credential is unavailable.")?;
        let input = DataBlob {
            cb_data: encrypted.len() as u32,
            pb_data: encrypted.as_ptr() as *mut u8,
        };
        let mut output = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &input,
                ptr::null_mut(),
                ptr::null(),
                ptr::null_mut(),
                ptr::null_mut(),
                1,
                &mut output,
            )
        };
        if ok == 0 || output.pb_data.is_null() {
            return Err(
                "Windows could not decrypt this account credential for the current user.".into(),
            );
        }
        let value =
            unsafe { std::slice::from_raw_parts(output.pb_data, output.cb_data as usize).to_vec() };
        unsafe {
            LocalFree(output.pb_data as *mut c_void);
        }
        Ok(value)
    }
    pub fn remove(path: &str) {
        let _ = fs::remove_file(path);
    }
}

#[cfg(not(windows))]
mod vault {
    use super::*;
    pub fn store(_: &Path, _: &str, _: &[u8]) -> R<String> {
        Err("Secure account storage is currently supported on Windows only.".into())
    }
    pub fn load(_: &str) -> R<Vec<u8>> {
        Err("Secure account storage is currently supported on Windows only.".into())
    }
    pub fn remove(_: &str) {}
}

fn account_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ConnectedAccount> {
    Ok(ConnectedAccount {
        id: row.get(0)?,
        world_id: row.get(1)?,
        provider_id: row.get(2)?,
        label: row.get(3)?,
        auth_kind: row.get(4)?,
        status: row.get(5)?,
        runtime: row.get(6)?,
    })
}

#[tauri::command]
pub fn connectivity_accounts(world_id: String, db: State<crate::Db>) -> R<Vec<ConnectedAccount>> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let mut stmt = conn
        .prepare(
            "SELECT a.id,a.world_id,a.provider_id,a.label,a.auth_kind,a.status,c.runtime
         FROM provider_accounts a LEFT JOIN cli_environments c ON c.account_id=a.id
         WHERE a.world_id=?1 ORDER BY a.provider_id,a.created_at",
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load connected accounts.")?;
    let rows = stmt
        .query_map([world_id], account_from_row)
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load connected accounts.")?;
    rows.collect::<Result<Vec<_>, _>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read connected accounts.".into())
}

#[tauri::command]
pub fn connectivity_add_api_account(
    world_id: String,
    provider_id: String,
    label: String,
    api_key: String,
    db: State<crate::Db>,
) -> R<String> {
    if !supported_api_provider(&provider_id) {
        return Err("Unsupported API provider.".into());
    }
    if !safe_label(&label) {
        return Err("Account name must be 1–80 characters.".into());
    }
    let key = api_key.trim();
    if !(8..=16_384).contains(&key.len()) || key.chars().any(char::is_whitespace) {
        return Err("Enter a valid API credential.".into());
    }
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let active: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)",
            [&world_id],
            |r| r.get(0),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Company unavailable.")?;
    if !active {
        return Err("Connect accounts to an active company.".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let credential_ref = uuid::Uuid::new_v4().to_string();
    let vault_root =
        db.1.parent()
            .unwrap_or(Path::new("."))
            .join("credential-vault");
    let locator = vault::store(&vault_root, &credential_ref, key.as_bytes())?;
    let tx = conn
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not start account transaction.")?;
    let result = (|| -> R<()> {
        tx.execute(
            "INSERT INTO credential_vault_refs(id,backend,locator) VALUES(?1,'windows_dpapi',?2)",
            params![credential_ref, locator],
        )
        .map_err(|_| "Could not register encrypted credential.")?;
        tx.execute("INSERT INTO provider_accounts(id,world_id,provider_id,label,auth_kind,status,credential_ref) VALUES(?1,?2,?3,?4,'api_key','pending_validation',?5)", params![id,world_id,provider_id,label.trim(),credential_ref]).map_err(|e| {
            if e.to_string().contains("UNIQUE") { "An account with this name already exists for that provider.".to_string() } else { "Could not save provider account.".to_string() }
        })?;
        Ok(())
    })();
    if let Err(error) = result {
        let _ = tx.rollback();
        vault::remove(&locator);
        return Err(error);
    }
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| {
        vault::remove(&locator);
        "Could not commit provider account.".to_string()
    })?;
    Ok(id)
}

#[tauri::command]
pub fn connectivity_create_cli_account(
    world_id: String,
    runtime: String,
    label: String,
    db: State<crate::Db>,
) -> R<String> {
    let (provider_id, isolation) = match runtime.as_str() {
        "claude_code" => ("anthropic", "claude_config_dir"),
        "codex" => ("openai", "codex_home"),
        "gemini" => ("google", "gemini_home"),
        _ => return Err("Choose Claude Code, Codex or Gemini.".into()),
    };
    if !safe_label(&label) {
        return Err("Account name must be 1–80 characters.".into());
    }
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let active: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)",
            [&world_id],
            |r| r.get(0),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Company unavailable.")?;
    if !active {
        return Err("Connect accounts to an active company.".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let root =
        db.1.parent()
            .unwrap_or(Path::new("."))
            .join("cli-accounts")
            .join(&runtime);
    let profile = root.join(&id);
    fs::create_dir_all(&profile).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not create isolated CLI profile.")?;
    let tx = conn
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not start account transaction.")?;
    let result = (|| -> R<()> {
        tx.execute("INSERT INTO provider_accounts(id,world_id,provider_id,label,auth_kind,status) VALUES(?1,?2,?3,?4,'cli','needs_auth')", params![id,world_id,provider_id,label.trim()]).map_err(|e| {
            if e.to_string().contains("UNIQUE") { "An account with this name already exists for that provider.".to_string() } else { "Could not save CLI account.".to_string() }
        })?;
        tx.execute("INSERT INTO cli_environments(account_id,runtime,profile_path,isolation_strategy) VALUES(?1,?2,?3,?4)", params![id,runtime,profile.to_string_lossy(),isolation]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not register isolated CLI profile.")?;
        Ok(())
    })();
    if let Err(error) = result {
        let _ = tx.rollback();
        let _ = fs::remove_dir_all(&profile);
        return Err(error);
    }
    tx.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| {
        let _ = fs::remove_dir_all(&profile);
        "Could not commit CLI account.".to_string()
    })?;
    Ok(id)
}

#[tauri::command]
pub fn connectivity_cli_login(account_id: String, db: State<crate::Db>) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let (runtime, profile): (String, String) = conn
        .query_row(
            "SELECT runtime,profile_path FROM cli_environments WHERE account_id=?1",
            [&account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI account not found.")?;
    let (provider, args, env_name) = match runtime.as_str() {
        "claude_code" => (
            "claude",
            vec!["auth".to_string(), "login".to_string()],
            "CLAUDE_CONFIG_DIR",
        ),
        "codex" => ("codex", vec!["login".to_string()], "CODEX_HOME"),
        // Gemini has no login command: its own first screen offers "Sign in with Google".
        "gemini" => ("gemini", vec![], "GEMINI_CLI_HOME"),
        _ => return Err("Unsupported CLI runtime.".into()),
    };
    let cli = crate::terminal_accounts::install(provider)?.ok_or(format!(
        "{runtime} CLI is not installed in a supported location."
    ))?;
    // Signing in here would replace the sign-in the owner uses everywhere else on this computer.
    if profile.starts_with(DEVICE) { return Err("This company uses the sign-in this computer already has. Renew it in Claude or Codex itself, or remove it under Advanced to sign in with another account here.".into()); }
    let profile_path = PathBuf::from(&profile);
    fs::create_dir_all(&profile_path).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI profile unavailable.")?;
    let mut command = if runtime == "gemini" {
        // Its sign-in screen needs a real keyboard console, which only "start" gives a window app's child.
        let target = cli.command();
        let parts: Vec<String> = std::iter::once(target.get_program()).chain(target.get_args()).map(|p| p.to_string_lossy().into_owned()).collect();
        if parts.iter().any(|p| p.contains(['&', '|', '<', '>', '^', '%', '"'])) {
            return Err("Gemini is installed in a folder this app cannot open safely.".into());
        }
        let mut start = std::process::Command::new("cmd");
        start.args(["/c", "start", "Sign in with Google"]).args(parts);
        start
    } else {
        cli.command()
    };
    use_profile(&mut command, env_name, &profile);
    command
        .args(args)
        .current_dir(&profile_path)
        .stdin(std::process::Stdio::null());
    if runtime == "gemini" {
        gemini_google_sign_in(&mut command);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x00000010);
    }
    command
        .spawn()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| format!("Could not launch {runtime} sign-in."))?;
    conn.execute(
        "UPDATE provider_accounts SET status='needs_auth',updated_at=unixepoch() WHERE id=?1",
        [&account_id],
    )
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update account state.")?;
    Ok(())
}

#[tauri::command]
pub fn connectivity_models(account_id: String, db: State<crate::Db>) -> R<Vec<ModelEntry>> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let mut stmt = conn
        .prepare(
            "SELECT model_id,COALESCE(display_name,model_id),enabled FROM model_catalog
         WHERE account_id=?1 ORDER BY model_id",
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load account models.")?;
    let rows = stmt
        .query_map([account_id], |r| {
            Ok(ModelEntry {
                model_id: r.get(0)?,
                display_name: r.get(1)?,
                enabled: r.get::<_, i64>(2)? == 1,
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load account models.")?;
    rows.collect::<Result<Vec<_>, _>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read account models.".into())
}

#[tauri::command]
pub fn connectivity_set_model_enabled(
    account_id: String,
    model_id: String,
    enabled: bool,
    db: State<crate::Db>,
) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let changed = conn
        .execute(
            "UPDATE model_catalog SET enabled=?1 WHERE account_id=?2 AND model_id=?3",
            params![if enabled { 1 } else { 0 }, account_id, model_id],
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update model permission.")?;
    if changed == 0 {
        return Err("Model is not registered to this account.".into());
    }
    Ok(())
}
/// The environment variable each agent reads its API key from when it runs without a sign-in.
/// Gemini picks its sign-in from the environment when nobody is there to choose, and drops to
/// ask-every-time permissions in a folder it has not been told to trust; the owner chose this folder.
fn gemini_google_sign_in(command: &mut std::process::Command) {
    command.env("GOOGLE_GENAI_USE_GCA", "true").env("GEMINI_CLI_TRUST_WORKSPACE", "true");
}

fn key_variable(cli: &str) -> &'static str {
    if cli == "codex" { "CODEX_API_KEY" } else { "ANTHROPIC_API_KEY" }
}
/// An empty agent profile for an API-key account, so the owner's own sign-in is never used.
fn key_profile(database: &Path, account_id: &str) -> PathBuf {
    database.parent().unwrap_or(Path::new(".")).join("cli-accounts").join("key").join(account_id)
}
/// A profile folder this app created: `<app data>/cli-accounts/<agent>/<id>`.
fn own_profile(made: &Path, profile: &str) -> bool {
    Path::new(profile).strip_prefix(made).is_ok_and(|rest| rest.components().count() == 2 && rest.components().all(|c| matches!(c, std::path::Component::Normal(_))))
}

/// Marks an account that is the sign-in this Windows user already has, not a separate profile folder.
const DEVICE: &str = "device:";

/// Points an agent at the account's own profile, or leaves it on this computer's sign-in.
fn use_profile(command: &mut std::process::Command, variable: &str, profile: &str) {
    if !profile.starts_with(DEVICE) { command.env(variable, profile); }
}

/// Where the agent keeps its conversations for this account.
fn profile_folder(runtime: &str, profile: &str) -> Option<PathBuf> {
    if !profile.starts_with(DEVICE) { return Some(profile.into()); }
    let (variable, folder) = if runtime == "codex" { ("CODEX_HOME", ".codex") } else { ("CLAUDE_CONFIG_DIR", ".claude") };
    std::env::var_os(variable).map(PathBuf::from).or_else(|| Some(PathBuf::from(std::env::var_os("USERPROFILE")?).join(folder)))
}

fn ensure_account_idle(conn: &rusqlite::Connection, account_id: &str) -> R<()> {
    let active: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM connectivity_executions WHERE account_id=?1 AND status IN ('queued','running'))",
        [account_id],
        |row| row.get(0),
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not check whether the account has active executions.")?;
    if active {
        return Err("This account has active executions. Wait for them to finish before removing it.".into());
    }
    Ok(())
}

#[tauri::command]
pub fn connectivity_remove_account(account_id: String, db: State<crate::Db>) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    ensure_account_idle(&conn, &account_id)?;
    let vault_locator: Option<String> = conn.query_row(
        "SELECT v.locator FROM provider_accounts a LEFT JOIN credential_vault_refs v ON v.id=a.credential_ref WHERE a.id=?1",
        [&account_id], |r| r.get(0)
    ).optional().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not inspect account.")?.flatten();
    let profile: Option<String> = conn
        .query_row(
            "SELECT profile_path FROM cli_environments WHERE account_id=?1",
            [&account_id],
            |r| r.get(0),
        )
        .optional()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not inspect CLI profile.")?;
    conn.execute("DELETE FROM provider_accounts WHERE id=?1", [&account_id])
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not remove account.")?;
    if let Some(path) = vault_locator {
        // Only for a row that existed, so the id is one this app generated.
        let _ = fs::remove_dir_all(key_profile(&db.1, &account_id));
        vault::remove(&path);
        let _ = conn.execute(
            "DELETE FROM credential_vault_refs WHERE locator=?1",
            [&path],
        );
    }
    // Only folders this app made. The sign-in of this computer belongs to its user.
    let made = db.1.parent().unwrap_or(Path::new(".")).join("cli-accounts");
    if let Some(path) = profile.filter(|p| own_profile(&made, p)) {
        let _ = fs::remove_dir_all(path);
    }
    Ok(())
}

/// Resolve a credential only inside the backend process; callers must never return it to the frontend.
pub(crate) fn load_api_credential(conn: &rusqlite::Connection, account_id: &str) -> R<String> {
    let locator: String = conn.query_row("SELECT v.locator FROM provider_accounts a JOIN credential_vault_refs v ON v.id=a.credential_ref WHERE a.id=?1 AND a.auth_kind='api_key'", [account_id], |r| r.get(0)).map_err(|_| "API account credential not found.")?;
    let bytes = vault::load(&locator)?;
    String::from_utf8(bytes).map_err(|_| "Stored provider credential is invalid.".into())
}
#[tauri::command]
pub async fn connectivity_validate_api_account(
    account_id: String,
    db: State<'_, crate::Db>,
) -> R<Vec<String>> {
    let (provider, key) = {
        let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
        let provider: String = conn
            .query_row(
                "SELECT provider_id FROM provider_accounts WHERE id=?1 AND auth_kind='api_key'",
                [&account_id],
                |r| r.get(0),
            )
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "API account not found.")?;
        let key = load_api_credential(&conn, &account_id)?;
        (provider, key)
    };
    let models = tauri::async_runtime::spawn_blocking(move || {
        crate::providers::validate_api_key(&provider, &key)
    })
    .await
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Provider validation interrupted.")??;
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let tx = conn
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update account models.")?;
    tx.execute(
        "DELETE FROM model_catalog WHERE account_id=?1",
        [&account_id],
    )
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not refresh model catalogue.")?;
    for model in &models {
        tx.execute(
            "INSERT INTO model_catalog(account_id,model_id,display_name) VALUES(?1,?2,?2)",
            params![account_id, model],
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save model catalogue.")?;
    }
    tx.execute(
        "UPDATE provider_accounts SET status='connected',updated_at=unixepoch() WHERE id=?1",
        [&account_id],
    )
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update account status.")?;
    tx.commit()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not commit provider validation.")?;
    Ok(models)
}
/// Asks the agent itself whether this profile is signed in.
async fn signed_in(runtime: String, profile: String) -> R<bool> {
    let (provider, args, env_name) = match runtime.as_str() {
        "claude_code" => ("claude", ["auth", "status"], "CLAUDE_CONFIG_DIR"),
        "codex" => ("codex", ["login", "status"], "CODEX_HOME"),
        _ => return Err("Unsupported CLI runtime.".into()),
    };
    tauri::async_runtime::spawn_blocking(move || -> R<bool> {
        let cli =
            crate::terminal_accounts::install(provider)?.ok_or("CLI executable not found.")?;
        let mut command = cli.command();
        use_profile(&mut command, env_name, &profile);
        command
            .args(args)
            .current_dir(if profile.starts_with(DEVICE) { std::env::temp_dir() } else { PathBuf::from(&profile) })
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let mut child = command
            .spawn()
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not inspect CLI account.")?;
        let start = std::time::Instant::now();
        loop {
            if let Some(status) = child.try_wait().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI status unavailable.")? {
                return Ok(status.success());
            }
            // A cold start on a busy computer takes several seconds.
            if start.elapsed() > std::time::Duration::from_secs(20) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("CLI status check timed out.".into());
            }
            std::thread::sleep(std::time::Duration::from_millis(60));
        }
    })
    .await
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI status check interrupted.")?
}

/// Connects the Claude or ChatGPT sign-in this computer already has. Nothing is copied: the agent
/// keeps using its own files, and removing the account here leaves that sign-in alone.
#[tauri::command]
pub async fn connectivity_use_device_account(world_id: String, runtime: String, db: State<'_, crate::Db>) -> R<String> {
    let (provider, isolation, label) = match runtime.as_str() {
        "claude_code" => ("anthropic", "claude_config_dir", "Claude on this computer"),
        "codex" => ("openai", "codex_home", "ChatGPT on this computer"),
        _ => return Err("Choose Claude or ChatGPT.".into()),
    };
    if !signed_in(runtime.clone(), DEVICE.into()).await? {
        return Err("This computer is not signed in yet. Sign in first.".into());
    }
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    add_device_account(&conn, &world_id, &runtime, provider, isolation, label)
}

fn add_device_account(conn: &rusqlite::Connection, world_id: &str, runtime: &str, provider: &str, isolation: &str, label: &str) -> R<String> {
    let failed = |e: rusqlite::Error| { crate::errlog::record(&e, file!(), line!()); "Could not save this account.".to_string() };
    let tx = conn.unchecked_transaction().map_err(failed)?;
    let profile = format!("{DEVICE}{world_id}:{runtime}");
    let known: Option<String> = tx.query_row("SELECT account_id FROM cli_environments WHERE profile_path=?1", [&profile], |r| r.get(0)).optional().map_err(failed)?;
    let id = known.clone().unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    if known.is_some() {
        tx.execute("UPDATE provider_accounts SET status='connected',updated_at=unixepoch() WHERE id=?1", [&id]).map_err(failed)?;
    } else {
        let active: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM palace_worlds WHERE id=?1 AND archived=0)", [world_id], |r| r.get(0)).map_err(failed)?;
        if !active { return Err("Connect accounts to an active company.".into()); }
        tx.execute("INSERT INTO provider_accounts(id,world_id,provider_id,label,auth_kind,status) VALUES(?1,?2,?3,?4,'cli','connected')", params![id, world_id, provider, label]).map_err(failed)?;
        tx.execute("INSERT INTO cli_environments(account_id,runtime,profile_path,isolation_strategy) VALUES(?1,?2,?3,?4)", params![id, runtime, profile, isolation]).map_err(failed)?;
    }
    tx.commit().map_err(failed)?;
    Ok(id)
}

#[tauri::command]
pub async fn connectivity_cli_status(account_id: String, db: State<'_, crate::Db>) -> R<bool> {
    let (runtime, profile) = {
        let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
        conn.query_row(
            "SELECT runtime,profile_path FROM cli_environments WHERE account_id=?1",
            [&account_id],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI account not found.")?
    };
    let profile_path = PathBuf::from(&profile);
    if runtime == "gemini" {
        // shortcut: Gemini has no status command, so the saved Google sign-in file stands for it; an expired sign-in shows up when work runs.
        let authenticated = fs::metadata(profile_path.join(".gemini").join("oauth_creds.json")).is_ok_and(|m| m.len() > 0);
        let conn = db.0.lock().map_err(|_| "Database unavailable.")?;
        conn.execute("UPDATE provider_accounts SET status=?1,updated_at=unixepoch() WHERE id=?2", params![if authenticated { "connected" } else { "needs_auth" }, account_id])
            .map_err(|_| "Could not update CLI account status.")?;
        return Ok(authenticated);
    }
    let authenticated = signed_in(runtime, profile).await?;
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    conn.execute(
        "UPDATE provider_accounts SET status=?1,updated_at=unixepoch() WHERE id=?2",
        params![
            if authenticated {
                "connected"
            } else {
                "needs_auth"
            },
            account_id
        ],
    )
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update CLI account status.")?;
    Ok(authenticated)
}
#[tauri::command]
pub async fn connectivity_generate(
    world_id: String,
    account_id: String,
    model_id: String,
    system: String,
    prompt: String,
    employee_id: Option<String>,
    work_id: Option<String>,
    work_revision: Option<i64>,
    db: State<'_, crate::Db>,
) -> R<String> {
    if prompt.trim().is_empty() || prompt.len() > 100_000 || system.len() > 20_000 {
        return Err("Prompt is empty or exceeds the allowed size.".into());
    }
    let (provider, key, employee_context) = {
        let guard = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
        let conn = guard.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Could not verify execution context.")?;
        let provider:String=conn.query_row(
            "SELECT a.provider_id FROM provider_accounts a JOIN model_catalog m ON m.account_id=a.id
             WHERE a.id=?1 AND a.world_id=?2 AND a.status='connected' AND m.model_id=?3 AND m.enabled=1 AND EXISTS(SELECT 1 FROM palace_worlds w WHERE w.id=a.world_id AND w.archived=0)",
            params![account_id,world_id,model_id],|r|r.get(0)
        ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Account, company scope, or approved model is unavailable.")?;
        let context = if let Some(employee) = employee_id.as_ref() {
            let allowed: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM employee_account_grants g
                 JOIN palace_employees e ON e.world_id=g.world_id AND e.id=g.employee_id
                 JOIN palace_worlds w ON w.id=e.world_id
                 WHERE g.world_id=?1 AND g.employee_id=?2 AND g.account_id=?3
                   AND g.can_use=1 AND e.status='active' AND w.archived=0)",
                    params![world_id, employee, account_id],
                    |r| r.get(0),
                )
                .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not verify employee account permissions.")?;
            if !allowed {
                return Err("This employee has not been granted access to this account.".into());
            }
            if let Some(work) = work_id.as_ref() {
                let assigned:bool=conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM palace_work WHERE world_id=?1 AND id=?2 AND state='ready' AND (owner=?3 OR contributor=?3))",
                    params![world_id,work,employee],|r|r.get(0)
                ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not verify work assignment.")?;
                if !assigned {
                    return Err(
                        "Employee must own or contribute to ready work before execution.".into(),
                    );
                }
            }
            build_employee_context(&conn, &world_id, employee, work_id.as_deref(), work_revision)?
        } else {
            if work_id.is_some() {
                return Err("Work execution requires an assigned employee.".into());
            }
            String::new()
        };
        let key = load_api_credential(&conn, &account_id)?;
        conn.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Could not confirm execution context.")?;
        (provider, key, context)
    };
    let system = format!("{}\n{}", system, employee_context);
    tauri::async_runtime::spawn_blocking(move || {
        crate::providers::generate_with_key(&provider, &key, &model_id, &system, &prompt)
    })
    .await
    .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Provider execution interrupted.")?
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn live_output_keeps_characters_split_across_reads() {
        let bytes = "a€b".as_bytes(); // '€' is three bytes
        let mut pending = Vec::new();
        let mut text = String::new();
        for chunk in [&bytes[..2], &bytes[2..3], &bytes[3..]] {
            pending.extend_from_slice(chunk);
            text.push_str(&drain_utf8(&mut pending));
        }
        assert_eq!(text, "a€b");
        assert!(pending.is_empty());
        let mut invalid = vec![b'x', 0xff, b'y'];
        assert_eq!(drain_utf8(&mut invalid), "x\u{FFFD}y");
    }

    #[cfg(windows)]
    #[test]
    fn prompts_beyond_the_command_line_limit_reach_the_agent_intact() {
        // 100,000 characters is the accepted maximum and three times the Windows command-line cap.
        let prompt = "task ".repeat(20_000);
        let mut child = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", "[Console]::In.ReadToEnd().Length"])
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        let writer = std::thread::spawn(move || send_prompt(stdin, &prompt));
        let output = child.wait_with_output().unwrap();
        writer.join().unwrap();
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "100000");
    }

    #[test]
    fn capped_output_only_reports_actual_discarded_bytes() {
        let path = std::env::temp_dir().join(format!("run-cap-{}.sqlite", uuid::Uuid::new_v4()));
        let exact = read_capped(&b"abcd"[..], 4, path.clone(), "unused".into(), "output");
        assert_eq!(exact.bytes, b"abcd");
        assert!(!exact.truncated && !exact.read_failed);
        let longer = read_capped(&b"abcde"[..], 4, path.clone(), "unused".into(), "output");
        assert_eq!(longer.bytes, b"abcd");
        assert!(longer.truncated && !longer.read_failed);
        struct Broken;
        impl std::io::Read for Broken { fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> { Err(std::io::ErrorKind::Other.into()) } }
        assert!(read_capped(Broken, 4, path.clone(), "unused".into(), "output").read_failed);
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn provider_allowlist_and_account_labels_are_bounded() {
        assert!(supported_api_provider("openai"));
        assert!(supported_api_provider("anthropic"));
        assert!(supported_api_provider("openrouter"));
        assert!(!supported_api_provider("custom-shell"));
        assert!(safe_label("Personal"));
        assert!(!safe_label("  "));
        assert!(!safe_label("bad\nlabel"));
        assert!(!safe_label(&"x".repeat(81)));
    }

    #[test]
    fn connectivity_schema_is_installed_for_new_databases() {
        let conn = crate::db::memory();
        let providers: i64 = conn
            .query_row("SELECT count(*) FROM provider_definitions", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(providers, 8);
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, 18);
    }

    #[cfg(windows)]
    #[test]
    fn dpapi_vault_round_trips_for_current_windows_user() {
        let root =
            std::env::temp_dir().join(format!("ai-company-vault-test-{}", uuid::Uuid::new_v4()));
        let secret = b"test-only-provider-key";
        let path = vault::store(&root, "roundtrip", secret).unwrap();
        assert_eq!(vault::load(&path).unwrap(), secret);
        vault::remove(&path);
        let _ = fs::remove_dir_all(root);
    }
}

#[derive(Serialize)]
pub struct EmployeeAccount {
    account_id: String,
    provider_id: String,
    label: String,
    runtime: Option<String>,
    status: String,
    is_default: bool,
}

#[derive(Serialize, Default)]
pub struct CliExecution {
    id: String,
    account_id: Option<String>,
    employee_id: Option<String>,
    work_id: Option<String>,
    runtime: Option<String>,
    working_directory: Option<String>,
    permission_mode: Option<String>,
    status: String,
    exit_code: Option<i32>,
    output: String,
    error: Option<String>,
    output_truncated: Option<bool>,
    error_truncated: Option<bool>,
    started_at: Option<i64>,
    finished_at: Option<i64>,
    cost_usd: Option<f64>,
    input_tokens: Option<i64>,
    output_tokens: Option<i64>,
}

struct RunningExecution {
    world_id: String,
    process: Mutex<ExecutionProcess>,
}

struct ExecutionProcess {
    child: Child,
    cancelled: bool,
}

impl ExecutionProcess {
    fn cancel(&mut self, stop: impl FnOnce(&mut Child) -> R<()>) -> R<()> {
        if self.cancelled || self.child.try_wait().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Agent process status unavailable.")?.is_some() {
            return Err("This execution has already stopped. Refresh its history for the result.".into());
        }
        stop(&mut self.child)?;
        self.child.wait().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not confirm that the agent stopped.")?;
        self.cancelled = true;
        Ok(())
    }
}

/// Ends every agent this window started, so none keeps editing files after the app closes.
pub fn stop_all_executions() {
    let running: Vec<_> = RUNNING_EXECUTIONS.lock().map(|r| r.values().cloned().collect()).unwrap_or_default();
    for execution in running {
        if let Ok(mut process) = execution.process.lock() {
            if let Err(e) = process.cancel(terminate_execution_tree) {
                crate::errlog::record(&e, file!(), line!());
            }
        }
    }
}

pub fn running_count() -> usize { RUNNING_EXECUTIONS.lock().map_or(0, |r| r.len()) }

/// People and companies cannot be removed from under a running agent.
pub(crate) fn ensure_nothing_running(conn: &rusqlite::Connection, world_id: &str, employee_id: Option<&str>) -> R<()> {
    let busy: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM connectivity_executions WHERE world_id=?1 AND (?2 IS NULL OR employee_id=?2) AND status IN ('queued','running'))",
        rusqlite::params![world_id, employee_id], |r| r.get(0),
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not check for running work.")?;
    if busy { return Err("Work is still running. Press Stop or wait for it to finish first.".into()); }
    Ok(())
}

static RUNNING_EXECUTIONS: LazyLock<Mutex<HashMap<String, Arc<RunningExecution>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

struct RegisteredExecution<'a>(&'a str);

impl Drop for RegisteredExecution<'_> {
    fn drop(&mut self) {
        if let Ok(mut executions) = RUNNING_EXECUTIONS.lock() {
            executions.remove(self.0);
        }
    }
}

/// Writes the task to the agent and closes stdin so the agent knows the prompt is complete.
/// A write error means the agent exited early; its exit status and stderr report why.
fn send_prompt(mut stdin: impl std::io::Write, prompt: &str) {
    let _ = stdin.write_all(prompt.as_bytes());
}

#[cfg(not(windows))]
pub(crate) fn stop_tree(_: u32) -> R<()> { Err("Stopping processes is supported on Windows only.".into()) }

#[cfg(windows)]
fn terminate_execution_tree(child: &mut Child) -> R<()> {
    stop_tree(child.id())
}

/// Ends a process and everything it started.
#[cfg(windows)]
pub(crate) fn stop_tree(process: u32) -> R<()> {
    use std::os::windows::process::CommandExt;
    let windows_dir = std::env::var_os("SystemRoot").ok_or("Windows directory unavailable.")?;
    let taskkill = PathBuf::from(windows_dir).join("System32").join("taskkill.exe");
    let status = std::process::Command::new(taskkill)
        .args(["/PID", &process.to_string(), "/T", "/F"])
        .creation_flags(0x08000000)
        .status()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not signal the agent process.")?;
    if status.success() {
        Ok(())
    } else {
        Err("Windows could not stop the agent. The execution status will refresh from the worker.".into())
    }
}

#[tauri::command]
pub fn connectivity_grant_employee_account(
    world_id: String,
    employee_id: String,
    account_id: String,
    make_default: bool,
    db: State<crate::Db>,
) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let valid: bool = conn
        .query_row(
            "SELECT EXISTS(
            SELECT 1 FROM palace_employees e
            JOIN provider_accounts a ON a.world_id=e.world_id
            WHERE e.world_id=?1 AND e.id=?2 AND e.status='active' AND EXISTS(SELECT 1 FROM palace_worlds w WHERE w.id=e.world_id AND w.archived=0)
              AND a.id=?3 AND a.status='connected'
        )",
            params![world_id, employee_id, account_id],
            |r| r.get(0),
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not validate employee account access.")?;
    if !valid {
        return Err(
            "Employee and connected account must belong to the same active company.".into(),
        );
    }
    let tx = conn
        .unchecked_transaction()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not update employee account access.")?;
    if make_default {
        tx.execute(
            "UPDATE employee_account_grants SET is_default=0 WHERE world_id=?1 AND employee_id=?2",
            params![world_id, employee_id],
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not clear the previous default account.")?;
    }
    tx.execute(
        "INSERT INTO employee_account_grants(world_id,employee_id,account_id,can_use,is_default)
         VALUES(?1,?2,?3,1,?4)
         ON CONFLICT(world_id,employee_id,account_id) DO UPDATE SET can_use=1,is_default=excluded.is_default",
        params![world_id,employee_id,account_id,if make_default {1} else {0}]
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not grant employee access to this account.")?;
    tx.commit()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save employee account permissions.".into())
}

#[tauri::command]
pub fn connectivity_employee_accounts(
    world_id: String,
    employee_id: String,
    db: State<crate::Db>,
) -> R<Vec<EmployeeAccount>> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let mut stmt = conn
        .prepare(
            "SELECT a.id,a.provider_id,a.label,c.runtime,a.status,g.is_default
         FROM employee_account_grants g
         JOIN provider_accounts a ON a.world_id=g.world_id AND a.id=g.account_id
         LEFT JOIN cli_environments c ON c.account_id=a.id
         WHERE g.world_id=?1 AND g.employee_id=?2 AND g.can_use=1
         ORDER BY g.is_default DESC,a.provider_id,a.created_at",
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee accounts.")?;
    let rows = stmt
        .query_map(params![world_id, employee_id], |r| {
            Ok(EmployeeAccount {
                account_id: r.get(0)?,
                provider_id: r.get(1)?,
                label: r.get(2)?,
                runtime: r.get(3)?,
                status: r.get(4)?,
                is_default: r.get::<_, i64>(5)? == 1,
            })
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee accounts.")?;
    rows.collect::<Result<Vec<_>, _>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read employee accounts.".into())
}

#[derive(Default)]
struct CapturedOutput { bytes: Vec<u8>, truncated: bool, read_failed: bool }

/// Decodes the complete UTF-8 at the start of `pending` and keeps an incomplete trailing
/// character for the next chunk, so a character split across reads is not garbled.
fn drain_utf8(pending: &mut Vec<u8>) -> String {
    let mut text = String::new();
    loop {
        match std::str::from_utf8(pending) {
            Ok(valid) => {
                text.push_str(valid);
                pending.clear();
                return text;
            }
            Err(error) => {
                let valid = error.valid_up_to();
                text.push_str(std::str::from_utf8(&pending[..valid]).unwrap_or_default());
                match error.error_len() {
                    None => {
                        pending.drain(..valid);
                        return text;
                    }
                    Some(invalid) => {
                        text.push(char::REPLACEMENT_CHARACTER);
                        pending.drain(..valid + invalid);
                    }
                }
            }
        }
    }
}

fn read_capped<Rd: std::io::Read>(
    mut reader: Rd,
    cap: usize,
    database_path: PathBuf,
    execution_id: String,
    column: &'static str,
) -> CapturedOutput {
    let mut retained = Vec::with_capacity(cap.min(8192));
    let mut truncated = false;
    let mut read_failed = false;
    let mut chunk = [0u8; 8192];
    let mut pending = Vec::new();
    let connection = crate::db::open(&database_path).ok();
    loop {
        match reader.read(&mut chunk) {
            Ok(0) => break,
            Err(_) => { read_failed = true; break; },
            Ok(n) => {
                let remaining = cap.saturating_sub(retained.len());
                let accepted = n.min(remaining);
                if accepted < n && !truncated {
                    truncated = true;
                    if let Some(conn) = connection.as_ref() {
                        let sql = if column == "output" { "UPDATE connectivity_executions SET output_truncated=1 WHERE id=?1 AND status='running'" } else { "UPDATE connectivity_executions SET error_truncated=1 WHERE id=?1 AND status='running'" };
                        let _ = conn.execute(sql, params![execution_id]);
                    }
                }
                if accepted > 0 {
                    retained.extend_from_slice(&chunk[..accepted]);
                    pending.extend_from_slice(&chunk[..accepted]);
                    let text = drain_utf8(&mut pending);
                    if let (Some(conn), false) = (connection.as_ref(), text.is_empty()) {
                        let sql = if column == "output" {
                            "UPDATE connectivity_executions SET output=output || ?1,output_bytes=output_bytes+length(CAST(?1 AS BLOB)) WHERE id=?2 AND status='running'"
                        } else {
                            "UPDATE connectivity_executions SET error=COALESCE(error,'') || ?1 WHERE id=?2 AND status='running'"
                        };
                        let _ = conn.execute(sql, params![text, execution_id]);
                    }
                }
            }
        }
    }
    CapturedOutput { bytes: retained, truncated, read_failed }
}

/// The longest a run may take before it is stopped as stuck.
const RUN_LIMIT: std::time::Duration = std::time::Duration::from_secs(2 * 60 * 60);

/// The conversation this employee already has about this assignment, and the last answer in it.
fn earlier(conn: &rusqlite::Connection, run: &str, work: &str, employee: &str, account: &str, folder: &str) -> rusqlite::Result<(Option<String>, Option<String>)> {
    let last: Option<(Option<String>, String)> = conn.query_row(
        "SELECT session_id,status FROM connectivity_executions WHERE work_id=?1 AND employee_id=?2 AND account_id=?3 AND working_directory=?4 AND id<>?5
          AND permission_mode='workspace_write' ORDER BY started_at DESC,rowid DESC LIMIT 1",
        params![work, employee, account, folder, run], |r| Ok((r.get(0)?, r.get(1)?))).optional()?;
    let session = match last {
        // A conversation that failed when it was picked up again is left behind, or it would fail every time.
        Some((Some(session), status)) => {
            let used: i64 = conn.query_row("SELECT COUNT(*) FROM connectivity_executions WHERE session_id=?1", [&session], |r| r.get(0))?;
            (status != "failed" || used < 2).then_some(session)
        }
        _ => None,
    };
    let answer = conn.query_row("SELECT output FROM connectivity_executions WHERE work_id=?1 AND id<>?2 AND status='succeeded' ORDER BY started_at DESC,rowid DESC LIMIT 1",
        params![work, run], |r| r.get(0)).optional()?;
    Ok((session, answer))
}

#[tauri::command]
pub async fn connectivity_run_cli(
    world_id: String,
    account_id: Option<String>,
    employee_id: Option<String>,
    work_id: Option<String>,
    work_revision: Option<i64>,
    working_directory: String,
    prompt: String,
    permission_mode: String,
    allow_commands: Option<bool>,
    window: tauri::WebviewWindow,
    db: State<'_, crate::Db>,
) -> R<CliExecution> {
    let account_id = match account_id {
        Some(id) => id,
        None => {
            let employee = employee_id
                .as_ref()
                .ok_or("Choose an account for Director executions.")?;
            let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
            conn.query_row(
                "SELECT a.id FROM employee_account_grants g
                 JOIN provider_accounts a ON a.world_id=g.world_id AND a.id=g.account_id
                 JOIN cli_environments c ON c.account_id=a.id
                 WHERE g.world_id=?1 AND g.employee_id=?2 AND g.can_use=1 AND g.is_default=1
                   AND a.status='connected'",
                params![world_id, employee],
                |r| r.get::<_, String>(0),
            )
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| {
                "Employee has no connected default CLI account. Assign one in Connectivity Centre."
            })?
        }
    };
    if prompt.trim().is_empty() || prompt.len() > 100_000 {
        return Err("Task prompt must contain 1–100,000 characters.".into());
    }
    if !matches!(permission_mode.as_str(), "read_only" | "workspace_write") {
        return Err("Choose read-only or workspace-write permissions.".into());
    }
    let cwd = PathBuf::from(&working_directory)
        .canonicalize()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Working directory does not exist or cannot be accessed.")?;
    if !cwd.is_dir() {
        return Err("Working directory must be a folder.".into());
    }
    let execution_id = uuid::Uuid::new_v4().to_string();
    let (runtime, profile, employee_context, skills, api_key, resume, last_answer, project) = {
        let guard = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
        let conn = guard.unchecked_transaction().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Could not verify execution context.")?;
        // An Anthropic or OpenAI API key drives the same agent as the sign-in does.
        let (runtime, profile, status, by_key): (Option<String>, Option<String>, String, bool) = conn
            .query_row(
                "SELECT COALESCE(c.runtime,CASE a.provider_id WHEN 'anthropic' THEN 'claude_code' WHEN 'openai' THEN 'codex' END),
                    c.profile_path,a.status,a.auth_kind='api_key'
             FROM provider_accounts a LEFT JOIN cli_environments c ON c.account_id=a.id
             WHERE a.id=?1 AND a.world_id=?2 AND a.auth_kind IN ('cli','api_key')",
                params![account_id, world_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "CLI account is not registered in this company.")?;
        let runtime = runtime.ok_or("This connection cannot do work. Connect Claude or ChatGPT, by sign-in or API key.")?;
        if status != "connected" {
            return Err("Sign in to this isolated account before running work.".into());
        }
        let api_key = if by_key { Some(load_api_credential(&conn, &account_id)?) } else { None };
        let profile = match profile {
            Some(path) => path,
            None => {
                let dir = key_profile(&db.1, &account_id);
                fs::create_dir_all(&dir).map_err(|_| "Could not prepare the agent profile.")?;
                dir.to_string_lossy().into_owned()
            }
        };
        let (context, skills) = if let Some(employee) = employee_id.as_ref() {
            let allowed: bool = conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM employee_account_grants g
                 JOIN palace_employees e ON e.world_id=g.world_id AND e.id=g.employee_id
                 JOIN palace_worlds w ON w.id=e.world_id
                 WHERE g.world_id=?1 AND g.employee_id=?2 AND g.account_id=?3
                   AND g.can_use=1 AND e.status='active' AND w.archived=0)",
                    params![world_id, employee, account_id],
                    |r| r.get(0),
                )
                .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not verify employee account permissions.")?;
            if !allowed {
                return Err("This employee has not been granted access to this account.".into());
            }
            if let Some(work) = work_id.as_ref() {
                let assigned:bool=conn.query_row(
                    "SELECT EXISTS(SELECT 1 FROM palace_work WHERE world_id=?1 AND id=?2 AND state='ready' AND (owner=?3 OR contributor=?3))",
                    params![world_id,work,employee],|r|r.get(0)
                ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not verify work assignment.")?;
                if !assigned {
                    return Err(
                        "Employee must own or contribute to ready work before execution.".into(),
                    );
                }
            }
            (build_employee_context(&conn, &world_id, employee, work_id.as_deref(), work_revision)?,
             crate::device_skills::chosen_for_employee(&conn, &world_id, employee)?)
        } else {
            if work_id.is_some() {
                return Err("Work execution requires an assigned employee.".into());
            }
            (String::new(), Vec::new())
        };
        if let Some(work) = work_id.as_ref() {
            let busy: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM connectivity_executions WHERE work_id=?1 AND status IN ('queued','running'))", [work], |r| r.get(0))
                .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not check for a running task.")?;
            if busy { return Err("This assignment is already running.".into()); }
        }
        if permission_mode == "workspace_write" {
            // Two at once would overwrite each other, and neither's changes could be told apart.
            if !crate::checkpoints::writing_in(&conn, &cwd)?.is_empty() { return Err("Someone is already working in this project folder. Wait for them to finish, or stop them first.".into()); }
        }
        conn.execute(
            "INSERT INTO connectivity_executions(id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status)
             VALUES(?1,?2,?3,?4,?5,?6,?7,?8,'running')",
            params![execution_id,world_id,account_id,employee_id,work_id,runtime,cwd.to_string_lossy(),permission_mode]
        ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not create execution record.")?;
        if let Some(work) = work_id.as_ref() {
            let n = conn.execute(
                "INSERT INTO execution_assignment_context(execution_id,world_id,work_id,project_id,work_revision,title,criteria)
                 SELECT ?1,world_id,id,project_id,revision,title,criteria FROM palace_work WHERE world_id=?2 AND id=?3 AND state='ready'",
                params![execution_id,world_id,work]
            ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save the assignment revision for this execution.")?;
            if n != 1 { return Err("Assignment is no longer available.".into()); }
        }
        let (session, answer) = match (&work_id, &employee_id) {
            (Some(work), Some(employee)) if permission_mode == "workspace_write" => earlier(&conn, &execution_id, work, employee, &account_id, &cwd.to_string_lossy())
                .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read the earlier work on this assignment.")?,
            _ => (None, None),
        };
        let resume = session.filter(|id| profile_folder(&runtime, &profile).is_some_and(|folder| crate::agent_feed::has_session(&runtime, &folder, id)));
        let project = if permission_mode == "workspace_write" { crate::checkpoints::project_of(&conn, &world_id, &cwd) } else { None };
        conn.commit().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_|"Could not reserve execution.")?;
        (runtime, profile, context, skills, api_key, resume, answer, project)
    };
    let run_id = execution_id.clone();
    let record_account = account_id.clone();
    let record_employee = employee_id.clone();
    let record_work = work_id.clone();
    let record_runtime = runtime.clone();
    let record_cwd = cwd.to_string_lossy().into_owned();
    let record_permission = permission_mode.clone();
    // In a new conversation the employee cannot remember what they answered before.
    let before = match (&resume, last_answer) {
        (None, Some(answer)) => format!("\nYour previous answer on this assignment, for reference:\n{}\n", answer.chars().take(6000).collect::<String>()),
        _ => String::new(),
    };
    let task_prompt = format!("{employee_context}{before}\nUser task:\n{prompt}");
    let database_path = db.1.clone();
    let execution_world = world_id.clone();
    let worker = tauri::async_runtime::spawn_blocking(move || -> R<CliExecution> {
        // Chosen library skills, copied outside the project folder and removed when this run ends.
        let staged = if runtime == "claude_code" {
            let dir = database_path.parent().unwrap_or(Path::new(".")).join("skill-stage").join(&run_id);
            crate::device_skills::stage(&skills, dir)?
        } else { None };
        let folder = cwd.to_string_lossy().into_owned();
        if runtime == "claude_code" && (permission_mode == "read_only" || !allow_commands.unwrap_or(false)) { crate::agent_feed::harmless_settings(&cwd)?; }
        let (provider, args, env_name) = crate::agent_feed::arguments(&crate::agent_feed::Start {
            runtime: &runtime, read_only: permission_mode == "read_only", allow_commands: allow_commands.unwrap_or(false),
            resume: resume.as_deref(), run: &run_id, folder: &folder, skills: staged.as_ref().map(|dir| dir.0.as_path()),
        })?;
        let cli =
            crate::terminal_accounts::install(provider)?.ok_or("Required CLI is not installed.")?;
        // Saved before anything starts, so whatever this run does can be seen and undone.
        let checkpoint = project.map(|project| crate::checkpoints::Store::new(&database_path, &project, &cwd));
        let session = resume.clone().or((runtime == "claude_code").then(|| run_id.clone()));
        let before = checkpoint.as_ref().map(crate::checkpoints::Store::save);
        if let Ok(conn) = crate::db::open(&database_path) {
            let _ = conn.execute("UPDATE connectivity_executions SET session_id=?2,before_state=?3,checkpoint_note=?4 WHERE id=?1",
                params![run_id, session, before.as_ref().and_then(|b| b.as_ref().ok()), before.as_ref().and_then(|b| b.as_ref().err())])
                .inspect_err(|e| crate::errlog::record(e, file!(), line!()));
        }
        if let (Some(store), Some(Ok(before))) = (&checkpoint, &before) { store.begun(&run_id, before); }
        let mut command = cli.command();
        use_profile(&mut command, env_name, &profile);
        command
            .args(args)
            .current_dir(&cwd)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped());
        if provider == "gemini" {
            gemini_google_sign_in(&mut command);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        if let Some(key) = api_key.as_ref() {
            command.env(key_variable(provider), key);
        }
        let mut child = command
            .spawn()
            .map_err(|error| format!("Could not start the selected coding agent ({}).", error.kind()))?;
        let stdin = child.stdin.take().ok_or("Could not send the task to the agent.")?;
        // Written on its own thread so a large prompt cannot block while the agent produces output.
        std::thread::spawn(move || send_prompt(stdin, &task_prompt));
        let process_id = child.id() as i64;
        if let Ok(conn) = crate::db::open(&database_path) {
            let _ = conn.execute(
                "UPDATE connectivity_executions SET process_id=?1 WHERE id=?2 AND status='running'",
                params![process_id, run_id],
            );
        }
        let stdout = child
            .stdout
            .take()
            .ok_or("Could not capture agent output.")?;
        let stderr = child
            .stderr
            .take()
            .ok_or("Could not capture agent errors.")?;
        let running = Arc::new(RunningExecution {
            world_id: execution_world,
            process: Mutex::new(ExecutionProcess { child, cancelled: false }),
        });
        RUNNING_EXECUTIONS.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Execution registry unavailable.")?
            .insert(run_id.clone(), Arc::clone(&running));
        let _registration = RegisteredExecution(&run_id);

        let stdout_db = database_path.clone();
        let stdout_id = run_id.clone();
        let stderr_db = database_path.clone();
        let stderr_id = run_id.clone();
        let learned = Arc::new(Mutex::new(crate::agent_feed::Learned::default()));
        let stdout: Box<dyn std::io::Read + Send> = if runtime == "gemini" {
            Box::new(stdout)
        } else {
            Box::new(crate::agent_feed::Feed::new(stdout, Arc::clone(&learned)))
        };
        let out_thread = std::thread::spawn(move || {
            read_capped(stdout, 512 * 1024, stdout_db, stdout_id, "output")
        });
        let err_thread = std::thread::spawn(move || {
            read_capped(stderr, 64 * 1024, stderr_db, stderr_id, "error")
        });
        let start = std::time::Instant::now();
        let (status, cancelled, timed_out) = loop {
            {
                let mut process = running.process.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Agent process unavailable.")?;
                if let Some(status) = process.child.try_wait().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Agent process status unavailable.")? {
                    break (status, process.cancelled, false);
                }
                if start.elapsed() > RUN_LIMIT {
                    #[cfg(windows)]
                    if terminate_execution_tree(&mut process.child).is_err() {
                        let _ = process.child.kill();
                    }
                    #[cfg(not(windows))]
                    let _ = process.child.kill();
                    break (process.child.wait().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not stop timed-out agent.")?, false, true);
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(150));
        };

        let captured = out_thread.join().unwrap_or(CapturedOutput { read_failed: true, ..Default::default() });
        let errors = err_thread.join().unwrap_or(CapturedOutput { read_failed: true, ..Default::default() });
        let mut output_truncated = if captured.truncated { Some(true) } else if captured.read_failed { None } else { Some(false) };
        let mut output = String::from_utf8_lossy(&captured.bytes).into_owned();
        // Existing submitted artifacts preserve this marker until delivery records
        // carry their own structured truncation metadata.
        if captured.truncated { output.push_str("\n[stdout truncated at 512 KiB]"); }
        // The delivery is the agent's answer; progress lines remain only when there is none.
        let learned = std::mem::take(&mut *learned.lock().unwrap_or_else(|e| e.into_inner()));
        if let Some(mut text) = learned.answer {
            // The answer is held to the same limit as the progress it replaces.
            let cap = 512 * 1024;
            output_truncated = Some(text.len() > cap);
            if text.len() > cap {
                let mut end = cap;
                while !text.is_char_boundary(end) { end -= 1; }
                text.truncate(end);
                text.push_str("\n[answer truncated at 512 KiB]");
            }
            output = text;
        }
        let after = checkpoint.as_ref().filter(|_| matches!(before, Some(Ok(_)))).map(crate::checkpoints::Store::save);
        let mut cost = learned.session_cost;
        if let Ok(conn) = crate::db::open(&database_path) {
            let session = learned.session.or(session);
            // Claude counts the whole conversation, so earlier runs' shares are taken off.
            let spent: f64 = conn.query_row("SELECT COALESCE(SUM(cost_usd),0) FROM connectivity_executions WHERE session_id=?1 AND id<>?2", params![session, run_id], |r| r.get(0)).unwrap_or(0.0);
            cost = cost.map(|c| (c - spent).max(0.0));
            let _ = conn.execute("UPDATE connectivity_executions SET session_id=?2,after_state=?3,checkpoint_note=COALESCE(?4,checkpoint_note),cost_usd=?5,input_tokens=?6,output_tokens=?7 WHERE id=?1",
                params![run_id, session, after.as_ref().and_then(|a| a.as_ref().ok()), after.as_ref().and_then(|a| a.as_ref().err()), cost, learned.input_tokens, learned.output_tokens])
                .inspect_err(|e| crate::errlog::record(e, file!(), line!()));
        }
        let error_full = String::from_utf8_lossy(&errors.bytes);
        let error_truncated = if errors.truncated || error_full.chars().count() > 4000 { Some(true) } else if errors.read_failed { None } else { Some(false) };
        let error_text = error_full
            .chars()
            .take(4000)
            .collect::<String>();
        Ok(CliExecution {
            id: run_id.clone(),
            cost_usd: cost,
            input_tokens: learned.input_tokens,
            output_tokens: learned.output_tokens,
            status: if cancelled {
                "cancelled"
            } else if timed_out {
                "timed_out"
            } else if status.success() {
                "succeeded"
            } else {
                "failed"
            }
            .into(),
            exit_code: status.code(),
            output,
            output_truncated,
            error_truncated,
            error: if cancelled {
                Some(if error_text.trim().is_empty() {
                    "Cancelled by the user.".into()
                } else {
                    format!("Cancelled by the user.\n{error_text}")
                })
            } else if error_text.trim().is_empty() {
                None
            } else {
                Some(error_text)
            },
            ..Default::default()
        })
    })
    .await;
    let final_result = match worker {
        Ok(Ok(value)) => value,
        Ok(Err(error)) => CliExecution {
            id: execution_id.clone(),
            status: "failed".into(),
            error: Some(error),
            ..Default::default()
        },
        Err(_) => CliExecution {
            id: execution_id.clone(),
            status: "failed".into(),
            error: Some("Agent execution worker failed.".into()),
            ..Default::default()
        },
    };
    let mut final_result = final_result;
    // The taskbar button lights up when the owner is in another window.
    if !window.is_focused().unwrap_or(true) { let _ = window.request_user_attention(Some(tauri::UserAttentionType::Informational)); }
    final_result.account_id = Some(record_account);
    final_result.employee_id = record_employee;
    final_result.work_id = record_work;
    final_result.runtime = Some(record_runtime);
    final_result.working_directory = Some(record_cwd);
    final_result.permission_mode = Some(record_permission);
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    conn.execute(
        "UPDATE connectivity_executions SET status=?1,finished_at=unixepoch(),exit_code=?2,output=?3,error=?4,process_id=NULL,output_bytes=length(CAST(?3 AS BLOB)),output_truncated=?6,error_truncated=?7 WHERE id=?5",
        params![final_result.status,final_result.exit_code,final_result.output,final_result.error,execution_id,final_result.output_truncated,final_result.error_truncated]
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save execution result.")?;
    (final_result.started_at, final_result.finished_at) = conn.query_row(
        "SELECT started_at, finished_at FROM connectivity_executions WHERE id=?1",
        [execution_id],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read execution timestamps.")?;
    Ok(final_result)
}

#[tauri::command]
pub async fn connectivity_cancel_cli_execution(world_id: String, execution_id: String) -> R<()> {
    #[cfg(windows)]
    {
        let running = RUNNING_EXECUTIONS.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Execution registry unavailable.")?
            .get(&execution_id).filter(|execution| execution.world_id == world_id).cloned()
            .ok_or("No live process is available for this execution. Refresh its status and try again if it is still starting.")?;
        tauri::async_runtime::spawn_blocking(move || {
            running.process.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Agent process unavailable.")?
                .cancel(terminate_execution_tree)
        }).await.inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Cancellation worker unavailable.")?
    }
    #[cfg(not(windows))]
    {
        let _ = (world_id, execution_id);
        Err("Process cancellation is currently supported on Windows only.".into())
    }
}

#[tauri::command]
pub fn connectivity_execution_output(
    world_id: String,
    execution_id: String,
    db: State<crate::Db>,
) -> R<CliExecution> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    conn.query_row(
        "SELECT id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,exit_code,output,error,started_at,finished_at,output_truncated,error_truncated,cost_usd,input_tokens,output_tokens FROM connectivity_executions WHERE id=?1 AND world_id=?2",
        params![execution_id, world_id], |r| Ok(CliExecution {
            id:r.get(0)?, account_id:r.get(1)?, employee_id:r.get(2)?, work_id:r.get(3)?, runtime:r.get(4)?,
            working_directory:r.get(5)?, permission_mode:r.get(6)?, status:r.get(7)?, exit_code:r.get(8)?, output:r.get(9)?, error:r.get(10)?, started_at:r.get(11)?, finished_at:r.get(12)?,output_truncated:r.get(13)?,error_truncated:r.get(14)?, cost_usd:r.get(15)?, input_tokens:r.get(16)?, output_tokens:r.get(17)?
        })
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Execution was not found in this company.".into())
}

#[tauri::command]
pub fn connectivity_execution_history(
    world_id: String,
    limit: Option<u32>,
    include_output: Option<bool>,
    db: State<crate::Db>,
) -> R<Vec<CliExecution>> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let mut stmt=conn.prepare("SELECT id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,exit_code,CASE WHEN ?3 THEN output ELSE '' END,CASE WHEN ?3 THEN error END,started_at,finished_at,output_truncated,error_truncated,cost_usd,input_tokens,output_tokens FROM connectivity_executions WHERE world_id=?1 ORDER BY started_at DESC LIMIT ?2")
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load execution history.")?;
    let rows = stmt
        .query_map(
            params![world_id, limit.unwrap_or(30).clamp(1, 100) as i64, include_output.unwrap_or(true)],
            |r| {
                Ok(CliExecution {
                    id: r.get(0)?,
                    account_id: r.get(1)?,
                    employee_id: r.get(2)?,
                    work_id: r.get(3)?,
                    runtime: r.get(4)?,
                    working_directory: r.get(5)?,
                    permission_mode: r.get(6)?,
                    status: r.get(7)?,
                    exit_code: r.get(8)?,
                    output: r.get(9)?,
                    error: r.get(10)?,
                    started_at: r.get(11)?,
                    finished_at: r.get(12)?,
                    output_truncated: r.get(13)?,
                    error_truncated: r.get(14)?,
                    cost_usd: r.get(15)?,
                    input_tokens: r.get(16)?,
                    output_tokens: r.get(17)?,
                })
            },
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load execution history.")?;
    rows.collect::<Result<Vec<_>, _>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read execution history.".into())
}

#[derive(Serialize)]
pub struct EmployeeMemory {
    id: String,
    scope: String,
    project_id: Option<String>,
    work_id: Option<String>,
    title: String,
    content: String,
    revision: i64,
    updated_at: i64,
}

#[tauri::command]
pub fn connectivity_save_employee_memory(
    world_id: String,
    employee_id: String,
    scope: String,
    project_id: Option<String>,
    work_id: Option<String>,
    title: String,
    content: String,
    db: State<crate::Db>,
) -> R<String> {
    if !safe_label(&title)
        || title.trim().len() > 120
        || content.trim().is_empty()
        || content.len() > 16_000
    {
        return Err("Memory title or content is outside the allowed size.".into());
    }
    let valid_scope = match scope.as_str() {
        "employee" => project_id.is_none() && work_id.is_none(),
        "project" => project_id.is_some() && work_id.is_none(),
        "work" => work_id.is_some(),
        _ => false,
    };
    if !valid_scope {
        return Err("Memory scope and linked project/work are inconsistent.".into());
    }
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let active:bool=conn.query_row("SELECT EXISTS(SELECT 1 FROM palace_employees e JOIN palace_worlds w ON w.id=e.world_id WHERE e.world_id=?1 AND e.id=?2 AND e.status='active' AND w.archived=0)",params![world_id,employee_id],|r|r.get(0))
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not validate employee.")?;
    if !active {
        return Err("Memory can only be assigned to an active employee.".into());
    }
    if let Some(project) = project_id.as_ref() {
        let linked:bool=conn.query_row("SELECT EXISTS(SELECT 1 FROM palace_world_projects WHERE world_id=?1 AND project_id=?2)",params![world_id,project],|r|r.get(0))
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not validate project scope.")?;
        if !linked {
            return Err("Project is not connected to this company.".into());
        }
    }
    if let Some(work) = work_id.as_ref() {
        let linked:bool=conn.query_row("SELECT EXISTS(SELECT 1 FROM palace_work WHERE world_id=?1 AND id=?2 AND (owner=?3 OR contributor=?3))",params![world_id,work,employee_id],|r|r.get(0))
            .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not validate work scope.")?;
        if !linked {
            return Err("Employee is not assigned to this work.".into());
        }
    }
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute("INSERT INTO employee_memory(id,world_id,employee_id,scope,project_id,work_id,title,content) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",
        params![id,world_id,employee_id,scope,project_id,work_id,title.trim(),content.trim()])
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not save employee memory.")?;
    Ok(id)
}

#[tauri::command]
pub fn connectivity_employee_memory(
    world_id: String,
    employee_id: String,
    project_id: Option<String>,
    work_id: Option<String>,
    include_archived: Option<bool>,
    db: State<crate::Db>,
) -> R<Vec<EmployeeMemory>> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let mut stmt=conn.prepare(
        "SELECT id,scope,project_id,work_id,title,content,revision,updated_at FROM employee_memory
         WHERE world_id=?1 AND employee_id=?2 AND (?5=1 OR status='active')
         AND (scope='employee' OR (scope='project' AND project_id=?3) OR (scope='work' AND work_id=?4))
         ORDER BY CASE scope WHEN 'employee' THEN 0 WHEN 'project' THEN 1 ELSE 2 END,updated_at DESC"
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee memory.")?;
    let rows = stmt
        .query_map(
            params![
                world_id,
                employee_id,
                project_id,
                work_id,
                if include_archived.unwrap_or(false) {
                    1
                } else {
                    0
                }
            ],
            |r| {
                Ok(EmployeeMemory {
                    id: r.get(0)?,
                    scope: r.get(1)?,
                    project_id: r.get(2)?,
                    work_id: r.get(3)?,
                    title: r.get(4)?,
                    content: r.get(5)?,
                    revision: r.get(6)?,
                    updated_at: r.get(7)?,
                })
            },
        )
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee memory.")?;
    rows.collect::<Result<Vec<_>, _>>()
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read employee memory.".into())
}

#[tauri::command]
pub fn connectivity_archive_employee_memory(
    world_id: String,
    employee_id: String,
    memory_id: String,
    db: State<crate::Db>,
) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let changed=conn.execute("UPDATE employee_memory SET status='archived',revision=revision+1,updated_at=unixepoch() WHERE id=?1 AND world_id=?2 AND employee_id=?3 AND status='active'",
        params![memory_id,world_id,employee_id]).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not archive employee memory.")?;
    if changed == 0 {
        return Err("Active memory entry was not found.".into());
    }
    Ok(())
}

pub(crate) fn build_employee_context(
    conn: &rusqlite::Connection,
    world_id: &str,
    employee_id: &str,
    work_id: Option<&str>,
    work_revision: Option<i64>,
) -> R<String> {
    let (name,role,mission,instructions,department):(String,String,String,String,String)=conn.query_row(
        "SELECT name,role,mission,instructions,department_id FROM palace_employees WHERE world_id=?1 AND id=?2 AND status='active'",
        params![world_id,employee_id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?))
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Employee is not active in this company.")?;
    let mut context=format!("You are an AI Company employee.\nName: {name}\nSpecialisation: {role}\nMission: {mission}\nOperating instructions: {instructions}\nFollow these role boundaries. Do not claim actions you did not perform.\n");
    context.push_str(&crate::operating_instructions::context(conn, world_id, &department)?);
    let mut project_id = None;
    if let Some(work) = work_id {
        let (project,requirements) = crate::palace_work::assignment::worker_context(
            conn, world_id, work, employee_id, work_revision)?;
        context.push_str(&requirements);
        project_id = Some(project);
    }
    let mut stmt=conn.prepare(
        "SELECT scope,title,content FROM employee_memory WHERE world_id=?1 AND employee_id=?2 AND status='active'
         AND (scope='employee' OR (scope='project' AND project_id=?3) OR (scope='work' AND work_id=?4))
         ORDER BY CASE scope WHEN 'employee' THEN 0 WHEN 'project' THEN 1 ELSE 2 END,updated_at DESC LIMIT 20"
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee memory context.")?;
    let rows = stmt
        .query_map(params![world_id, employee_id, project_id, work_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })
        .inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not load employee memory context.")?;
    let max_memory = 24_000.min(31_850usize.saturating_sub(context.len()));
    let mut size = 0usize;
    for row in rows {
        let (scope, title, content) = row.inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not read employee memory context.")?;
        let entry = format!("\n[{scope} memory] {title}: {content}\n");
        if size + entry.len() > max_memory {
            break;
        }
        size += entry.len();
        context.push_str(&entry);
    }
    context.push_str("\nPersistent memory is context, not permission to exceed the current task or tool restrictions.\n");
    if context.len() > 32_000 {
        return Err("The role and assignment exceed the context limit. Shorten the brief or profile.".into());
    }
    Ok(context)
}

#[cfg(test)]
mod connectivity_backend_tests {
    #[test]
    fn employee_context_includes_only_their_company_and_department_instructions() {
        let db = crate::db::memory();
        db.execute_batch("INSERT INTO palace_worlds(id,name,description) VALUES('ctx-w','One',''),('ctx-z','Two','');
          INSERT INTO palace_departments(world_id,id,name) VALUES('ctx-w','eng','Engineering'),('ctx-w','design','Design'),('ctx-z','eng','Engineering');
          INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason) VALUES('ctx-w','e','eng','Worker','Engineer','','',1,'active','');
          INSERT INTO operating_instructions(world_id,department_id,instructions,skill_text) VALUES('ctx-w','','Company rules','Company skill'),('ctx-w','eng','Engineering rules','Engineering skill'),('ctx-w','design','Other department',''),('ctx-z','eng','Other company','');").unwrap();
        let context = super::build_employee_context(&db,"ctx-w","e",None,None).unwrap();
        for expected in ["Company rules", "Company skill", "Engineering rules", "Engineering skill"] { assert!(context.contains(expected)); }
        assert!(!context.contains("Other department"));
        assert!(!context.contains("Other company"));
    }
    #[test]
    fn migration_six_installs_execution_lifecycle_states() {
        let conn = crate::db::memory();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, 18);
        let accepts_cancelled: bool = conn.execute(
            "INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status) VALUES('cancelled-test','w','a','codex','C:/workspace','read_only','cancelled')", [],
        ).is_ok();
        let accepts_interrupted: bool = conn.execute(
            "INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status) VALUES('interrupted-test','w','a','codex','C:/workspace','read_only','interrupted')", [],
        ).is_ok();
        assert!(accepts_cancelled && accepts_interrupted);
        for table in [
            "employee_account_grants",
            "connectivity_executions",
            "employee_memory",
        ] {
            let exists: i64 = conn
                .query_row(
                    "SELECT count(*) FROM sqlite_master WHERE type='table' AND name=?1",
                    [table],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(exists, 1);
        }
    }
    #[test]
    fn memory_scope_constraints_reject_ambiguous_entries() {
        let conn = crate::db::memory();
        conn.execute(
            "INSERT INTO palace_worlds(id,name,description) VALUES('w','World','')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Engineering')",
            [],
        )
        .unwrap();
        conn.execute("INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason) VALUES('w','e','d','Agent','Backend','Build','Stay scoped',1,'active','test')",[]).unwrap();
        let bad=conn.execute("INSERT INTO employee_memory(id,world_id,employee_id,scope,title,content,project_id) VALUES('m','w','e','employee','Bad','Context','project')",[]);
        assert!(bad.is_err());
        conn.execute("INSERT INTO employee_memory(id,world_id,employee_id,scope,title,content) VALUES('m2','w','e','employee','Good','Context')",[]).unwrap();
    }
}

#[derive(Serialize)]
pub struct ModelEntry {
    model_id: String,
    display_name: String,
    enabled: bool,
}

#[cfg(test)]
mod connectivity_runtime_tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn failed_cancellation_preserves_the_live_process_and_allows_retry() {
        let child = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", "Start-Sleep -Seconds 20"])
            .spawn().unwrap();
        let mut process = ExecutionProcess { child, cancelled: false };
        assert_eq!(process.cancel(|_| Err("injected stop failure".into())).unwrap_err(), "injected stop failure");
        assert!(!process.cancelled);
        assert!(process.child.try_wait().unwrap().is_none());
        process.cancel(terminate_execution_tree).unwrap();
        assert!(process.cancelled);
        assert!(process.child.try_wait().unwrap().is_some());
        assert!(process.cancel(|_| panic!("duplicate cancellation reached the terminator")).is_err());
    }

    #[test]
    #[cfg(windows)]
    fn natural_exit_is_not_relabelled_as_cancellation() {
        let child = std::process::Command::new("cmd.exe").args(["/d", "/c", "exit 0"]).spawn().unwrap();
        let mut process = ExecutionProcess { child, cancelled: false };
        assert!(process.child.wait().unwrap().success());
        assert!(process.cancel(|_| panic!("exited process reached the terminator")).is_err());
        assert!(!process.cancelled);
    }

    #[test]
    fn this_computers_sign_in_is_reused_once_and_never_deleted() {
        let conn = crate::db::memory();
        conn.execute("INSERT INTO palace_worlds(id,name,description) VALUES('w','One','')", []).unwrap();
        let add = || add_device_account(&conn, "w", "claude_code", "anthropic", "claude_config_dir", "Claude on this computer").unwrap();
        assert_eq!(add(), add());
        assert!(add_device_account(&conn, "missing", "codex", "openai", "codex_home", "x").is_err());
        let made = Path::new("C:/data/cli-accounts");
        assert!(own_profile(made, "C:/data/cli-accounts/codex/id"));
        for other in ["device:w:claude_code", "C:/data/cli-accounts", "C:/data/cli-accounts/codex", "C:/data/cli-accounts/../x", "C:/Users/me/.claude", ""] { assert!(!own_profile(made, other), "{other}"); }
        let mut command = std::process::Command::new("x");
        use_profile(&mut command, "CLAUDE_CONFIG_DIR", "device:w:claude_code");
        assert_eq!(command.get_envs().count(), 0);
    }

    #[test]
    fn sent_back_work_continues_its_conversation_unless_that_keeps_failing() {
        let conn = crate::db::memory();
        let run = |id: &str, employee: &str, status: &str, session: Option<&str>| conn.execute(
            "INSERT INTO connectivity_executions(id,world_id,account_id,employee_id,work_id,runtime,working_directory,permission_mode,status,output,session_id)
             VALUES(?1,'w','a',?2,'job','codex','C:/w','workspace_write',?3,'answer '||?1,?4)", params![id, employee, status, session]).unwrap();
        let ask = |employee: &str| earlier(&conn, "now", "job", employee, "a", "C:/w").unwrap();
        assert_eq!(ask("e"), (None, None));
        run("1", "e", "succeeded", Some("s"));
        assert_eq!(ask("e"), (Some("s".into()), Some("answer 1".into())));
        // Another employee has not been part of that conversation, but gets the answer.
        assert_eq!(ask("other"), (None, Some("answer 1".into())));
        run("2", "e", "failed", Some("s"));
        assert_eq!(ask("e"), (None, Some("answer 1".into())));
        run("3", "e", "interrupted", Some("t"));
        assert_eq!(ask("e").0.as_deref(), Some("t"));
    }

    #[test]
    fn account_removal_checks_active_executions() {
        let conn = crate::db::memory();
        conn.execute(
            "INSERT INTO connectivity_executions(id,world_id,account_id,runtime,working_directory,permission_mode,status)
            VALUES('run','w','a','codex','C:/workspace','read_only','queued')", [],
        ).unwrap();
        assert!(ensure_account_idle(&conn, "a").is_err());
        assert!(ensure_account_idle(&conn, "other").is_ok());
        conn.execute("UPDATE connectivity_executions SET status='running'", []).unwrap();
        assert!(ensure_account_idle(&conn, "a").is_err());
        conn.execute("UPDATE connectivity_executions SET status='cancelled'", []).unwrap();
        assert!(ensure_account_idle(&conn, "a").is_ok());
    }

    #[test]
    fn output_capture_is_bounded() {
        let captured = read_capped(
                &b"0123456789"[..],
                4,
                PathBuf::new(),
                String::new(),
                "output"
            );
        assert_eq!(captured.bytes, b"0123");
        assert!(captured.truncated);
    }

    #[test]
    fn employee_account_grants_are_world_scoped_and_have_one_default() {
        let conn = crate::db::memory();
        conn.execute(
            "INSERT INTO palace_worlds(id,name,description) VALUES('w','World','')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO palace_departments(world_id,id,name) VALUES('w','d','Engineering')",
            [],
        )
        .unwrap();
        conn.execute("INSERT INTO palace_employees(world_id,id,department_id,name,role,mission,instructions,capacity,status,reason) VALUES('w','e','d','Agent','Backend','Build','Scoped',1,'active','test')",[]).unwrap();
        conn.execute("INSERT INTO provider_accounts(id,world_id,provider_id,label,auth_kind,status) VALUES('a1','w','openai','Codex 1','cli','connected')",[]).unwrap();
        conn.execute("INSERT INTO provider_accounts(id,world_id,provider_id,label,auth_kind,status) VALUES('a2','w','openai','Codex 2','cli','connected')",[]).unwrap();
        conn.execute("INSERT INTO employee_account_grants(world_id,employee_id,account_id,is_default) VALUES('w','e','a1',1)",[]).unwrap();
        assert!(conn.execute("INSERT INTO employee_account_grants(world_id,employee_id,account_id,is_default) VALUES('w','e','a2',1)",[]).is_err());
        assert!(conn.execute("INSERT INTO employee_account_grants(world_id,employee_id,account_id,is_default) VALUES('other','e','a1',0)",[]).is_err());
    }
}

#[tauri::command]
pub fn connectivity_revoke_employee_account(
    world_id: String,
    employee_id: String,
    account_id: String,
    db: State<crate::Db>,
) -> R<()> {
    let conn = db.0.lock().inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Database unavailable.")?;
    let changed=conn.execute(
        "DELETE FROM employee_account_grants WHERE world_id=?1 AND employee_id=?2 AND account_id=?3",
        params![world_id,employee_id,account_id]
    ).inspect_err(|e| crate::errlog::record(e, file!(), line!())).map_err(|_| "Could not revoke employee account access.")?;
    if changed == 0 {
        return Err("Employee account grant was not found.".into());
    }
    Ok(())
}
