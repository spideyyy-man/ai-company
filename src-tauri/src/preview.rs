//! Shows a project's own web pages inside the app: a small web server on this computer only,
//! serving files from the project folder and nothing else.
use crate::{with, Db, R};
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    sync::{LazyLock, Mutex},
    time::Duration,
};
use tauri::State;

static SERVING: LazyLock<Mutex<HashMap<String, u16>>> = LazyLock::new(Default::default);
const LIMIT: usize = 64 * 1024 * 1024;

fn kind(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str() {
        "html" | "htm" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "json" | "map" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "pdf" => "application/pdf",
        "wasm" => "application/wasm",
        "glb" => "model/gltf-binary",
        "txt" | "md" | "csv" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn decode(path: &str) -> Option<String> {
    let bytes = path.as_bytes();
    let (mut out, mut i) = (Vec::with_capacity(bytes.len()), 0);
    while i < bytes.len() {
        if bytes[i] == b'%' {
            out.push(u8::from_str_radix(path.get(i + 1..i + 3)?, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Status, content type and body for one request.
fn answer(root: &str, port: u16, request: &str) -> (&'static str, &'static str, Vec<u8>) {
    let refuse = |status, text: &str| (status, "text/plain; charset=utf-8", text.as_bytes().to_vec());
    let mut lines = request.lines();
    let mut first = lines.next().unwrap_or("").split(' ');
    let (method, target) = (first.next().unwrap_or(""), first.next().unwrap_or("/"));
    let header = |name: &str| request.lines().skip(1).filter_map(|l| l.split_once(':')).find(|(n, _)| n.eq_ignore_ascii_case(name)).map(|(_, v)| v.trim());
    // A name that merely resolves to this computer, or another site loading these files, is refused.
    if ![format!("127.0.0.1:{port}"), format!("localhost:{port}")].iter().any(|h| header("host") == Some(h)) { return refuse("403 Forbidden", "Not available."); }
    if header("sec-fetch-site") == Some("cross-site") && !matches!(header("sec-fetch-dest"), Some("iframe" | "document")) { return refuse("403 Forbidden", "Not available."); }
    if method != "GET" && method != "HEAD" { return refuse("405 Method Not Allowed", "Only pages can be opened here."); }
    let Some(path) = decode(target.split(['?', '#']).next().unwrap_or("/")) else { return refuse("400 Bad Request", "This address is not valid."); };
    let mut path = path.trim_start_matches('/').to_owned();
    if path.is_empty() || path.ends_with('/') { path.push_str("index.html"); }
    // Settings and secrets live in dot files and dot folders (.env, .git).
    if path.split(['/', '\\']).any(|p| p.starts_with('.')) { return refuse("404 Not Found", "There is no page here."); }
    match crate::workspace_files::bytes(root, &path, LIMIT) {
        Ok(body) => ("200 OK", kind(&path), body),
        Err(_) => refuse("404 Not Found", "There is no page here."),
    }
}

fn reply(root: &str, port: u16, stream: TcpStream) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(10)))?;
    stream.set_write_timeout(Some(Duration::from_secs(30)))?;
    let mut request = String::new();
    let mut reader = BufReader::new(stream.try_clone()?.take(16 * 1024));
    while reader.read_line(&mut request)? > 0 && !request.ends_with("\r\n\r\n") {}
    let (status, kind, body) = answer(root, port, &request);
    let mut stream = stream;
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n", body.len())?;
    if !request.starts_with("HEAD ") { stream.write_all(&body)?; }
    stream.flush()
}

fn serve(root: String) -> R<u16> {
    let mut serving = SERVING.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(port) = serving.get(&root) { return Ok(*port); }
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|_| "Could not start the preview.")?;
    let port = listener.local_addr().map_err(|_| "Could not start the preview.")?.port();
    serving.insert(root.clone(), port);
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let root = root.clone();
            std::thread::spawn(move || { let _ = reply(&root, port, stream); });
        }
    });
    Ok(port)
}

/// The address of this project's files. The same project keeps its address until the app closes.
#[tauri::command]
pub fn preview_start(world_id: String, project: String, db: State<Db>) -> R<String> {
    let root = with(&db, |c| crate::workspace_files::folder(c, &world_id, &project))?;
    Ok(format!("http://127.0.0.1:{}/", serve(root)?))
}

/// Opens a page of this computer (never another site) in the owner's browser.
#[tauri::command]
pub fn preview_open_browser(url: String) -> R<()> {
    let local = ["http://127.0.0.1:", "http://localhost:"].iter().any(|start| url.strip_prefix(start).is_some_and(|rest| {
        let port = rest.split('/').next().unwrap_or("");
        port.parse::<u16>().is_ok() && port.bytes().all(|b| b.is_ascii_digit())
    }));
    if !local || url.len() > 2000 || url.chars().any(|c| c.is_control() || c.is_whitespace() || "\"'<>^|".contains(c)) { return Err("Only pages on this computer can be opened.".into()); }
    std::process::Command::new("explorer").arg(url).spawn().map(|_| ()).map_err(|_| "Could not open your browser.".into())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn pages_are_served_from_the_project_only_and_only_to_this_computer() {
        let root = std::env::temp_dir().join(format!("preview-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(root.join("a b")).unwrap();
        std::fs::write(root.join("index.html"), "<h1>Home</h1>").unwrap();
        std::fs::write(root.join("a b/é.css"), "b{}").unwrap();
        std::fs::write(root.join(".env"), "SECRET").unwrap();
        let port = serve(root.canonicalize().unwrap().to_string_lossy().into_owned()).unwrap();
        let get = |path: &str, headers: &str| {
            let mut s = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
            write!(s, "GET {path} HTTP/1.1\r\n{headers}\r\n").unwrap();
            let mut out = String::new();
            s.read_to_string(&mut out).unwrap();
            out
        };
        let host = format!("Host: 127.0.0.1:{port}\r\n");
        assert!(get("/?v=2", &host).ends_with("<h1>Home</h1>"));
        let css = get("/a%20b/%C3%A9.css", &host);
        assert!(css.contains("text/css") && css.ends_with("b{}"));
        for path in ["/.env", "/%2eenv", "/../x", "/..%5cx", "/a b/", "/C:/Windows/win.ini", "/%zz"] {
            let out = get(path, &host);
            assert!(!out.starts_with("HTTP/1.1 200") && !out.contains("SECRET"), "{path}");
        }
        assert!(get("/", "Host: evil.example\r\n").starts_with("HTTP/1.1 403"));
        assert!(get("/index.html", &format!("{host}Sec-Fetch-Site: cross-site\r\nSec-Fetch-Dest: script\r\n")).starts_with("HTTP/1.1 403"));
        assert!(get("/index.html", &format!("{host}Sec-Fetch-Site: cross-site\r\nSec-Fetch-Dest: iframe\r\n")).starts_with("HTTP/1.1 200"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn only_local_pages_open_in_the_browser() {
        for bad in ["https://example.com", "http://localhost:80@example.com/", "http://127.0.0.1:x/", "http://localhost:5173/ \"&calc", "file:///C:/", "http://localhost.evil:80/"] {
            assert!(preview_open_browser(bad.into()).is_err(), "{bad}");
        }
    }
}
