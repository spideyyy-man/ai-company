use serde::Serialize;
use std::{
    env,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::{Duration, Instant},
};

type R<T> = Result<T, String>;

pub(crate) struct Cli {
    program: PathBuf,
    script: Option<PathBuf>,
}

pub(crate) fn install(provider: &str) -> R<Option<Cli>> {
    let (binary, package) = match provider {
        "agy" => ("agy", None),
        "claude" => ("claude", None),
        "codex" => ("codex", Some("@openai/codex")),
        "gemini" => ("gemini", Some("@google/gemini-cli")),
        "opencode" => ("opencode", Some("opencode-ai")),
        "pi" => ("pi", Some("@earendil-works/pi-coding-agent")),
        "freepi" => ("free-pi-cli", Some("free-pi-cli")),
        _ => return Err("Unknown terminal provider.".into()),
    };
    let home = env::var_os("USERPROFILE").map(PathBuf::from);
    let mut dirs = Vec::new();
    if let Some(local) = env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        if provider == "agy" {
            dirs.push(local.join("agy/bin"));
        }
    }
    if let Some(home) = home {
        dirs.extend([
            home.join(".local/bin"),
            home.join("scoop/shims"),
            home.join(".opencode/bin"),
        ]);
    }
    if let Some(files) = env::var_os("ProgramFiles").map(PathBuf::from) {
        if provider == "codex" {
            let root = files.join("WindowsApps");
            for dir in env::split_paths(&env::var_os("PATH").unwrap_or_default()) {
                if let Ok(rel) = dir.strip_prefix(&root) {
                    let mut parts = rel.components();
                    if parts.next().is_some_and(|p| {
                        let name = p.as_os_str().to_string_lossy();
                        name.starts_with("OpenAI.Codex_") && name.ends_with("__2p2nqsd0c76g0")
                    }) && parts.as_path() == Path::new("app/resources")
                    {
                        dirs.push(dir);
                    }
                }
            }
        }
    }
    if let Some(program) = dirs
        .into_iter()
        .map(|d| d.join(format!("{binary}.exe")))
        .find(|p| p.is_file())
    {
        return Ok(Some(Cli {
            program,
            script: None,
        }));
    }
    // Resolve the package's declared entry point directly, without running a shell shim.
    if let (Some(package), Some(appdata), Some(files)) =
        (package, env::var_os("APPDATA"), env::var_os("ProgramFiles"))
    {
        let appdata = PathBuf::from(appdata);
        let fnm = appdata.join("fnm/aliases/default");
        // Global npm installs, plain Node first, then the fnm default version.
        for (program, modules) in [
            (PathBuf::from(files).join("nodejs/node.exe"), appdata.join("npm/node_modules")),
            (fnm.join("node.exe"), fnm.join("node_modules")),
        ] {
        let Ok(root) = modules.join(package).canonicalize() else { continue };
            let manifest: serde_json::Value = std::fs::read(root.join("package.json"))
                .ok()
                .and_then(|b| serde_json::from_slice(&b).ok())
                .unwrap_or_default();
            let entry = manifest["bin"][binary]
                .as_str()
                .or_else(|| manifest["bin"].as_str());
            if manifest["name"].as_str() == Some(package) && program.is_file() {
                if let Some(script) = entry
                    .and_then(|e| root.join(e).canonicalize().ok())
                    .filter(|p| p.starts_with(&root) && p.is_file())
                {
                    return Ok(Some(Cli {
                        program,
                        script: Some(script),
                    }));
                }
            }
        }
    }
    Ok(None)
}

impl Cli {
    pub(crate) fn command(&self) -> Command {
        let mut cmd = Command::new(&self.program);
        if let Some(script) = &self.script {
            cmd.arg(script);
        }
        cmd
    }
}

#[derive(Serialize)]
pub struct Status {
    installed: bool,
    authenticated: Option<bool>,
}

#[tauri::command]
pub async fn terminal_account_status(provider: String) -> R<Status> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(cli) = install(&provider)? else {
            return Ok(Status {
                installed: false,
                authenticated: None,
            });
        };
        let args = match provider.as_str() {
            "codex" => Some(["login", "status"]),
            "claude" => Some(["auth", "status"]),
            _ => None,
        };
        let mut authenticated = None;
        if let Some(args) = args {
            let mut cmd = cli.command();
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                cmd.creation_flags(0x08000000);
            }
            let mut child = cmd
                .args(args)
                .current_dir(env::temp_dir())
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .map_err(|_| "Could not start account check.")?;
            let start = Instant::now();
            loop {
                match child.try_wait() {
                    Ok(Some(status)) => {
                        authenticated = status.success().then_some(true);
                        break;
                    }
                    Ok(None) if start.elapsed() < Duration::from_secs(8) => {
                        std::thread::sleep(Duration::from_millis(60))
                    }
                    _ => {
                        let _ = child.kill();
                        let _ = child.wait();
                        break;
                    }
                }
            }
        }
        Ok(Status {
            installed: true,
            authenticated,
        })
    })
    .await
    .map_err(|_| "Account check interrupted.")?
}

#[tauri::command]
pub fn terminal_account_login(provider: String) -> R<()> {
    let cli = install(&provider)?
        .ok_or("Terminal client unavailable in supported installation locations.")?;
    let mut cmd = cli.command();
    match provider.as_str() {
        "codex" => {
            cmd.arg("login");
        }
        "claude" => {
            cmd.args(["auth", "login"]);
        }
        _ => {}
    }
    let dir = env::temp_dir().join(format!("ai-company-signin-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir(&dir).map_err(|_| "Could not prepare a sign-in session.")?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x00000010);
    }
    let result = cmd.current_dir(&dir).env("PWD", &dir).spawn();
    match result {
        Ok(mut child) => {
            std::thread::spawn(move || {
                let _ = child.wait();
                let _ = std::fs::remove_dir(dir);
            });
            Ok(())
        }
        Err(_) => {
            let _ = std::fs::remove_dir(dir);
            Err("Could not open the provider terminal.".into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_unlisted_commands() {
        for id in ["powershell", "../codex", "claude auth login", ""] {
            assert!(install(id).is_err());
        }
    }
}
