import { useEffect, useRef, useState } from "react";
import { archiveMemory, listMemories, saveMemory, type EmployeeContext, type Scope } from "../employeeConnectivity";
import { errorMessage } from "../api";
import { Feedback, ConfirmAction } from "./ConnectivityFeedback";

type Entity = { id: string; name: string };
type Props = EmployeeContext & {
  editable: boolean; employeeName: string; projects: Entity[]; work: Entity[];
};
export function EmployeeMemory({ worldId, employeeId, employeeName, projects, work, editable }: Props) {
  const [scope, setScope] = useState<Scope>("employee");
  const [selected, setSelected] = useState("");
  const [archived, setArchived] = useState(false);
  const [revision, reload] = useState(0);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listMemories>> | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const lock = useRef(false);
  const entities = scope === "project" ? projects : work;
  const entity = entities.find(item => item.id === selected) ?? entities[0];
  const valid = scope === "employee" || Boolean(entity);
  const projectId = scope === "project" ? entity?.id ?? null : null;
  const workId = scope === "work" ? entity?.id ?? null : null;
  const name = scope === "employee" ? employeeName : entity?.name;
  useEffect(() => {
    let live = true;
    setRows(null);
    setError("");
    setConfirm("");
    if (valid) listMemories({ worldId, employeeId, projectId, workId }, scope, archived)
      .then(result => { if (live) setRows(result); })
      .catch(e => { if (live) setError(errorMessage(e)); });
    return () => { live = false; };
  }, [worldId, employeeId, projectId, workId, scope, archived, revision, valid]);

  async function change(action: () => Promise<unknown>, success: string, done?: () => void) {
    if (lock.current || !editable) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      done?.();
      setRows(null);
      setNotice(success);
      reload(n => n + 1);
    } catch (e) { setError(errorMessage(e)); }
    finally { lock.current = false; setBusy(false); }
  }

  return <details className="connect-surface"><summary>Director-curated memory</summary>
    <p>Save context for this employee. New entries are written by you and included when relevant work runs.</p>
    <fieldset disabled={busy} className="connect-form-grid"><legend>Memory collection</legend>
      <label>Scope<select value={scope} onChange={e => {
        setScope(e.target.value as Scope); setSelected(""); setNotice("");
      }}><option value="employee">Employee</option><option value="project">Project</option><option value="work">Assigned work</option></select></label>
      {scope !== "employee" && !!entities.length && <label>{scope === "project" ? "Project" : "Work item"}
        <select value={entity?.id ?? ""} onChange={e => { setSelected(e.target.value); setNotice(""); }}>
          {entities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
      <label>Show<select value={archived ? "archived" : "active"} onChange={e => { setArchived(e.target.value === "archived"); setNotice(""); }}>
        <option value="active">Active entries</option><option value="archived">Archived entries</option>
      </select></label>
    </fieldset>
    <Feedback error={error} notice={notice} retry={()=>reload(n=>n+1)}/>
    {!valid && <p>{scope === "project" ? "Link a project to this company first." : "Assign work to this employee first."}</p>}
    {valid && !rows && !error && <p role="status">Loading memory…</p>}
    {valid && rows && !rows.length && <p>No {archived ? "archived" : "active"} entries for {name}.</p>}
    {valid && rows?.map(m => <details key={m.id}><summary>{m.title} · revision {m.revision}</summary>
      <small>{m.scope} · {name} · {archived ? "Archived" : "Active"} · {new Date(m.updated_at * 1000).toLocaleString()}</small>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.content}</p>
      {editable && !archived && (confirm === m.id ? <ConfirmAction busy={busy} confirm="Confirm archive" cancel="Keep active"
        onConfirm={()=>void change(()=>archiveMemory({worldId,employeeId},m.id),"Memory archived.")} onCancel={()=>setConfirm("")}>
        Archive this memory? It remains in the archive and will no longer be used in new task context.
      </ConfirmAction> : <button disabled={busy} onClick={() => setConfirm(m.id)}>Archive memory</button>)}
    </details>)}
    {editable && valid && !archived && <form key={scope + (entity?.id ?? "")} onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const title = String(data.get("title") ?? "").trim();
      const content = String(data.get("content") ?? "").trim();
      if (!title || !content) { setError("Enter a title and content."); return; }
      void change(() => saveMemory({ worldId, employeeId, projectId, workId }, scope, title, content), "Memory saved.", () => form.reset());
    }}><fieldset disabled={busy || !rows}><legend>Add memory for {name}</legend>
      <label>Title<input name="title" required maxLength={80}/></label>
      <label>Content<textarea name="content" required maxLength={16000}/></label>
      <button>{busy ? "Saving…" : "Save new memory"}</button>
    </fieldset></form>}
  </details>;
}
