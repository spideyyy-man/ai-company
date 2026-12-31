import {useEffect, useRef, useState} from "react";
import {basicSetup} from "codemirror";
import {Compartment, EditorState, type Extension} from "@codemirror/state";
import {EditorView, keymap} from "@codemirror/view";
import {LanguageDescription} from "@codemirror/language";
import {languages} from "@codemirror/language-data";
import {oneDark} from "@codemirror/theme-one-dark";
import {unifiedMergeView} from "@codemirror/merge";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {fileName} from "./project";

type FileContent = {name: string; text: string; truncated: boolean; size: number; editable: boolean};
const look: Extension = [oneDark, EditorView.theme({"&": {height: "100%", fontSize: "13px"}, ".cm-scroller": {fontFamily: "var(--mono)"}})];

/** Line endings are kept exactly, so saving changes only what was typed. */
const endings = (text: string) => {const ending = text.includes("\r\n") ? "\r\n" : "\n"; return [EditorState.lineSeparator.of(ending), EditorView.clipboardInputFilter.of(t => t.replace(/\r\n?|\n/g, ending))]};

/** Colours arrive after the text, so opening a file never waits for them. */
function colour(view: EditorView, slot: Compartment, name: string) {
  void LanguageDescription.matchFilename(languages, name)?.load().then(l => {if (view.dom.isConnected) view.dispatch({effects: slot.reconfigure(l)})}).catch(() => {/* plain text still works */});
}

type Props = {worldId: string; project: string; path: string; line?: number; ask: number; visible: boolean; version: number; readOnly: boolean; onDirty: (path: string, dirty: boolean) => void; onSaved: () => void};

/** One open file. Saving never overwrites a change someone else made since it was opened. */
export function FileEditor({worldId, project, path, line, ask, visible, version, readOnly, onDirty, onSaved}: Props) {
  const host = useRef<HTMLDivElement>(null), view = useRef<EditorView | null>(null), base = useRef(""), lines = useRef(new Compartment()), went = useRef(0);
  const [error, fail] = useState(""), [note, setNote] = useState(""), [dirty, setDirty] = useState(false), [theirs, setTheirs] = useState<string | null>(null), [ready, setReady] = useState(false);
  const busy = useRef(false), changed = useRef(false);
  const read = () => ipc<FileContent>("palace_project_file", {worldId, project, path});
  const mark = (value: boolean) => {if (changed.current === value) return; changed.current = value; setDirty(value); onDirty(path, value)};
  const text = () => view.current!.state.sliceDoc();
  function replace(next: string) {
    const v = view.current!;
    base.current = next;
    v.dispatch({effects: lines.current.reconfigure(endings(next))});
    v.dispatch({changes: {from: 0, to: v.state.doc.length, insert: v.state.toText(next)}, selection: {anchor: Math.min(v.state.selection.main.anchor, v.state.toText(next).length)}});
    mark(false); setTheirs(null);
  }
  const save = useRef(async (_over?: string) => {});
  save.current = async (over?: string) => {
    if (!view.current || busy.current || readOnly || (!changed.current && over === undefined)) return;
    busy.current = true; fail("");
    const content = text();
    try {
      if (await ipc<boolean>("palace_save_project_file", {worldId, project, path, expected: over ?? base.current, content})) {
        base.current = content; setTheirs(null); mark(text() !== content); onSaved();
      } else setTheirs((await read()).text);
    } catch (e) {fail(errorMessage(e))}
    finally {busy.current = false}
  };

  useEffect(() => {
    let live = true;
    read().then(file => {
      if (!live || !host.current) return;
      base.current = file.text;
      if (!file.editable || readOnly) setNote(file.truncated ? "Only the start of this large file is shown, so it cannot be edited here." : readOnly ? "" : "This file can be read but not edited here.");
      const language = new Compartment();
      view.current = new EditorView({parent: host.current, state: EditorState.create({doc: file.text, extensions: [
        lines.current.of(endings(file.text)),
        keymap.of([{key: "Mod-s", preventDefault: true, run: () => {void save.current(); return true}}]),
        basicSetup, look, language.of([]), EditorState.readOnly.of(readOnly || !file.editable),
        EditorView.contentAttributes.of({"aria-label": "Editing " + path}),
        EditorView.updateListener.of(u => {if (u.docChanged) mark(u.state.sliceDoc() !== base.current)}),
      ]})});
      colour(view.current, language, fileName(path));
      setReady(true);
    }).catch(e => {if (live) fail(errorMessage(e))});
    return () => {live = false; view.current?.destroy(); view.current = null; if (changed.current) onDirty(path, false)};
  }, [worldId, project, path]);

  // Someone may have changed the file: an untouched view follows, an edited one asks.
  useEffect(() => {
    if (!ready || !version) return;
    let live = true;
    read().then(file => {
      if (!live || !view.current || busy.current) return;
      fail("");
      if (file.text === base.current) setTheirs(null);
      else if (changed.current) setTheirs(file.text);
      else replace(file.text);
    }).catch(e => {if (live) fail(errorMessage(e))});
    return () => {live = false};
  }, [version, ready]);

  useEffect(() => {
    const v = view.current;
    if (!visible || !v || !ready) return;
    v.requestMeasure();
    // Coming back to a tab keeps the place; only a new search result moves it.
    if (line && went.current !== ask) {
      went.current = ask;
      const at = v.state.doc.line(Math.min(Math.max(line, 1), v.state.doc.lines));
      v.dispatch({selection: {anchor: at.from}, effects: EditorView.scrollIntoView(at.from, {y: "center"})});
    }
    v.focus();
  }, [visible, ready, line, ask]);

  return <div className="studio-editor" hidden={!visible}>
    {error && <p role="alert" className="studio-note">{error}</p>}
    {note && <p className="studio-note">{note}</p>}
    {theirs !== null && <div role="alert" className="studio-note studio-conflict">This file was changed by someone else while you were editing.
      <button type="button" onClick={() => replace(theirs)}>Use their version</button>
      <button type="button" onClick={() => void save.current(theirs)}>Keep mine and overwrite</button></div>}
    {!ready && !error && <p role="status" className="studio-note">Opening {fileName(path)}…</p>}
    <div ref={host} className="studio-code"/>
    {dirty && <button type="button" className="primary-btn studio-save" onClick={() => void save.current()}>Save <kbd>Ctrl S</kbd></button>}
  </div>;
}

/** One file before and after a run, in a single column. */
export function FileDiff({worldId, execution, path, visible, onEdit}: {worldId: string; execution: string; path: string; visible: boolean; onEdit: () => void}) {
  const host = useRef<HTMLDivElement>(null);
  const [error, fail] = useState(""), [note, setNote] = useState("");
  useEffect(() => {
    let live = true, view: EditorView | undefined;
    ipc<{before: string | null; after: string | null}>("run_file", {worldId, executionId: execution, path}).then(({before, after}) => {
      if (!live || !host.current) return;
      setNote(before === null ? "New file" : after === null ? "Deleted file" : "");
      const language = new Compartment();
      view = new EditorView({parent: host.current, state: EditorState.create({doc: after ?? "", extensions: [
        basicSetup, look, language.of([]), EditorState.readOnly.of(true), EditorView.contentAttributes.of({"aria-label": "Changes in " + path}),
        unifiedMergeView({original: before ?? "", mergeControls: false, collapseUnchanged: {margin: 3, minSize: 6}}),
      ]})});
      colour(view, language, fileName(path));
    }).catch(e => {if (live) fail(errorMessage(e))});
    return () => {live = false; view?.destroy()};
  }, [worldId, execution, path]);
  return <div className="studio-editor" hidden={!visible}>
    {error && <p role="alert" className="studio-note">{error}</p>}
    <p className="studio-note studio-diff-head"><span>{path}{note && " · " + note}</span>{note !== "Deleted file" && !error && <button type="button" onClick={onEdit}>Open the file</button>}</p>
    <div ref={host} className="studio-code"/>
  </div>;
}
