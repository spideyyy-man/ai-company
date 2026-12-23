// Local diagnostics: callers keep their user-facing messages, the real cause goes to errors.log.
use std::{fs, io::Write, path::PathBuf, sync::{Mutex, OnceLock}};

static FILE: OnceLock<PathBuf> = OnceLock::new();
static WRITE: Mutex<()> = Mutex::new(());
const LIMIT: u64 = 1 << 20;

pub fn init(dir: &std::path::Path) {
    let _ = FILE.set(dir.join("errors.log"));
}

pub fn record<E: std::fmt::Debug>(e: &E, file: &str, line: u32) {
    let text = format!("{} {file}:{line} {e:?}\n", unix_now());
    let Some(path) = FILE.get() else {
        eprint!("{text}");
        return;
    };
    let _guard = WRITE.lock();
    // Keep one previous file so the log stays bounded.
    if fs::metadata(path).map(|m| m.len() > LIMIT).unwrap_or(false) {
        let _ = fs::rename(path, path.with_extension("log.old"));
    }
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = f.write_all(text.as_bytes());
    }
}

fn unix_now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    #[test]
    fn writes_and_rotates() {
        let dir = std::env::temp_dir().join(format!("errlog-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        super::init(&dir);
        let path = dir.join("errors.log");
        std::fs::write(&path, vec![b'x'; (super::LIMIT + 1) as usize]).unwrap();
        super::record(&"boom", "a.rs", 7);
        assert!(std::fs::read_to_string(&path).unwrap().contains("a.rs:7 \"boom\""));
        assert!(dir.join("errors.log.old").exists());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
