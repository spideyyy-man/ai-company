import {useEffect, useRef, useState} from "react";
import {ChevronDown, ChevronRight, File, FilePlus, Folder, FolderOpen, FolderPlus, RefreshCw} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {fileName} from "./project";

type Entry = {name: string; kind: "folder" | "file"};
type Place = {worldId: string; project: string; version: number; active?: string; onOpen: (path: string, line?: number) => void};

function Branch({path, open, ...place}: Place & {path: string; open: boolean}) {
  const {worldId, project, version, active, onOpen} = place;
  const [entries, setEntries] = useState<Entry[] | null>(null), [error, fail] = useState(""), [opened, setOpened] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    ipc<Entry[]>("palace_project_files", {worldId, project, path}).then(e => {if (live) {setEntries(e); fail("")}}, e => {if (live) fail(errorMessage(e))});
    return () => {live = false};
  }, [worldId, project, path, version, open]);
  if (!open) return null;
  if (error) return <p role="alert">{error}</p>;
  if (!entries) return <p role="status" className="studio-empty">Loading…</p>;
  if (!entries.length) return <p className="studio-empty">{path ? "Empty" : "Nothing here yet. Give work on the right, or add a file."}</p>;
  return <ul>{entries.map(e => {
    const at = path ? path + "/" + e.name : e.name, wide = opened.includes(e.name);
    return <li key={e.kind + e.name}>{e.kind === "folder"
      ? <><button type="button" aria-expanded={wide} onClick={() => setOpened(list => wide ? list.filter(n => n !== e.name) : [...list, e.name])}>{wide ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}{wide ? <FolderOpen size={14}/> : <Folder size={14}/>}<span>{e.name}</span></button>
        <Branch {...place} path={at} open={wide}/></>
      : <button type="button" className="studio-file" aria-current={active === at ? "true" : undefined} onClick={() => onOpen(at)}><File size={14}/><span>{e.name}</span></button>}</li>;
  })}</ul>;
}

/** The project's folder, and a search through everything in it. */
export function Files({searching, onSearching, onChanged, readOnly, ...place}: Place & {searching: boolean; onSearching: (on: boolean) => void; onChanged: () => void; readOnly: boolean}) {
  const {worldId, project, onOpen} = place;
  const [adding, setAdding] = useState<"file" | "folder" | null>(null), [name, setName] = useState(""), [error, fail] = useState("");
  const [text, setText] = useState(""), [found, setFound] = useState<[string, number, string][] | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {if (searching) field.current?.focus()}, [searching]);
  useEffect(() => {
    if (!searching || !text.trim()) {setFound(null); return}
    let live = true;
    const wait = setTimeout(() => ipc<[string, number, string][]>("project_search", {worldId, project, text}).then(r => {if (live) {setFound(r); fail("")}}, e => {if (live) fail(errorMessage(e))}), 250);
    return () => {live = false; clearTimeout(wait)};
  }, [text, searching, worldId, project, place.version]);
  async function add() {
    const path = name.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    if (!path || !adding) return;
    try {
      await ipc("palace_create_project_entry", {worldId, project, path, folder: adding === "folder"});
      setAdding(null); setName(""); fail(""); onChanged();
      if (adding === "file") onOpen(path);
    } catch (e) {fail(errorMessage(e))}
  }
  const start = (kind: "file" | "folder") => {setAdding(kind); setName(""); fail("")};
  const groups = found && [...new Set(found.map(([p]) => p))];
  return <aside className="studio-files" aria-label="Project files">
    <div className="studio-tabs-small">
      <button type="button" aria-pressed={!searching} onClick={() => onSearching(false)}>Files</button>
      <button type="button" aria-pressed={searching} onClick={() => onSearching(true)}>Search</button>
      {!searching && <span>{!readOnly && <><button type="button" aria-label="New file" title="New file" onClick={() => start("file")}><FilePlus size={15}/></button>
        <button type="button" aria-label="New folder" title="New folder" onClick={() => start("folder")}><FolderPlus size={15}/></button></>}
        <button type="button" aria-label="Refresh files" title="Refresh" onClick={onChanged}><RefreshCw size={14}/></button></span>}
    </div>
    {adding && <form onSubmit={e => {e.preventDefault(); void add()}} onKeyDown={e => {if (e.key === "Escape") setAdding(null)}}>
      <input autoFocus aria-label={"Name of the new " + adding} placeholder={adding === "file" ? "notes.md or src/app.js" : "images"} value={name} onChange={e => setName(e.target.value)}/><button>Add</button></form>}
    {error && <p role="alert">{error}</p>}
    {searching ? <>
      <input ref={field} type="search" aria-label="Search in this project" placeholder="Find text in every file" value={text} onChange={e => setText(e.target.value)}/>
      <div className="studio-tree">{groups && (groups.length ? groups.map(path => <section key={path}><h6 title={path}>{fileName(path)} <small>{path}</small></h6>
        <ul>{found.filter(([p]) => p === path).map(([, line, words]) => <li key={line}><button type="button" onClick={() => onOpen(path, line)}><small>{line}</small><span>{words.trim()}</span></button></li>)}</ul></section>)
        : <p className="studio-empty">No file contains “{text.trim()}”.</p>)}</div></>
      : <div className="studio-tree"><Branch {...place} path="" open/></div>}
  </aside>;
}
