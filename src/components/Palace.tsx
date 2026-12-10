import { useEffect, useRef, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { errorMessage } from "../api";

import { WorldDetails, type World } from "./WorldDetails";

import "./Palace.css";

const worldsPerPage = 8;

export default function Palace() {
  const [worlds, setWorlds] = useState<World[]>([]);
  const [selected, select] = useState<World | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [attempt, retry] = useState(0);

  const [page, setPage] = useState(0);
  const [archived, setArchived] = useState(false);

  const visibleWorlds = worlds.slice(page * worldsPerPage, (page + 1) * worldsPerPage);
  const requestId = useRef(crypto.randomUUID());

  useEffect(() => {
    let active = true;
    setBusy(true);
    setLoaded(false);
    setWorlds([]);
    setError("");
    invoke<World[]>("palace_list_worlds", {archived}).then(rows => {
      if (active) { setWorlds(rows); setLoaded(true); }
    }).catch(e => { if (active) setError(errorMessage(e)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [attempt, archived]);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const world = await invoke<World>("palace_create_world", { id: requestId.current, name, description });
      setWorlds(rows => [...rows.filter(row => row.id !== world.id), world].sort((a,b) => a.name.localeCompare(b.name)));
      select(world);
      requestId.current = crypto.randomUUID();
      setName(""); setDescription("");
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return <section className="page-wrap palace-page">
    <header className="brand"><small>DIRECTOR WORKSPACE</small><h1>AI Company</h1><p>Hire your team, define ownership and direct its work.</p></header>
    {error && <p role="alert">{error}</p>}
    {selected ? <WorldDetails key={selected.id} world={selected} onClose={() => {
      select(null); retry(n => n+1);
    }} onChange={updated => {
      select(updated); setArchived(updated.archived); setPage(0);
    }} /> : <>
      <section className="panel palace-panel"><h2>{archived ? "Archived companies" : "Your companies"}</h2>
        <button className="secondary-btn" onClick={() => { setPage(0); setArchived(!archived); }}>{archived ? "Active companies" : "Archived companies"}</button>
        {busy && <p role="status">Loading…</p>}
        {loaded && !worlds.length && <p>{archived ? "No archived worlds." : "Create a company below."}</p>}
        {!loaded && !busy && <button onClick={() => retry(n => n + 1)}>Retry loading worlds</button>}
        <ul>{visibleWorlds.map(w => <li key={w.id}><button className="secondary-btn" onClick={() => select(w)}>{w.name}</button></li>)}</ul>
        {worlds.length > worldsPerPage && <nav aria-label="World pages">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span> {page + 1} / {Math.ceil(worlds.length / worldsPerPage)} </span>
          <button disabled={(page + 1) * worldsPerPage >= worlds.length} onClick={() => setPage(page + 1)}>Next</button>
        </nav>}

      </section>
      {loaded && !archived && <form className="panel palace-panel" onSubmit={create}><h2>Create a company</h2>
        <fieldset disabled={busy}><label>Company name <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Description <textarea maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <button className="primary-btn" disabled={!name.trim()}>Create company</button></fieldset>
      </form>}
    </>}
  </section>;
}
