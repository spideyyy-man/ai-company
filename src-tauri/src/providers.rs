use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::Write,
    process::{Command, Stdio},
    sync::{LazyLock, Mutex},
};
type R<T> = Result<T, String>;
#[derive(Clone)]
struct Session {
    key: String,
    models: Vec<String>,
    nonce: String,
}
static KEYS: LazyLock<Mutex<HashMap<(String, String), Session>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
fn base(p: &str) -> R<&'static str> {
    match p {
        "claude" => Ok("https://api.anthropic.com/v1"),
        "gemini" => Ok("https://generativelanguage.googleapis.com/v1beta"),
        "openai" => Ok("https://api.openai.com/v1"),
        "openrouter" => Ok("https://openrouter.ai/api/v1"),
        "groq" => Ok("https://api.groq.com/openai/v1"),
        "deepseek" => Ok("https://api.deepseek.com/v1"),
        "mistral" => Ok("https://api.mistral.ai/v1"),
        "xai" => Ok("https://api.x.ai/v1"),
        _ => Err("Unsupported provider.".into()),
    }
}
fn safe_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() < 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-._".contains(&b))
}
fn request(p: &str, key: &str, path: &str, data: Option<Value>) -> R<Value> {
    if !(8..=16_384).contains(&key.len()) || !key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err("Enter a valid provider API key.".into());
    }
    let url = format!("{}{path}", base(p)?);
    let header = match p {
        "claude" => format!("x-api-key: {key}"),
        "gemini" => format!("x-goog-api-key: {key}"),
        _ => format!("Authorization: Bearer {key}"),
    };
    let mut config = format!("header = {}\n", json!(header));
    if p == "claude" {
        config.push_str("header = \"anthropic-version: 2023-06-01\"\n")
    }
    if let Some(body) = data {
        config.push_str(&format!(
            "header = \"Content-Type: application/json\"\ndata-binary = {}\n",
            json!(body.to_string())
        ))
    }
    let path =
        std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows unavailable.")?)
            .join("System32/curl.exe");
    let mut cmd = Command::new(path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut ch = cmd
        .args([
            "--disable",
            "--config",
            "-",
            "--silent",
            "--fail",
            "--proto",
            "=https",
            "--max-redirs",
            "0",
            "--connect-timeout",
            "6",
            "--max-time",
            "75",
            "--max-filesize",
            "2097152",
            "--url",
            &url,
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "HTTPS client unavailable.")?;
    if ch
        .stdin
        .take()
        .ok_or("Provider request failed.")?
        .write_all(config.as_bytes())
        .is_err()
    {
        let _ = ch.kill();
        let _ = ch.wait();
        return Err("Provider request interrupted.".into());
    }
    let out = ch.wait_with_output().map_err(|_| "Provider unavailable.")?;
    if !out.status.success() {
        return Err(
            "Provider request failed. Check the key, network, model access and billing.".into(),
        );
    }
    serde_json::from_slice(&out.stdout).map_err(|_| "Unexpected provider response.".into())
}
#[derive(Serialize)]
pub struct Account {
    provider: String,
    models: Vec<String>,
}
#[tauri::command]
pub fn provider_accounts(world_id: String) -> R<Vec<Account>> {
    Ok(KEYS
        .lock()
        .map_err(|_| "Connection store busy.")?
        .iter()
        .filter(|((w, _), _)| *w == world_id)
        .map(|((_, p), s)| Account {
            provider: p.clone(),
            models: s.models.clone(),
        })
        .collect())
}
#[tauri::command]
pub fn provider_disconnect(world_id: String, provider: String) -> R<()> {
    KEYS.lock()
        .map_err(|_| "Connection store busy.")?
        .remove(&(world_id, provider));
    Ok(())
}
#[tauri::command]
pub async fn provider_connect(world_id: String, provider: String, key: String) -> R<()> {
    tauri::async_runtime::spawn_blocking(move || {
        let v = request(
            &provider,
            &key,
            if provider == "gemini" {
                "/models?pageSize=100"
            } else {
                "/models"
            },
            None,
        )?;
        let mut models: Vec<String> = v[if provider == "gemini" {
            "models"
        } else {
            "data"
        }]
        .as_array()
        .ok_or("Model list unavailable.")?
        .iter()
        .filter_map(|m| {
            let s = if provider == "gemini" {
                if !m["supportedGenerationMethods"]
                    .as_array()?
                    .iter()
                    .any(|x| x == "generateContent")
                {
                    return None;
                }
                m["name"].as_str()?.strip_prefix("models/")?
            } else {
                m["id"].as_str()?
            };
            safe_id(s).then(|| s.to_string())
        })
        .collect();
        models.sort();
        models.dedup();
        if models.is_empty() {
            return Err("No supported model IDs returned.".into());
        }
        KEYS.lock().map_err(|_| "Connection store busy.")?.insert(
            (world_id, provider),
            Session {
                key,
                models,
                nonce: uuid::Uuid::new_v4().to_string(),
            },
        );
        Ok(())
    })
    .await
    .map_err(|_| "Connection check interrupted.")?
}
pub fn generate(w: &str, p: &str, m: &str, system: &str, prompt: &str) -> R<String> {
    let addr = (w.to_owned(), p.to_owned());
    let session = KEYS
        .lock()
        .map_err(|_| "Connection store busy.")?
        .get(&addr)
        .cloned()
        .ok_or("Reconnect this provider in AI connections.")?;
    if !safe_id(m) || !session.models.iter().any(|id| id == m) {
        return Err("Choose a model from the connected account.".into());
    }
    let (path, body) = match p {
        "claude" => (
            "/messages".into(),
            json!({"model":m,"max_tokens":640,"system":system,"messages":[{"role":"user","content":prompt}]}),
        ),
        "gemini" => (
            format!("/models/{m}:generateContent"),
            json!({"systemInstruction":{"parts":[{"text":system}]},"contents":[{"parts":[{"text":prompt}]}],"generationConfig":{"maxOutputTokens":640}}),
        ),
        "openai" => (
            "/chat/completions".into(),
            json!({"model":m,"max_completion_tokens":640,"messages":[{"role":"developer","content":system},{"role":"user","content":prompt}]}),
        ),
        _ => return Err("Unknown provider.".into()),
    };
    let v = request(p, &session.key, &path, Some(body))?;
    let text = match p {
        "claude" => v["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|v| v["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        "gemini" => v["candidates"][0]["content"]["parts"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|v| v["thought"] != true)
            .filter_map(|v| v["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        _ => v["choices"][0]["message"]["content"]
            .as_str()
            .unwrap_or("")
            .to_owned(),
    };
    if text.trim().is_empty() || text.len() > 32000 {
        return Err("The provider returned no usable brief.".into());
    }
    if !KEYS
        .lock()
        .map_err(|_| "Connection store busy.")?
        .get(&addr)
        .is_some_and(|s| s.nonce == session.nonce)
    {
        return Err("Account disconnected or replaced; result discarded.".into());
    }
    Ok(text)
}

/// Only inspect the official installed desktop CLI. No shell, workspace, login token or transcript is opened.
#[tauri::command]
pub async fn codex_connection_status() -> R<String> {
    tauri::async_runtime::spawn_blocking(|| {
        use std::{
            env,
            ffi::OsStr,
            time::{Duration, Instant},
        };
        let root = std::path::PathBuf::from(
            env::var_os("ProgramFiles").ok_or("Program Files unavailable.")?,
        )
        .join("WindowsApps");
        let exe = env::split_paths(&env::var_os("PATH").unwrap_or_default())
            .map(|p| p.join("codex.exe"))
            .find(|p| {
                let Ok(rel) = p.strip_prefix(&root) else {
                    return false;
                };
                let mut c = rel.components();
                let Some(pkg) = c.next() else { return false };
                let n = pkg.as_os_str().to_string_lossy();
                n.starts_with("OpenAI.Codex_")
                    && n.ends_with("__2p2nqsd0c76g0")
                    && c.as_path() == std::path::Path::new("app/resources/codex.exe")
                    && p.file_name() == Some(OsStr::new("codex.exe"))
                    && p.is_file()
            })
            .ok_or("Official desktop Codex CLI was not found on PATH.")?;
        let mut cmd = Command::new(exe);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let mut child = cmd
            .args(["login", "status"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| "Could not start the Codex status check.")?;
        let start = Instant::now();
        loop {
            if let Some(exit) = child.try_wait().map_err(|_| "Codex status unavailable.")? {
                return Ok::<String, String>(
                    if exit.success() {
                        "Codex reports an authenticated session on this device."
                    } else {
                        "Codex did not confirm an authenticated session. Open Codex to sign in."
                    }
                    .into(),
                );
            }
            if start.elapsed() > Duration::from_secs(8) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Codex status check timed out.".into());
            }
            std::thread::sleep(Duration::from_millis(60))
        }
    })
    .await
    .map_err(|_| "Codex status check interrupted.")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn provider_targets_are_fixed() {
        assert!(base("https://example.com").is_err());
        assert!(base("claude").is_ok());
        assert!(base("gemini").is_ok());
        assert!(base("openai").is_ok());
    }
    #[test]
    fn reject_identifiers_that_change_request_paths() {
        for id in ["../bad", "a/b", "a?b", ""] {
            assert!(!safe_id(id))
        }
        assert!(safe_id("gemini-2.5-flash"))
    }
    #[test]
    fn cloud_generation_requires_a_company_scoped_session() {
        assert!(generate(
            "unconnected-test-company",
            "claude",
            "some-model",
            "role",
            "brief"
        )
        .is_err())
    }
}

/// Validate a persisted account credential and return only model identifiers.
pub(crate) fn validate_api_key(provider: &str, key: &str) -> R<Vec<String>> {
    let wire_provider = match provider {
        "anthropic" => "claude",
        "google" => "gemini",
        "openai" | "openrouter" | "groq" | "deepseek" | "mistral" | "xai" => provider,
        _ => return Err("Unsupported API provider.".into()),
    };
    let response = request(
        wire_provider,
        key,
        if wire_provider == "gemini" {
            "/models?pageSize=100"
        } else {
            "/models"
        },
        None,
    )?;
    let mut models: Vec<String> = response[if wire_provider == "gemini" {
        "models"
    } else {
        "data"
    }]
    .as_array()
    .ok_or("Model list unavailable.")?
    .iter()
    .filter_map(|model| {
        let id = if wire_provider == "gemini" {
            if !model["supportedGenerationMethods"]
                .as_array()?
                .iter()
                .any(|x| x == "generateContent")
            {
                return None;
            }
            model["name"].as_str()?.strip_prefix("models/")?
        } else {
            model["id"].as_str()?
        };
        safe_id(id).then(|| id.to_string())
    })
    .collect();
    models.sort();
    models.dedup();
    if models.is_empty() {
        return Err("No supported model IDs returned.".into());
    }
    Ok(models)
}
/// Execute a request using one explicitly selected, already-validated account credential.
pub(crate) fn generate_with_key(
    provider: &str,
    key: &str,
    model: &str,
    system: &str,
    prompt: &str,
) -> R<String> {
    if !safe_id(model) {
        return Err("Invalid model identifier.".into());
    }
    let wire = match provider {
        "anthropic" => "claude",
        "google" => "gemini",
        "openai" | "openrouter" | "groq" | "deepseek" | "mistral" | "xai" => provider,
        _ => return Err("Unsupported API provider.".into()),
    };
    let (path, body) = match wire {
        "claude" => (
            "/messages".to_string(),
            json!({"model":model,"max_tokens":640,"system":system,"messages":[{"role":"user","content":prompt}]}),
        ),
        "gemini" => (
            format!("/models/{model}:generateContent"),
            json!({"systemInstruction":{"parts":[{"text":system}]},"contents":[{"parts":[{"text":prompt}]}],"generationConfig":{"maxOutputTokens":640}}),
        ),
        _ => (
            "/chat/completions".to_string(),
            json!({"model":model,"max_tokens":640,"messages":[{"role":"system","content":system},{"role":"user","content":prompt}]}),
        ),
    };
    let response = request(wire, key, &path, Some(body))?;
    let output = match wire {
        "claude" => response["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|v| v["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        "gemini" => response["candidates"][0]["content"]["parts"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|v| v["thought"] != true)
            .filter_map(|v| v["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        _ => response["choices"][0]["message"]["content"]
            .as_str()
            .unwrap_or("")
            .to_string(),
    };
    if output.trim().is_empty() || output.len() > 32_000 {
        return Err("Provider returned no usable response.".into());
    }
    Ok(output)
}
