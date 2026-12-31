import {useEffect, useRef, useState} from "react";
import {Channel} from "@tauri-apps/api/core";
import {Terminal as Screen} from "@xterm/xterm";
import {FitAddon} from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {localAddress, plainText} from "./project";

type Props = {worldId: string; project: string; visible: boolean; command?: string; onAddress?: (url: string) => void; onIdle?: () => void; onEnd: () => void};

/** A real Windows terminal in the project's folder. It ends when it is closed here. */
export function Terminal({worldId, project, visible, command, onAddress, onIdle, onEnd}: Props) {
  const host = useRef<HTMLDivElement>(null), screen = useRef<Screen | null>(null), fit = useRef<FitAddon | null>(null);
  const [error, fail] = useState("");
  const address = useRef(onAddress), end = useRef(onEnd), idle = useRef(onIdle);
  address.current = onAddress; end.current = onEnd; idle.current = onIdle;
  useEffect(() => {
    let live = true, id = "", tail = "", told = false, over = false;
    const term = new Screen({fontFamily: '"Cascadia Mono",Consolas,monospace', fontSize: 13, cursorBlink: true, scrollback: 5000, theme: {background: "#0f1317", foreground: "#e6eaf0"}});
    const fitting = new FitAddon();
    term.loadAddon(fitting); term.open(host.current!); fitting.fit();
    screen.current = term; fit.current = fitting;
    const type = (text: string) => {if (id) void ipc("terminal_write", {id, text}).catch(() => {/* it has ended; the end is reported on its own */})};
    // Ctrl+C copies a selection, Ctrl+V pastes; without a selection Ctrl+C stops the program as usual.
    term.attachCustomKeyEventHandler(e => {
      if (e.type !== "keydown" || !e.ctrlKey || e.altKey) return true;
      const key = e.key.toLowerCase();
      if (key === "c" && term.hasSelection()) {void navigator.clipboard.writeText(term.getSelection()); term.clearSelection(); e.preventDefault(); return false}
      return !["v", "k", "p", "`"].includes(key);
    });
    // Typing before the shell has an id is kept, including the screen's own answers.
    let early = "";
    term.onData(text => {if (id) type(text); else early += text});
    term.onResize(({cols, rows}) => {if (id) void ipc("terminal_resize", {id, cols, rows}).catch(() => {})});
    if (command) term.write("\x1b[2m> " + command + "\x1b[0m\r\n");
    const output = new Channel<ArrayBuffer | string>(data => {
      if (!live) return;
      if (typeof data === "string") {end.current(); return}
      const bytes = new Uint8Array(data);
      term.write(bytes);
      if (!command || over) return;
      tail = (tail + new TextDecoder().decode(bytes)).slice(-8000);
      const url = told ? null : localAddress(tail);
      if (url) {told = true; address.current?.(url)}
      // The shell only shows its prompt once the command has ended; Run may then start it again.
      // shortcut: a prompt the owner has redesigned is not recognised, close the Run tab to run again.
      if (/PS [^\r\n]*>\s*$/.test(plainText(tail))) {over = true; idle.current?.()}
    });
    ipc<string>("terminal_open", {worldId, project, cols: term.cols, rows: term.rows, command, output}).then(opened => {
      if (!live) {void ipc("terminal_close", {id: opened}); return}
      id = opened;
      if (early) type(early);
    }).catch(e => {if (live) fail(errorMessage(e))});
    const size = new ResizeObserver(() => {if (host.current?.offsetHeight) fitting.fit()});
    size.observe(host.current!);
    return () => {live = false; size.disconnect(); term.dispose(); if (id) void ipc("terminal_close", {id})};
  }, []);
  useEffect(() => {if (visible) {fit.current?.fit(); screen.current?.focus()}}, [visible]);
  return <div className="studio-terminal" hidden={!visible}>{error && <p role="alert">{error}</p>}<div ref={host}/></div>;
}
