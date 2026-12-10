import { useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { errorMessage } from "../api";
import Workforce from "./Workforce";

export interface World {
  id: string;
  name: string;
  description: string;
  created_at: string;
  revision: number;
  archived: boolean;
  accent: string;
  profile: string;
}
interface ProjectLink { id: string; name: string }

export function WorldDetails({world, onClose, onChange}: {
  world: World; onClose: () => void; onChange: (updated: World) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<{assigned: ProjectLink[]; available: ProjectLink[]; history: World[]} | null>(null);
  const [project, setProject] = useState("");
  useEffect(() => {
    let current = true;
    const id = world.id;
    setData(null);
    setProject("");
    setError("");
    Promise.all([
      invoke<ProjectLink[]>("palace_world_projects", {id, available:false}),
      world.archived ? Promise.resolve([]) : invoke<ProjectLink[]>("palace_world_projects", {id, available:true}),
      invoke<World[]>("palace_world_history", {id})
    ]).then(([assigned, available, history]) => {
      if (current) setData({assigned, available, history});
    }).catch(e => { if (current) setError(errorMessage(e)); });
    return () => { current = false; };
  }, [world.id, world.revision, world.archived, reload]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      onChange(await invoke<World>("palace_configure_world", {id:world.id, revision:world.revision, config}));
      setEditing(false);
    });
  }

  function changeAssignment(id: string, attach: boolean) {
    void run(async () => {
      await invoke("palace_assign_project", {id:world.id, project:id, attach});
      setReload(n => n + 1);
    });
  }

  function changeArchive() {
    void run(async () => {
      const updated = await invoke<World>("palace_archive_world", {id:world.id, revision:world.revision, archived:!world.archived});
      onChange(updated);
      setConfirmArchive(false);
    });
  }

  return <article className="panel palace-panel">
    <button className="secondary-btn" disabled={busy} onClick={onClose}>All worlds</button>
    <h2 style={{borderInlineStart:`4px solid ${world.accent}`, paddingInlineStart:12}}>{world.name}</h2>
    <p>{world.description}</p>{world.profile && <p>{world.profile}</p>}
    <small>{world.archived ? "Archived" : "Active"} · Version {world.revision} · Created {world.created_at} UTC</small>
    {error && <p role="alert">{error} <button onClick={() => setReload(n => n+1)}>Refresh details</button></p>}
    {!world.archived && !editing && <p><button className="secondary-btn" disabled={busy} onClick={() => setEditing(true)}>Edit world</button></p>}
    {editing && <form onSubmit={save}><fieldset disabled={busy}><legend>World settings</legend>
      <label>World name <input name="name" defaultValue={world.name} required maxLength={100} /></label>
      <label>Description <textarea name="description" defaultValue={world.description} maxLength={1000} /></label>
      <label>Organisation profile <textarea name="profile" defaultValue={world.profile} maxLength={1000} /></label>
      <label>Gate colour <input type="color" name="accent" defaultValue={world.accent} /></label>
      <button className="primary-btn">Save changes</button>{" "}
      <button type="button" className="secondary-btn" onClick={() => setEditing(false)}>Cancel</button>
    </fieldset></form>}
    <Workforce key={world.id} worldId={world.id} archived={world.archived} accent={world.accent} projects={data?.assigned ?? []}/>
    <h3>Assigned projects</h3>
    {!world.archived&&<form onSubmit={e=>{e.preventDefault();const form=e.currentTarget,name=String(new FormData(form).get("name")??"");void run(async()=>{await invoke("company_create_project",{worldId:world.id,name});form.reset();setReload(n=>n+1)})}}><label>New company project<input name="name" maxLength={120} required/></label><button disabled={busy}>Create project</button></form>}
    {!data && !error && <p role="status">Loading world records…</p>}
    {data && <>
      {data.assigned.length ? <ul>{data.assigned.map(p => <li key={p.id}>{p.name}{" "}
        {!world.archived && <button className="secondary-btn" disabled={busy} aria-label={`Unassign ${p.name}`} onClick={() => changeAssignment(p.id,false)}>Unassign</button>}
      </li>)}</ul> : <p>No projects assigned.</p>}
      {!world.archived && data.available.length > 0 && <p><label>Available project{" "}
        <select value={project} disabled={busy} onChange={e => setProject(e.target.value)}><option value="">Choose a project</option>
          {data.available.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>{" "}
        <button className="secondary-btn" disabled={!project || busy} onClick={() => changeAssignment(project,true)}>Assign project</button></p>}
      <details><summary>Configuration history ({data.history.length})</summary><ol>
        {data.history.map(row => <li key={row.revision}><strong>Version {row.revision} · {row.name}</strong>{" "}
          <small>{row.archived ? "Archived" : "Active"} · {row.created_at} UTC</small>
          <p>{row.description} {row.profile}</p><small>Gate colour {row.accent}</small></li>)}</ol></details>
      {!editing && <p>{world.archived ? <button className="secondary-btn" disabled={busy} onClick={changeArchive}>Restore world</button>
        : confirmArchive ? <>Archiving hides this gate and keeps its {data.assigned.length} project assignments. You can restore it from Archived worlds.{" "}
          <button className="secondary-btn" disabled={busy} onClick={changeArchive}>Confirm archive</button>{" "}
          <button className="secondary-btn" disabled={busy} onClick={() => setConfirmArchive(false)}>Cancel</button></>
        : <button className="secondary-btn" disabled={busy} onClick={() => setConfirmArchive(true)}>Archive world</button>}</p>}
    </>}
  </article>;
}
