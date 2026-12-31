import {useEffect, useRef, useState} from "react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {matches} from "./project";

export type Command = {name: string; keys?: string; run: () => void};

/** One box for every action and every file. */
export function Palette({worldId, project, commands, onFile, onClose}: {worldId: string; project?: string; commands: Command[]; onFile: (path: string) => void; onClose: () => void}) {
  const box = useRef<HTMLDialogElement>(null), list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState(""), [files, setFiles] = useState<string[]>([]), [at, setAt] = useState(0), [error, fail] = useState("");
  useEffect(() => {box.current?.showModal()}, []);
  useEffect(() => {
    let live = true;
    if (project) ipc<string[]>("project_file_list", {worldId, project}).then(f => {if (live) setFiles(f)}, e => {if (live) fail(errorMessage(e))});
    return () => {live = false};
  }, [worldId, project]);
  const rows = [...matches(text, commands, c => c.name, 12).map(c => ({key: "c" + c.name, name: c.name, hint: c.keys ?? "", go: c.run})),
    ...matches(text, files, f => f, 40).map(f => ({key: "f" + f, name: f, hint: "file", go: () => onFile(f)}))];
  const chosen = Math.min(at, rows.length - 1);
  useEffect(() => {list.current?.children[chosen]?.scrollIntoView({block: "nearest"})}, [chosen]);
  const go = (row?: typeof rows[number]) => {if (row) {onClose(); row.go()}};
  return <dialog ref={box} className="studio-palette" aria-label="Find a file or action" onClose={onClose} onClick={e => {if (e.target === box.current) onClose()}}>
    <input autoFocus role="combobox" aria-expanded aria-controls="palette-rows" aria-activedescendant={rows.length ? "palette-" + chosen : undefined} aria-label="File or action" placeholder="Type a file name or what you want to do" value={text}
      onChange={e => {setText(e.target.value); setAt(0)}}
      onKeyDown={e => {
        if (e.key === "ArrowDown") {e.preventDefault(); setAt(Math.min(chosen + 1, rows.length - 1))}
        else if (e.key === "ArrowUp") {e.preventDefault(); setAt(Math.max(chosen - 1, 0))}
        else if (e.key === "Enter") {e.preventDefault(); go(rows[chosen])}
      }}/>
    {error && <p role="alert">{error}</p>}
    <ul ref={list} id="palette-rows" role="listbox" aria-label="Results">{rows.map((r, i) => <li key={r.key} id={"palette-" + i} role="option" aria-selected={i === chosen} onMouseMove={() => setAt(i)} onClick={() => go(r)}><span>{r.name}</span><small>{r.hint}</small></li>)}</ul>
    {!rows.length && <p className="studio-empty">Nothing matches.</p>}
  </dialog>;
}
