import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from "react";
import {FolderOpen, FolderSearch, PanelRight, Play, Plus, Search, SquareTerminal, X} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {autoRuns} from "../autoWork";
import {useCompanyGuard} from "../components/CompanyControls";
import {FileDiff, FileEditor} from "./Editor";
import {Files} from "./Files";
import {Palette, type Command} from "./Palette";
import {Preview} from "./Preview";
import {Team, type TeamProps} from "./Team";
import {Terminal} from "./Terminal";
import {studio, type StudioRequest} from "./open";
import {fileName, runPlan, shortFolder} from "./project";
import "./studio.css";

type Project = {id: string; name: string; folder?: string | null};
type Shared = Omit<TeamProps, "project" | "visible" | "hidden" | "onDiff" | "onRestored" | "onShow">;
type Tab = {key: string; kind: "file"; path: string; line?: number; ask: number} | {key: string; kind: "diff"; path: string; execution: string} | {key: "preview"; kind: "preview"};
const lastKey = (worldId: string) => "ai-company.studio-project." + worldId;
const remembered = (worldId: string) => {try {return localStorage.getItem(lastKey(worldId))} catch {return null}};

/** One project: its files, what is open, its terminals and its team. Stays alive while another project is on screen. */
function Bench({project, shown, request, shared, actions, onMade}: {project: Project; shown: boolean; request: StudioRequest | null; shared: Shared; actions: Command[]; onMade: () => void}) {
  const {worldId, archived} = shared;
  const [folder, setFolder] = useState(""), [problem, report] = useState("");
  const [tabs, setTabs] = useState<Tab[]>([]), [current, setCurrent] = useState(""), [dirty, setDirty] = useState<string[]>([]);
  const [version, setVersion] = useState(0), [pages, setPages] = useState(0), [url, setUrl] = useState("");
  const [terminals, setTerminals] = useState<{id: number; command?: string; done?: boolean}[]>([]), [terminal, setTerminal] = useState(0), [dock, setDock] = useState(false);
  const [searching, setSearching] = useState(false), [palette, setPalette] = useState(false), [team, setTeam] = useState(true);
  const count = useRef(0), root = useRef<HTMLDivElement>(null);
  const changed = useCallback(() => setVersion(n => n + 1), []);
  const rebuilt = useCallback(() => {setVersion(n => n + 1); setPages(n => n + 1)}, []);
  useCompanyGuard(dirty.length > 0, false);

  useEffect(() => {
    let live = true;
    if (archived) {report("This company is archived. Restore it in Company settings to open its projects."); return}
    ipc<string>("company_work_folder", {worldId, project: project.id}).then(path => {if (!live) return; setFolder(shortFolder(path)); report(""); if (!project.folder) onMade()}, e => {if (live) report(errorMessage(e))});
    return () => {live = false};
    // A drive that was away is looked for again when the window comes back.
  }, [worldId, project.id, project.folder, archived, folder ? 0 : version]);

  // The files follow the team while they work, and everything reloads once they are done.
  const working = useSyncExternalStore(autoRuns.subscribe, autoRuns.list).some(r => r.worldId === worldId && r.project === project.id && r.state === "working");
  const was = useRef(working);
  useEffect(() => {
    if (was.current && !working) rebuilt();
    was.current = working;
    if (!working || !shown) return;
    const timer = setInterval(changed, 4000);
    return () => clearInterval(timer);
  }, [working, shown]);
  useEffect(() => {if (!shown) return; window.addEventListener("focus", changed); return () => window.removeEventListener("focus", changed)}, [shown]);

  function show(tab: Tab) {setTabs(list => list.some(t => t.key === tab.key) ? list.map(t => t.key === tab.key ? tab : t) : [...list, tab]); setCurrent(tab.key)}
  const openFile = (path: string, line?: number) => show({key: "f" + path, kind: "file", path, line, ask: ++count.current});
  const openDiff = (execution: string, path: string) => show({key: "d" + execution + path, kind: "diff", execution, path});
  const openPage = (address: string) => {setUrl(address); show({key: "preview", kind: "preview"})};
  function close(tab: Tab) {
    if (tab.kind === "file" && dirty.includes(tab.path) && !confirm("Close " + fileName(tab.path) + " without saving your changes?")) return;
    const at = tabs.findIndex(t => t.key === tab.key), rest = tabs.filter(t => t.key !== tab.key);
    setTabs(rest);
    if (current === tab.key) setCurrent(rest[Math.min(at, rest.length - 1)]?.key ?? "");
  }
  function newTerminal(command?: string) {const id = ++count.current; setTerminals(list => [...list, {id, command}]); setTerminal(id); setDock(true)}
  function endTerminal(id: number) {
    setTerminals(list => {const rest = list.filter(t => t.id !== id); setTerminal(now => now === id ? rest.at(-1)?.id ?? 0 : now); if (!rest.length) setDock(false); return rest});
  }
  const toggleDock = () => {if (terminals.length) setDock(on => !on); else newTerminal()};
  async function runIt() {
    report("");
    try {
      const names = (await ipc<{name: string}[]>("palace_project_files", {worldId, project: project.id, path: ""})).map(e => e.name);
      const manifest = names.includes("package.json") ? (await ipc<{text: string}>("palace_project_file", {worldId, project: project.id, path: "package.json"})).text : null;
      const plan = runPlan(manifest, names);
      if (!plan) {report("There is nothing to run yet. A web page (index.html) or a package.json with a “dev” or “start” script can be run."); return}
      if ("page" in plan) {openPage(await ipc<string>("preview_start", {worldId, project: project.id}) + (/^index\.html$/i.test(plan.page) ? "" : encodeURIComponent(plan.page))); return}
      const running = terminals.find(t => t.command && !t.done);
      if (running && url) {setTerminal(running.id); openPage(url); return}
      if (running) {setTerminal(running.id); setDock(true); return}
      openPage("");
      setTerminals(list => list.filter(t => !t.command));
      newTerminal(plan.command);
    } catch (e) {report(errorMessage(e))}
  }
  useEffect(() => {
    if (!request || !folder) return;
    if (request.path) {if (request.execution) openDiff(request.execution, request.path); else openFile(request.path)}
    studio.done();
  }, [request, folder]);

  const commands: Command[] = [
    {name: "Run and preview this project", run: () => void runIt()},
    {name: "Give work to the team", run: () => {setTeam(true); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".studio-team textarea")?.focus())}},
    {name: "New terminal", keys: "Ctrl `", run: () => newTerminal()},
    {name: "Search in every file", keys: "Ctrl Shift F", run: () => setSearching(true)},
    {name: "Show the folder in Windows", run: () => void ipc("show_project_folder", {worldId, project: project.id}).catch(e => report(errorMessage(e)))},
    {name: "Show or hide the team", run: () => setTeam(on => !on)}, ...actions];
  const keys = useRef((_e: KeyboardEvent) => {});
  keys.current = e => {
    if (!e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const key = e.key.toLowerCase();
    if ((key === "p" || key === "k") && !e.shiftKey) setPalette(true);
    else if (key === "f" && e.shiftKey) setSearching(true);
    else if (e.code === "Backquote") toggleDock();
    // Without a focused editor this would open the browser's own save dialog.
    else if (key !== "s") return;
    e.preventDefault();
  };
  useEffect(() => {if (!shown) return; const on = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on)}, [shown]);

  const active = tabs.find(t => t.key === current);
  return <div ref={root} className="studio-bench" hidden={!shown} data-team={team || undefined}>
    <div className="studio-actions" role="toolbar" aria-label="Project actions">
      <button type="button" className="primary-btn" disabled={!folder} onClick={() => void runIt()}><Play size={14}/> Run</button>
      <button type="button" onClick={() => setPalette(true)} title="Ctrl P"><Search size={14}/> Find</button>
      <button type="button" aria-pressed={dock} disabled={!folder || archived} onClick={toggleDock} title="Ctrl `"><SquareTerminal size={14}/> Terminal</button>
      <button type="button" aria-pressed={team} onClick={() => setTeam(on => !on)}><PanelRight size={14}/> Team</button>
      <button type="button" className="studio-folder" disabled={!folder} title={"Open " + folder} onClick={() => void ipc("show_project_folder", {worldId, project: project.id}).catch(e => report(errorMessage(e)))}>{folder}</button>
    </div>
    {folder ? <Files worldId={worldId} project={project.id} version={version} active={active?.kind === "file" ? active.path : undefined} onOpen={openFile} searching={searching} onSearching={setSearching} onChanged={changed} readOnly={archived}/> : <aside className="studio-files"/>}
    <main className="studio-main" data-dock={dock || undefined}>
      {problem && <p role="alert" className="studio-note">{problem} <button type="button" onClick={() => report("")}>OK</button></p>}
      {!!tabs.length && <div className="studio-tabs" role="tablist" aria-label="Open files">{tabs.map(t => {
        const name = t.kind === "preview" ? "Preview" : fileName(t.path);
        return <span key={t.key} data-active={t.key === current || undefined}><button type="button" role="tab" aria-selected={t.key === current} title={t.kind === "preview" ? url : t.path} onClick={() => setCurrent(t.key)} onAuxClick={e => {if (e.button === 1) close(t)}}>{name}{t.kind === "diff" && <small> changes</small>}{t.kind === "file" && dirty.includes(t.path) && <span aria-label="not saved"> ●</span>}</button>
          <button type="button" aria-label={"Close " + name} onClick={() => close(t)}><X size={13}/></button></span>})}</div>}
      <div className="studio-stage">
        {tabs.map(t => t.kind === "file" ? <FileEditor key={t.key} worldId={worldId} project={project.id} path={t.path} line={t.line} ask={t.ask} visible={shown && t.key === current} version={version} readOnly={archived} onSaved={rebuilt}
            onDirty={(path, on) => setDirty(list => on ? [...list.filter(p => p !== path), path] : list.filter(p => p !== path))}/>
          : t.kind === "diff" ? <FileDiff key={t.key} worldId={worldId} execution={t.execution} path={t.path} visible={t.key === current} onEdit={() => openFile(t.path)}/>
          : <Preview key={t.key} url={url} starting={terminals.some(t => t.command && !t.done)} version={pages} visible={t.key === current} onUrl={setUrl}/>)}
        {!tabs.length && <div className="studio-start"><h4>{project.name}</h4>
          {archived ? <p>This company is archived.</p> : <p>Tell the team what you want on the right. Their changes appear here and can be undone (this needs Git on this computer).</p>}
          <div><button type="button" disabled={!folder} onClick={() => void runIt()}><Play size={16}/> Run and see it</button><button type="button" onClick={() => setPalette(true)}><Search size={16}/> Open a file <kbd>Ctrl P</kbd></button>
            {!archived && <button type="button" disabled={!folder} onClick={toggleDock}><SquareTerminal size={16}/> Terminal <kbd>Ctrl `</kbd></button>}</div></div>}
      </div>
      <section className="studio-dock" aria-label="Terminals" hidden={!dock}>
        <header>{terminals.map((t, i) => <span key={t.id} data-active={t.id === terminal || undefined}><button type="button" aria-pressed={t.id === terminal} onClick={() => setTerminal(t.id)}>{t.command ? "Run" : "Terminal " + (i + 1)}</button><button type="button" aria-label={"End " + (t.command ? "run" : "terminal " + (i + 1))} onClick={() => endTerminal(t.id)}><X size={13}/></button></span>)}
          <button type="button" aria-label="New terminal" onClick={() => newTerminal()}><Plus size={14}/></button><button type="button" className="studio-dock-hide" onClick={() => setDock(false)}>Hide</button></header>
        {terminals.map(t => <Terminal key={t.id} worldId={worldId} project={project.id} command={t.command} visible={shown && dock && t.id === terminal} onAddress={openPage} onIdle={() => setTerminals(list => list.map(x => x.id === t.id ? {...x, done: true} : x))} onEnd={() => endTerminal(t.id)}/>)}
      </section>
    </main>
    <Team {...shared} visible={shown && team} hidden={!team} project={project} onDiff={openDiff} onRestored={rebuilt} onShow={() => void runIt()}/>
    {palette && <Palette worldId={worldId} project={folder ? project.id : undefined} commands={commands} onFile={openFile} onClose={() => setPalette(false)}/>}
  </div>;
}

/** The working view of a company: open a project, give work, see it, change it. */
export default function Studio({projects, shown, onProjectsChanged, actions, ...shared}: Shared & {projects: Project[]; shown: boolean; onProjectsChanged: () => void; actions: Command[]}) {
  const {worldId, archived} = shared;
  const request = useSyncExternalStore(studio.subscribe, studio.current);
  const [chosen, choose] = useState(() => remembered(worldId) ?? ""), [visited, visit] = useState<string[]>([]);
  const [naming, setNaming] = useState(false), [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, fail] = useState("");
  // A project made a moment ago is not in the list yet; the one on screen stays until it is.
  const current = projects.find(p => p.id === chosen) ?? projects.find(p => p.id === visited.at(-1)) ?? projects[0];
  useEffect(() => {if (request && projects.some(p => p.id === request.project)) choose(request.project)}, [request, projects]);
  useEffect(() => {
    if (!current) return;
    visit(list => list.includes(current.id) ? list : [...list, current.id]);
    try {localStorage.setItem(lastKey(worldId), current.id)} catch {/* the first project opens next time */}
  }, [current?.id]);
  async function add(task: () => Promise<string | null>) {
    setBusy(true); fail("");
    try {const id = await task(); if (id) {onProjectsChanged(); choose(id); setNaming(false); setName("")}}
    catch (e) {fail(errorMessage(e))}
    finally {setBusy(false)}
  }
  const openFolder = () => void add(async () => {
    const path = await ipc<string | null>("choose_folder");
    if (!path) return null;
    const known = projects.find(p => p.folder && shortFolder(p.folder).toLowerCase() === path.toLowerCase());
    if (known) return known.id;
    const id = await ipc<string>("company_create_project", {worldId, name: path.split(/[\\/]/).filter(Boolean).pop()!.slice(0, 120)});
    try {await ipc("palace_set_project_folder", {worldId, project: id, folder: path})}
    catch (e) {await ipc("palace_assign_project", {id: worldId, project: id, attach: false}).catch(() => {}); throw e}
    return id;
  });
  const create = () => void add(() => ipc<string>("company_create_project", {worldId, name: name.trim()}));
  const nameForm = <form className="studio-new" onSubmit={e => {e.preventDefault(); if (name.trim()) create()}} onKeyDown={e => {if (e.key === "Escape") setNaming(false)}}>
    <input autoFocus required maxLength={120} aria-label="Name of the new project" placeholder="My website" value={name} onChange={e => setName(e.target.value)}/><button className="primary-btn" disabled={busy || !name.trim()}>Create</button>
    {!!projects.length && <button type="button" onClick={() => setNaming(false)}>Cancel</button>}</form>;
  return <section className="studio" aria-label="Studio" hidden={!shown}>
    {!!projects.length && <header className="studio-bar">{naming ? nameForm : <>
      <select aria-label="Project" value={current?.id} onChange={e => choose(e.target.value)}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      {!archived && <><button type="button" disabled={busy} onClick={openFolder} title="Work on a folder you already have"><FolderSearch size={15}/> Open folder</button><button type="button" aria-label="New project" title="New project" onClick={() => setNaming(true)}><Plus size={15}/></button></>}</>}</header>}
    {error && <p role="alert" className="studio-error">{error} <button type="button" onClick={() => fail("")}>OK</button></p>}
    {!projects.length && <div className="studio-welcome"><h3>What are you working on?</h3>{archived ? <p>This company has no projects.</p> : <>
      <button type="button" className="studio-choice" disabled={busy} onClick={openFolder}><FolderOpen size={26}/><strong>Open a folder</strong><span>Work on something you already have on this computer.</span></button>
      <div className="studio-choice"><Plus size={26}/><strong>Start something new</strong><span>A folder with this name is made in “AI Company” in your user folder.</span>{nameForm}</div></>}</div>}
    {projects.filter(p => visited.includes(p.id)).map(p => <Bench key={p.id + (p.folder ?? "")} project={p} shown={shown && p.id === current?.id} request={request?.project === p.id && p.id === current?.id ? request : null} shared={shared} actions={actions} onMade={onProjectsChanged}/>)}
  </section>;
}
