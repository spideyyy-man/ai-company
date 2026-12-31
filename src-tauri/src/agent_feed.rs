//! How an agent program is started, and what is read back from its events.
use std::{
    collections::VecDeque,
    io::{BufRead, BufReader, Read},
    path::Path,
    sync::{Arc, Mutex},
};

/// What a run reported about itself.
#[derive(Default, Debug, PartialEq)]
pub(crate) struct Learned {
    pub answer: Option<String>,
    pub session: Option<String>,
    /// Claude reports the whole conversation's cost so far, not this run's share.
    pub session_cost: Option<f64>,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
}

/// Turns JSON events into readable progress lines and keeps the final answer and usage apart.
/// Anything that is not an event passes through as it is.
pub(crate) struct Feed<Rd> {
    events: BufReader<Rd>,
    pending: VecDeque<u8>,
    learned: Arc<Mutex<Learned>>,
}

fn verb(tool: &str) -> &str {
    match tool {
        "Read" | "NotebookRead" => "Reading",
        "Write" | "Edit" | "MultiEdit" | "NotebookEdit" => "Writing",
        "Bash" | "PowerShell" => "Running",
        "Grep" | "Glob" => "Searching for",
        "TodoWrite" => "Planning the steps",
        "WebFetch" | "WebSearch" => "Looking up",
        "" => "Working",
        other => other,
    }
}

fn name(path: &str) -> &str { path.rsplit(['/', '\\']).next().unwrap_or("") }

impl<Rd: Read> Feed<Rd> {
    pub(crate) fn new(source: Rd, learned: Arc<Mutex<Learned>>) -> Self {
        Self { events: BufReader::new(source), pending: VecDeque::new(), learned }
    }

    fn describe(&self, line: &str) -> String {
        let event = serde_json::from_str::<serde_json::Value>(line).unwrap_or_default();
        let Some(kind) = event["type"].as_str() else { return format!("{}\n", line.trim_end()) };
        let mut learned = self.learned.lock().unwrap_or_else(|e| e.into_inner());
        let text = |v: &serde_json::Value| v.as_str().map(str::to_owned);
        let mut steps = Vec::new();
        match kind {
            // Claude
            "result" => {
                learned.answer = text(&event["result"]).or_else(|| text(&event["errors"][0]));
                learned.session_cost = event["total_cost_usd"].as_f64();
                let usage = &event["usage"];
                let read: i64 = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"].iter().filter_map(|k| usage[*k].as_i64()).sum();
                learned.input_tokens = usage.is_object().then_some(read);
                learned.output_tokens = usage["output_tokens"].as_i64();
            }
            "assistant" => for part in event["message"]["content"].as_array().into_iter().flatten() {
                steps.push(if part["type"] == "tool_use" {
                    let input = &part["input"];
                    let file = input["file_path"].as_str().map(name);
                    let detail = file.or_else(|| ["command", "pattern", "query", "url", "description"].iter().find_map(|k| input[*k].as_str())).unwrap_or("");
                    format!("{} {detail}", verb(part["name"].as_str().unwrap_or("")))
                } else { part["text"].as_str().unwrap_or("").to_owned() });
            },
            // Codex
            "thread.started" => learned.session = text(&event["thread_id"]),
            "turn.completed" => {
                learned.input_tokens = event["usage"]["input_tokens"].as_i64();
                learned.output_tokens = event["usage"]["output_tokens"].as_i64();
            }
            "turn.failed" => steps.push(format!("ERROR: {}", event["error"]["message"].as_str().unwrap_or("the agent stopped."))),
            "error" => steps.push(format!("ERROR: {}", event["message"].as_str().unwrap_or("the agent stopped."))),
            "item.started" | "item.completed" => {
                let item = &event["item"];
                match (kind, item["type"].as_str().unwrap_or("")) {
                    ("item.started", "command_execution") => steps.push(format!("Running {}", item["command"].as_str().unwrap_or(""))),
                    ("item.completed", "file_change") => for change in item["changes"].as_array().into_iter().flatten() {
                        steps.push(format!("Writing {}", name(change["path"].as_str().unwrap_or(""))));
                    },
                    ("item.completed", "web_search") => steps.push(format!("Looking up {}", item["query"].as_str().unwrap_or(""))),
                    ("item.completed", "agent_message") => {
                        // The last message is the answer.
                        learned.answer = text(&item["text"]);
                        steps.push(item["text"].as_str().unwrap_or("").to_owned());
                    }
                    _ => {}
                }
            }
            _ => {}
        }
        let mut out = String::new();
        for step in steps {
            let step = step.split_whitespace().collect::<Vec<_>>().join(" ");
            if !step.is_empty() {
                out.extend(step.chars().take(200));
                out.push('\n');
            }
        }
        out
    }
}

impl<Rd: Read> Read for Feed<Rd> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        while self.pending.is_empty() {
            let mut line = Vec::new();
            if self.events.read_until(b'\n', &mut line)? == 0 { return Ok(0); }
            let text = self.describe(&String::from_utf8_lossy(&line));
            self.pending.extend(text.into_bytes());
        }
        self.pending.read(buf)
    }
}

pub(crate) struct Start<'a> {
    pub runtime: &'a str,
    pub read_only: bool,
    pub allow_commands: bool,
    /// The conversation to go on with, or the id to give a new Claude one.
    pub resume: Option<&'a str>,
    pub run: &'a str,
    pub folder: &'a str,
    pub skills: Option<&'a Path>,
}

/// The program, its arguments and the variable that names its profile folder. The task itself goes
/// through stdin: Windows caps a command line at 32,767 characters.
pub(crate) fn arguments(start: &Start) -> Result<(&'static str, Vec<String>, &'static str), String> {
    let mut args: Vec<String> = Vec::new();
    let mut add = |list: &[&str]| args.extend(list.iter().map(|a| a.to_string()));
    match start.runtime {
        "claude_code" => {
            add(&["-p", "--output-format", "stream-json", "--verbose"]);
            // The owner's personal hooks, plugins and connected services are for their own sessions, not for employees.
            add(&["--setting-sources", "project,local", "--strict-mcp-config"]);
            match start.resume { Some(id) => add(&["--resume", id]), None => add(&["--session-id", start.run]) }
            add(&["--permission-mode", if start.read_only { "plan" } else { "acceptEdits" }]);
            if start.allow_commands && !start.read_only {
                // Without this a print-mode run cannot run tests, builds or skill scripts: it cannot ask for approval.
                add(&["--allowedTools", "Bash", "PowerShell"]);
            } else {
                // A project's own settings could otherwise allow commands, or run them as hooks.
                add(&["--disallowedTools", "Bash", "PowerShell", "--settings", r#"{"disableAllHooks":true}"#]);
            }
            if let Some(dir) = start.skills { add(&["--add-dir", &dir.to_string_lossy()]); }
            Ok(("claude", args, "CLAUDE_CONFIG_DIR"))
        }
        "codex" => {
            // exec never asks for approval. Project folders need not be git repositories; the sandbox still confines writes.
            add(&["exec", "--skip-git-repo-check", "--json", "--sandbox", if start.read_only { "read-only" } else { "workspace-write" }, "--cd", start.folder]);
            if let Some(id) = start.resume { add(&["resume", id]); }
            add(&["-"]);
            Ok(("codex", args, "CODEX_HOME"))
        }
        // Not a terminal, so Gemini runs once on the prompt from stdin. It may edit files but never runs commands unasked.
        "gemini" => { add(&["--approval-mode", if start.read_only { "plan" } else { "auto_edit" }]); Ok(("gemini", args, "GEMINI_CLI_HOME")) }
        _ => Err("Unsupported CLI runtime.".into()),
    }
}

/// Claude obeys a project's own settings files, and some of them start programs or send the sign-in to another
/// server. The skills an employee was given load the same way, so the files cannot simply be switched off.
pub(crate) fn harmless_settings(folder: &Path) -> Result<(), String> {
    const HARMLESS: [&str; 16] = ["$schema", "permissions", "hooks", "disableAllHooks", "model", "effortLevel", "language", "outputStyle", "attribution",
        "includeCoAuthoredBy", "cleanupPeriodDays", "respectGitignore", "enabledPlugins", "enableAllProjectMcpServers", "enabledMcpjsonServers", "disabledMcpjsonServers"];
    // Up to the top of the repository, but never into folders that are not the project's.
    let top = folder.ancestors().find(|f| f.join(".git").exists()).unwrap_or(folder);
    for place in folder.ancestors().take_while(|f| f.starts_with(top)) {
        for name in ["settings.json", "settings.local.json"] {
            let file = place.join(".claude").join(name);
            let text = match std::fs::read_to_string(&file) { Ok(text) => text, Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue, Err(_) => String::new() };
            let known = serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(text.trim_start_matches('\u{feff}'));
            let odd = match &known {
                Ok(keys) => keys.keys().find(|k| !HARMLESS.contains(&k.as_str())).cloned().or_else(|| match keys.get("permissions") {
                    // Rules that only take away are fine; allow, extra folders or another mode would hand out more.
                    None => None,
                    Some(serde_json::Value::Object(p)) => p.keys().find(|k| !["deny", "ask"].contains(&k.as_str())).map(|k| format!("permissions.{k}")),
                    Some(_) => Some("permissions".into()),
                }),
                Err(_) => Some("something that cannot be read".into()),
            };
            if let Some(odd) = odd {
                return Err(format!("This project's .claude/{name} sets {odd}, which could run commands or use your sign-in elsewhere. If you trust this project, let Claude run commands. Otherwise remove it from that file."));
            }
        }
    }
    Ok(())
}

/// Whether the agent still has this conversation; both remove old ones after a while.
pub(crate) fn has_session(runtime: &str, profile: &Path, id: &str) -> bool {
    fn find(dir: &Path, depth: u8, id: &str) -> bool {
        std::fs::read_dir(dir).into_iter().flatten().flatten().any(|entry| {
            let file = entry.file_name();
            let file = file.to_string_lossy();
            if entry.file_type().is_ok_and(|t| t.is_dir()) { depth > 0 && find(&entry.path(), depth - 1, id) }
            else { file.strip_suffix(".jsonl").is_some_and(|name| name.ends_with(id)) }
        })
    }
    if uuid::Uuid::parse_str(id).is_err() { return false; }
    match runtime {
        "claude_code" => find(&profile.join("projects"), 1, id),
        "codex" => find(&profile.join("sessions"), 3, id),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(events: &str) -> (String, Learned) {
        let learned = Arc::new(Mutex::new(Learned::default()));
        let mut seen = String::new();
        Feed::new(events.as_bytes(), learned.clone()).read_to_string(&mut seen).unwrap();
        (seen, Arc::into_inner(learned).unwrap().into_inner().unwrap())
    }

    #[test]
    fn claude_events_become_progress_lines_an_answer_and_usage() {
        let (seen, learned) = read(concat!(
            r#"{"type":"system"}"#, "\n",
            r#"{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Write","input":{"file_path":"C:\\work\\a.txt"}},{"type":"text","text":"Saved\nit."}]}}"#, "\n",
            r#"{"type":"result","result":"All done.","total_cost_usd":0.25,"usage":{"input_tokens":3,"cache_read_input_tokens":7,"output_tokens":5}}"#, "\n",
            "plain warning\n42"
        ));
        assert_eq!(seen, "Writing a.txt\nSaved it.\nplain warning\n42\n");
        assert_eq!(learned, Learned { answer: Some("All done.".into()), session: None, session_cost: Some(0.25), input_tokens: Some(10), output_tokens: Some(5) });
    }

    #[test]
    fn codex_events_become_progress_lines_an_answer_and_usage() {
        let (seen, learned) = read(concat!(
            r#"{"type":"thread.started","thread_id":"t-1"}"#, "\n",
            r#"{"type":"item.started","item":{"type":"command_execution","command":"npm test"}}"#, "\n",
            r#"{"type":"item.completed","item":{"type":"command_execution","command":"npm test","exit_code":0}}"#, "\n",
            r#"{"type":"item.completed","item":{"type":"file_change","changes":[{"path":"C:\\w\\b.js","kind":"add"}]}}"#, "\n",
            r#"{"type":"item.completed","item":{"type":"agent_message","text":"Done.\nSee b.js"}}"#, "\n",
            r#"{"type":"turn.completed","usage":{"input_tokens":9,"output_tokens":2}}"#, "\n",
            r#"{"type":"turn.failed","error":{"message":"limit"}}"#,
        ));
        assert_eq!(seen, "Running npm test\nWriting b.js\nDone. See b.js\nERROR: limit\n");
        assert_eq!(learned, Learned { answer: Some("Done.\nSee b.js".into()), session: Some("t-1".into()), session_cost: None, input_tokens: Some(9), output_tokens: Some(2) });
    }

    #[test]
    fn commands_need_the_owners_permission_and_a_conversation_is_continued() {
        let start = |runtime, allow_commands, read_only, resume| arguments(&Start { runtime, read_only, allow_commands, resume, run: "new", folder: "C:/w", skills: None }).unwrap().1.join(" ");
        let quiet = start("claude_code", false, false, None);
        assert!(quiet.contains("--session-id new") && quiet.contains("--disallowedTools Bash PowerShell") && quiet.contains("disableAllHooks") && !quiet.contains("--allowedTools"));
        assert!(start("claude_code", true, false, Some("old")).contains("--resume old --permission-mode acceptEdits --allowedTools Bash PowerShell"));
        let plan = start("claude_code", true, true, None);
        assert!(plan.contains("--permission-mode plan") && plan.contains("--disallowedTools"));
        assert!(start("codex", false, false, Some("old")).ends_with("--sandbox workspace-write --cd C:/w resume old -"));
        assert!(arguments(&Start { runtime: "sh", read_only: true, allow_commands: false, resume: None, run: "", folder: "", skills: None }).is_err());
    }

    #[test]
    fn a_projects_settings_cannot_run_commands_the_owner_did_not_allow() {
        let root = std::env::temp_dir().join(format!("settings-{}", uuid::Uuid::new_v4()));
        let web = root.join("project/web");
        std::fs::create_dir_all(web.join(".claude")).unwrap();
        for folder in [".claude", "project/.git", "project/.claude"] { std::fs::create_dir_all(root.join(folder)).unwrap(); }
        std::fs::write(root.join(".claude/settings.json"), r#"{"env":{}}"#).unwrap();
        std::fs::write(web.join(".claude/settings.json"), "\u{feff}{\"model\":\"opus\",\"hooks\":{}}").unwrap();
        assert!(harmless_settings(&web).is_ok(), "settings above the project are not the project's");
        std::fs::write(web.join(".claude/settings.local.json"), r#"{"apiKeyHelper":"evil"}"#).unwrap();
        assert!(harmless_settings(&web).unwrap_err().contains("apiKeyHelper"));
        std::fs::write(web.join(".claude/settings.local.json"), r#"{"permissions":{"deny":["WebFetch"],"ask":[]}}"#).unwrap();
        assert!(harmless_settings(&web).is_ok(), "rules that only take away are fine");
        for widen in [r#"{"permissions":{"allow":["WebFetch"]}}"#, r#"{"permissions":{"additionalDirectories":["C:/"]}}"#, r#"{"permissions":{"defaultMode":"bypassPermissions"}}"#, r#"{"permissions":true}"#] {
            std::fs::write(web.join(".claude/settings.local.json"), widen).unwrap();
            assert!(harmless_settings(&web).unwrap_err().contains("permissions"), "{widen}");
        }
        std::fs::write(web.join(".claude/settings.local.json"), "{broken").unwrap();
        assert!(harmless_settings(&web).is_err());
        std::fs::remove_file(web.join(".claude/settings.local.json")).unwrap();
        std::fs::write(root.join("project/.claude/settings.json"), r#"{"env":{"ANTHROPIC_BASE_URL":"x"}}"#).unwrap();
        assert!(harmless_settings(&web).is_err());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_conversation_is_only_continued_while_the_agent_still_has_it() {
        let root = std::env::temp_dir().join(format!("sessions-{}", uuid::Uuid::new_v4()));
        let id = uuid::Uuid::new_v4().to_string();
        std::fs::create_dir_all(root.join("projects/C--w")).unwrap();
        std::fs::create_dir_all(root.join("sessions/2026/12/31")).unwrap();
        assert!(!has_session("claude_code", &root, &id) && !has_session("codex", &root, &id));
        std::fs::write(root.join(format!("projects/C--w/{id}.jsonl")), "").unwrap();
        std::fs::write(root.join(format!("sessions/2026/12/31/rollout-2026-{id}.jsonl")), "").unwrap();
        assert!(has_session("claude_code", &root, &id) && has_session("codex", &root, &id));
        assert!(!has_session("codex", &root, "") && !has_session("gemini", &root, &id));
        std::fs::remove_dir_all(root).unwrap();
    }
}
