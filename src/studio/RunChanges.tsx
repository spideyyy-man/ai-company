import {useEffect, useState} from "react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import "./RunChanges.css";

export type FileChange = {path: string; kind: "added" | "modified" | "deleted"; added: number | null; removed: number | null};
type Changes = {files: FileChange[]; undone: boolean; note: string | null};
const letter = {added: "A", modified: "M", deleted: "D"};

/** What one run changed in the project folder, and the way back. */
export function RunChanges({worldId, executionId, onOpen, onRestored}: {worldId: string; executionId: string; onOpen?: (path: string) => void; onRestored?: () => void}) {
  const [data, setData] = useState<Changes | null>(null), [error, fail] = useState(""), [message, say] = useState(""), [busy, setBusy] = useState(false);
  const load = () => ipc<Changes>("run_changes", {worldId, executionId});
  useEffect(() => {
    let live = true;
    setData(null); fail(""); say("");
    load().then(d => {if (live) setData(d)}, e => {if (live) fail(errorMessage(e))});
    return () => {live = false};
  }, [worldId, executionId]);
  async function move(redo: boolean, paths: string[]) {
    if (busy) return;
    setBusy(true); fail(""); say("");
    try {
      const {restored, kept} = await ipc<{restored: string[]; kept: string[]}>("run_undo", {worldId, executionId, redo, paths});
      const files = (n: number) => n + (n === 1 ? " file" : " files");
      say((restored.length ? files(restored.length) + (redo ? " put back." : " undone.") : kept.length ? "" : "Nothing left to " + (redo ? "put back." : "undo.")) +
        (kept.length ? " Left alone: " + kept.join(", ") + ". Edited since, open in another program, or not made by this run." : ""));
      onRestored?.();
      setData(await load());
    } catch (e) {fail(errorMessage(e))}
    finally {setBusy(false)}
  }
  if (error && !data) return <p role="alert">{error}</p>;
  if (!data) return <p role="status" className="run-changes-note">Looking at the changes…</p>;
  const about = data.note && <p className="run-changes-note">{data.note}</p>;
  if (!data.files.length) return about || <p className="run-changes-note">No files were changed.</p>;
  const sum = (k: "added" | "removed") => data.files.reduce((n, f) => n + (f[k] ?? 0), 0);
  return <section className="run-changes" aria-label="Changed files">
    <header><strong>{data.files.length} {data.files.length === 1 ? "file" : "files"} changed</strong>
      <span className="run-added">+{sum("added")}</span><span className="run-removed">−{sum("removed")}</span>
      <button type="button" disabled={busy} onClick={() => void move(data.undone, [])}>{data.undone ? "Put all back" : "Undo all"}</button></header>
    <ul>{data.files.map(f => <li key={f.path}>
      <button type="button" className="run-file" disabled={!onOpen} title={f.path} onClick={() => onOpen?.(f.path)}>
        <span data-kind={f.kind} aria-label={f.kind}>{letter[f.kind]}</span><span className="run-path">{f.path}</span>
        {f.added !== null ? <small><span className="run-added">+{f.added}</span> <span className="run-removed">−{f.removed}</span></small> : <small>not text</small>}</button>
      {!data.undone && <button type="button" className="run-undo-one" disabled={busy} aria-label={"Undo " + f.path} onClick={() => void move(false, [f.path])}>Undo</button>}
    </li>)}</ul>
    {about}
    {data.undone && !message && <p className="run-changes-note">These changes were undone.</p>}
    {message && <p role="status" className="run-changes-note">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
