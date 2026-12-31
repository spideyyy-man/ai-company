//! Terminals the owner opens in a project folder. Each is a real Windows console (ConPTY), so
//! anything that runs in PowerShell runs here. They end with the app.
use crate::{with, Db, R};
use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::{LazyLock, Mutex},
};
use tauri::{
    ipc::{Channel, Response},
    State,
};

struct Terminal {
    master: Box<dyn MasterPty + Send>,
    input: Box<dyn Write + Send>,
    process: Option<u32>,
}
static OPEN: LazyLock<Mutex<HashMap<String, Terminal>>> = LazyLock::new(Default::default);

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize { rows: rows.clamp(2, 500), cols: cols.clamp(10, 1000), pixel_width: 0, pixel_height: 0 }
}

fn start(folder: &str, cols: u16, rows: u16, command: Option<&str>, output: impl Fn(Option<&[u8]>) -> bool + Send + Sync + 'static) -> R<String> {
    let failed = |e: &dyn std::fmt::Display| { crate::errlog::record(&e.to_string(), file!(), line!()); "Could not open a terminal.".to_string() };
    let pair = native_pty_system().openpty(size(cols, rows)).map_err(|e| failed(&e))?;
    let mut shell = CommandBuilder::new(if cfg!(windows) { "powershell.exe" } else { "sh" });
    if cfg!(windows) { shell.arg("-NoLogo"); }
    // The shell stays afterwards, so the owner can read what happened and go on from there.
    if let Some(command) = command { if cfg!(windows) { shell.args(["-NoExit", "-Command", command]) } else { shell.args(["-c", command]) } }
    shell.cwd(folder.strip_prefix(r"\\?\").unwrap_or(folder));
    let mut child = pair.slave.spawn_command(shell).map_err(|e| failed(&e))?;
    let mut reader = pair.master.try_clone_reader().map_err(|e| failed(&e))?;
    let input = pair.master.take_writer().map_err(|e| failed(&e))?;
    let id = uuid::Uuid::new_v4().to_string();
    OPEN.lock().unwrap_or_else(|e| e.into_inner()).insert(id.clone(), Terminal { master: pair.master, input, process: child.process_id() });
    let output = std::sync::Arc::new(output);
    let screen = output.clone();
    let reading = std::thread::spawn(move || {
        // Tauri queues longer messages where any page in this window, a previewed one too, could fetch them.
        let mut chunk = [0u8; 1000];
        // The page cannot say when it falls behind, so a flood is slowed here: at most 256 KiB every
        // 100 ms. Reading less makes the console wait, and the program in it with it.
        let (mut window, mut sent) = (std::time::Instant::now(), 0usize);
        while let Ok(n) = reader.read(&mut chunk) {
            if n == 0 || !screen(Some(&chunk[..n])) { break; }
            sent += n;
            let spent = window.elapsed();
            if spent >= std::time::Duration::from_millis(100) { (window, sent) = (std::time::Instant::now(), 0); }
            else if sent > 256 * 1024 {
                std::thread::sleep(std::time::Duration::from_millis(100) - spent);
                (window, sent) = (std::time::Instant::now(), 0);
            }
        }
    });
    let key = id.clone();
    std::thread::spawn(move || {
        let _ = child.wait();
        // The console only reports its end once this side is closed.
        let ended = OPEN.lock().unwrap_or_else(|e| e.into_inner()).remove(&key);
        drop(ended);
        let _ = reading.join();
        output(None);
    });
    Ok(id)
}

#[tauri::command]
pub fn terminal_open(world_id: String, project: String, cols: u16, rows: u16, command: Option<String>, output: Channel<Response>, db: State<Db>) -> R<String> {
    let folder = with(&db, |c| crate::workspace_files::folder(c, &world_id, &project))?;
    start(&folder, cols, rows, command.as_deref(), move |bytes| {
        // Text output arrives as raw bytes; the word "ended" is the only JSON message.
        output.send(match bytes { Some(b) => Response::new(b.to_vec()), None => Response::new("\"ended\"".to_string()) }).is_ok()
    })
}

#[tauri::command]
pub fn terminal_write(id: String, text: String) -> R<()> {
    let mut open = OPEN.lock().unwrap_or_else(|e| e.into_inner());
    let terminal = open.get_mut(&id).ok_or("This terminal has ended.")?;
    terminal.input.write_all(text.as_bytes()).and_then(|_| terminal.input.flush()).map_err(|_| "This terminal has ended.".into())
}

#[tauri::command]
pub fn terminal_resize(id: String, cols: u16, rows: u16) {
    if let Some(terminal) = OPEN.lock().unwrap_or_else(|e| e.into_inner()).get(&id) { let _ = terminal.master.resize(size(cols, rows)); }
}

/// Ends the shell and everything started from it, such as a development server.
#[tauri::command]
pub async fn terminal_close(id: String) {
    let process = OPEN.lock().unwrap_or_else(|e| e.into_inner()).get(&id).and_then(|t| t.process);
    if let Some(process) = process { let _ = tauri::async_runtime::spawn_blocking(move || crate::connectivity::stop_tree(process)).await; }
}

pub fn close_all() {
    let all: Vec<u32> = OPEN.lock().unwrap_or_else(|e| e.into_inner()).values().filter_map(|t| t.process).collect();
    for process in all { let _ = crate::connectivity::stop_tree(process); }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    #[test]
    fn a_terminal_runs_commands_in_the_project_and_reports_its_end() {
        let folder = std::env::temp_dir().join(format!("terminal-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&folder).unwrap();
        let screen = std::sync::Arc::new((Mutex::new(Vec::new()), Mutex::new(false)));
        let seen = screen.clone();
        let id = start(folder.canonicalize().unwrap().to_str().unwrap(), 120, 30, Some("Set-Content first.txt 1; if ($?) { Set-Content second.txt 'a b' }"), move |b| {
            match b { Some(b) => seen.0.lock().unwrap().extend_from_slice(b), None => *seen.1.lock().unwrap() = true }
            true
        }).unwrap();
        let until = |what: &str, done: &dyn Fn() -> bool| {
            let start = Instant::now();
            while !done() { assert!(start.elapsed() < Duration::from_secs(40), "{what}"); std::thread::sleep(Duration::from_millis(50)); }
        };
        // A new console first asks where the cursor is; the screen in the app answers this itself.
        until("cursor question", &|| screen.0.lock().unwrap().windows(4).any(|w| w == b"\x1b[6n"));
        terminal_write(id.clone(), "\x1b[1;1R".into()).unwrap();
        until("first command ran", &|| std::fs::read_to_string(folder.join("second.txt")).is_ok_and(|t| t.trim() == "a b"));
        terminal_write(id.clone(), "Set-Content made.txt ('ran' + 'here'); Start-Sleep 60\r".into()).unwrap();
        until("command ran", &|| std::fs::read_to_string(folder.join("made.txt")).is_ok_and(|t| t.trim() == "ranhere"));
        terminal_resize(id.clone(), 80, 20);
        tauri::async_runtime::block_on(terminal_close(id.clone()));
        until("end reported", &|| *screen.1.lock().unwrap());
        assert!(terminal_write(id, "x".into()).is_err());
        std::fs::remove_dir_all(folder).unwrap();
    }
}
