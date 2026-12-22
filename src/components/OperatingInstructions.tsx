import { useEffect, useState, type FormEvent } from "react";
import { ipc } from "../connectIpc";
import { errorMessage } from "../api";
import { importSkills, skillLimit } from "./skillImport";
import { LibrarySkills } from "./LibrarySkills";

type Value = { instructions: string; skillText: string; revision: number };
type Scope = { worldId: string; departmentId?: string; archived?: boolean };

export function OperatingInstructions(props: Scope) {
  // A pending read or save from a previous scope must never populate this draft.
  return <Editor key={JSON.stringify([props.worldId, props.departmentId, props.archived])} {...props} />;
}

function Editor({ worldId, departmentId = "", archived = false }: Scope) {
  const [value, setValue] = useState<Value | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (archived) return;
    let live = true;
    ipc<Value>("get_instructions", { worldId, departmentId })
      .then(v => { if (live) setValue(v); })
      .catch(e => { if (live) setError(errorMessage(e)); });
    return () => { live = false; };
  }, [worldId, departmentId, archived, reload]);

  function edit(next: Value) {
    setValue(next);
    setNotice("");
    setError("");
  }

  async function load(input: HTMLInputElement, folder: boolean) {
    if (!value || busy || archived || !input.files?.length) return;
    setBusy(true);
    setNotice("Reading skill text…");
    setError("");
    try {
      const { text, count, skipped } = await importSkills(input.files, folder, value.skillText);
      setValue({ ...value, skillText: text });
      setNotice(`Added ${count} skill file${count === 1 ? "" : "s"} to the draft. ${skipped ? skipped + " other files skipped. " : ""}Review before saving.`);
    } catch (e) {
      setNotice("");
      setError(errorMessage(e));
    } finally {
      input.value = "";
      setBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!value || busy || archived) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await ipc("save_instructions", { worldId, departmentId, value });
      setValue({ ...value, revision: value.revision + 1 });
      setNotice("Instructions saved.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return <details>
    <summary>{departmentId ? "Department instructions and skills" : "Company instructions and skills"}</summary>
    <p>Saved text goes into employee and director prompts. Review it for secrets and unsafe instructions. Existing permissions still apply.</p>
    {archived && <p>Restore the company to manage instructions.</p>}
    {error && <p role="alert">{error} <button type="button" disabled={busy} onClick={() => {
      setValue(null);
      setError("");
      setNotice("");
      setReload(n => n + 1);
    }}>Reload saved version</button></p>}
    {value && <form onSubmit={save}>
      <label>Operating instructions<textarea maxLength={8000} rows={5} value={value.instructions}
        onChange={e => edit({ ...value, instructions: e.target.value })} disabled={busy || archived} /></label>
      <p>Paste text or append .md or .txt files. A folder imports only SKILL.md at its root and one level below. Select up to 16 skills (64 KiB total). No scripts run or files stay linked.</p>
      <label>Choose skill files<input type="file" multiple accept=".md,.txt" aria-label="Choose skill files"
        disabled={busy || archived} onChange={e => void load(e.currentTarget, false)} /></label>
      <label>Choose skill folder<input type="file" {...{ webkitdirectory: "" }} aria-label="Choose skill folder"
        disabled={busy || archived} onChange={e => void load(e.currentTarget, true)} /></label>
      {notice && <p role="status">{notice}</p>}
      <label>Supplied skill instructions<textarea maxLength={skillLimit} rows={6} value={value.skillText}
        onChange={e => edit({ ...value, skillText: e.target.value })} disabled={busy || archived} /></label>
      <p>{value.skillText.length} / 16,000 characters</p>
      <button type="submit" disabled={busy || archived}>Save instructions</button>
    </form>}
    {!archived && <LibrarySkills worldId={worldId} departmentId={departmentId} />}
  </details>;
}
