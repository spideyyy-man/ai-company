import {useEffect, useState} from "react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {accountsApi} from "../connectAccounts";
import {accountFor, allowCommands, commandsAllowed, companyAI} from "../autoWork";
import type {ConnectedAccount, Runtime} from "../connectivityTypes";

const choices = [
  {runtime: "claude_code" as Runtime, cli: "claude", name: "Claude", by: "Anthropic", install: "Install Claude Code from claude.com/download, then press the card again."},
  {runtime: "codex" as Runtime, cli: "codex", name: "ChatGPT", by: "OpenAI Codex", install: "Install Codex from developers.openai.com/codex, then press the card again."},
];

// A sign-in left half done survives closing the panel.
const pending = new Map<string, string>();

/** Sign in once; every employee of the company then works with that AI. */
export function QuickConnect({worldId}: {worldId: string}) {
  const [accounts, setAccounts] = useState<ConnectedAccount[] | null>(null);
  const [waiting, setWaitingState] = useState<string>(() => pending.get(worldId) ?? ""), [message, say] = useState(""), [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState(() => commandsAllowed(worldId));
  const setWaiting = (id: string) => {if (id) pending.set(worldId, id); else pending.delete(worldId); setWaitingState(id)};
  const load = () => accountsApi.list(worldId).then(setAccounts);
  useEffect(() => {void load().catch(e => say(errorMessage(e)))}, [worldId]);
  const current = accounts && companyAI(accounts, worldId);

  async function step(action: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true); say("");
    try {const text = await action(); if (text) say(text); await load()}
    catch (e) {say(errorMessage(e))}
    finally {setBusy(false)}
  }
  const signIn = (choice: typeof choices[number]) => step(async () => {
    const status = await ipc<{installed: boolean}>("terminal_account_status", {provider: choice.cli});
    if (!status.installed) return choice.name + " isn’t on this computer yet. " + choice.install;
    const existing = (accounts ?? []).find(a => a.world_id === worldId && a.runtime === choice.runtime);
    const id = existing?.id ?? await accountsApi.createCli(worldId, choice.runtime, choice.name);
    await accountsApi.login(id);
    setWaiting(id);
    return "A sign-in window opened. Sign in with your " + choice.name + " account there, then press “I’ve signed in”.";
  });
  const confirm = () => step(async () => {
    if (!await accountsApi.check(waiting)) return "Not signed in yet. Finish the sign-in window, then try again.";
    setWaiting("");
    const roster = await ipc<{employees: {id: string; status: string}[]}>("palace_roster", {worldId});
    const fresh = await accountsApi.list(worldId);
    for (const e of roster.employees.filter(e => e.status === "active")) await accountFor(worldId, e.id, fresh);
    return "Connected. Everyone in this company now works with this AI, and new work starts by itself.";
  });

  return <section className="quick-connect" aria-label="Connect your AI">
    <h3>Your team’s AI</h3>
    {current ? <p className="quick-connect-on"><span aria-hidden="true">●</span> Your employees work with <strong>{current.label}</strong>. Give work and they start right away. <button type="button" disabled={busy} onClick={() => void signIn(choices.find(c => c.runtime === current.runtime) ?? choices[0])}>Sign in again</button></p>
      : <p>Sign in once with the AI you already use. Every employee will work with it.</p>}
    {!current && <div className="quick-connect-cards">{choices.map(c =>
      <button key={c.runtime} type="button" disabled={busy || !accounts} onClick={() => void signIn(c)}>
        <strong>Sign in with {c.name}</strong><small>{c.by} · uses your existing plan</small></button>)}</div>}
    {waiting && <button type="button" className="primary-btn" disabled={busy} onClick={() => void confirm()}>I’ve signed in</button>}
    {message && <p role="status">{message}</p>}
    <label className="quick-connect-commands"><input type="checkbox" checked={commands} onChange={e => {allowCommands(worldId, e.target.checked); setCommands(e.target.checked)}}/>
      <span>Let employees run commands on this computer (needed to build or test software)<small>Claude: off, employees only read and write files; on, they can run any command as you, without asking. Codex always runs commands inside its own sandbox.</small></span></label>
  </section>;
}
