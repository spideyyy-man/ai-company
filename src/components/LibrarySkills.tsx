import { useEffect, useId, useMemo, useState } from "react";
import { ipc } from "../connectIpc";
import { errorMessage } from "../api";

export type LibrarySkill = { name: string; description: string };
const maxChosen = 24, shown = 40;

/** Picks skills from the device's Claude skill library for a company (departmentId "") or one department. */
export function LibrarySkills({ worldId, departmentId = "" }: { worldId: string; departmentId?: string }) {
  const [library, setLibrary] = useState<LibrarySkill[] | null>(null);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const searchId = useId();

  useEffect(() => {
    let live = true;
    Promise.all([ipc<LibrarySkill[]>("device_skill_library"), ipc<string[]>("department_device_skills", { worldId, departmentId })])
      .then(([all, picked]) => { if (live) { setLibrary(all); setChosen(picked); } })
      .catch(e => { if (live) setError(errorMessage(e)); });
    return () => { live = false; };
  }, [worldId, departmentId]);

  const matches = useMemo(() => {
    if (!library || !chosen) return [];
    const q = query.trim().toLowerCase();
    const found = library.filter(s => !chosen.includes(s.name) && (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)));
    return [...library.filter(s => chosen.includes(s.name)), ...found.slice(0, shown)];
  }, [library, chosen, query]);

  function toggle(name: string) {
    if (!chosen) return;
    setNotice("");
    setError("");
    setChosen(chosen.includes(name) ? chosen.filter(n => n !== name) : [...chosen, name]);
  }

  async function save() {
    if (!chosen || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await ipc("set_department_device_skills", { worldId, departmentId, skills: chosen });
      setNotice("Skills saved. Claude Code runs use them from the next run.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return <fieldset className="library-skills">
    <legend>Skills from your library</legend>
    <p>{departmentId ? "Employees in this department" : "Every employee in this company"} can use these skills, scripts and references included, in Claude Code runs. Each run gets its own copy, outside the project folder. Codex runs do not use them.</p>
    {error && <p role="alert">{error}</p>}
    {!error && (library === null || chosen === null) && <p role="status">Loading your skill library…</p>}
    {library && chosen && (library.length === 0
      ? <p>No skills found in your Claude skill library (.claude\skills in your user folder).</p>
      : <>
        <label htmlFor={searchId}>Search {library.length} skills</label>
        <input id={searchId} type="search" value={query} onChange={e => setQuery(e.target.value)} disabled={busy} />
        <ul>{matches.map(s => <li key={s.name}><label>
          <input type="checkbox" checked={chosen.includes(s.name)} onChange={() => toggle(s.name)}
            disabled={busy || (!chosen.includes(s.name) && chosen.length >= maxChosen)} />
          <strong>{s.name}</strong>{s.description && <> · {s.description}</>}
        </label></li>)}</ul>
        {matches.length === 0 && <p>No skills match “{query}”.</p>}
        <p>{chosen.length} of {maxChosen} chosen</p>
        {notice && <p role="status">{notice}</p>}
        <button type="button" onClick={() => void save()} disabled={busy}>Save skills</button>
      </>)}
  </fieldset>;
}
