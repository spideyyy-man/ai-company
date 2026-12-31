import {useEffect, useState} from "react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {accountsApi} from "../connectAccounts";
import {accountFor, allowCommands, autoRuns, commandsAllowed, companyAI} from "../autoWork";
import {DeviceSignIn} from "./DeviceSignIn";
import type {ConnectedAccount, Runtime} from "../connectivityTypes";

const choices = [
  {runtime: "claude_code" as Runtime, cli: "claude", provider: "anthropic" as const, name: "Claude", by: "Anthropic", install: "Install Claude Code from claude.com/download, then try again."},
  {runtime: "codex" as Runtime, cli: "codex", provider: "openai" as const, name: "ChatGPT", by: "OpenAI Codex", install: "Install Codex from developers.openai.com/codex, then try again."},
  // Sign-in only: a Google key cannot do file work.
  {runtime: "gemini" as Runtime, cli: "gemini", provider: "google" as const, name: "Google", by: "Google Gemini", install: "Install Gemini CLI (npm install -g @google/gemini-cli), then try again."},
];
type Choice = typeof choices[number];
const keyLabel = (choice: Choice) => choice.name + " API key";

// A sign-in left half done survives closing the panel.
const pending = new Map<string, string>();

/** Every way to connect an AI that can do the company's work: a sign-in or an API key. */
export function QuickConnect({worldId}: {worldId: string}) {
  const [accounts, setAccounts] = useState<ConnectedAccount[] | null>(null);
  const [waiting, setWaitingState] = useState<string>(() => pending.get(worldId) ?? ""), [message, say] = useState(""), [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState(() => commandsAllowed(worldId));
  const [keyFor, setKeyFor] = useState(""), [secret, setSecret] = useState("");
  const setWaiting = (id: string) => {if (id) pending.set(worldId, id); else pending.delete(worldId); setWaitingState(id)};
  const load = () => accountsApi.list(worldId).then(setAccounts);
  useEffect(() => {void load().catch(e => say(errorMessage(e)))}, [worldId]);
  const mine = (accounts ?? []).filter(a => a.world_id === worldId);
  const current = companyAI(mine, worldId);
  const keyed = (choice: Choice) => mine.find(a => a.auth_kind === "api_key" && a.provider_id === choice.provider && a.label === keyLabel(choice));

  async function step(action: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true); say("");
    try {const text = await action(); if (text) say(text); await load()}
    catch (e) {say(errorMessage(e))}
    finally {setBusy(false)}
  }
  const missing = async (choice: Choice) => (await ipc<{installed: boolean}>("terminal_account_status", {provider: choice.cli})).installed ? "" :
    (choice.runtime === "gemini" ? "Google’s Gemini app" : choice.name) + " isn’t on this computer yet. " + choice.install;
  async function share() {
    const roster = await ipc<{employees: {id: string; status: string}[]}>("palace_roster", {worldId});
    const fresh = await accountsApi.list(worldId);
    for (const e of roster.employees.filter(e => e.status === "active")) await accountFor(worldId, e.id, fresh);
    autoRuns.connected(worldId);
    return "Connected. Everyone in this company now works with this AI, and new work starts by itself.";
  }
  const signIn = (choice: Choice) => step(async () => {
    const absent = await missing(choice);
    if (absent) return absent;
    const id = mine.find(a => a.runtime === choice.runtime)?.id ?? await accountsApi.createCli(worldId, choice.runtime, choice.name);
    await accountsApi.login(id);
    setWaiting(id);
    return choice.runtime === "gemini" ? "A Gemini window opened. Choose “Sign in with Google” there, finish in your browser, close that window, then press “I’ve signed in”."
      : "A sign-in window opened. Sign in with your " + choice.name + " account there, then press “I’ve signed in”.";
  });
  const confirm = () => step(async () => {
    if (!await accountsApi.check(waiting)) return "Not signed in yet. Finish the sign-in window, then try again.";
    setWaiting("");
    return share();
  });
  const useKey = (choice: Choice) => step(async () => {
    const credential = secret;
    setSecret("");
    // The key drives the same agent app as the sign-in does.
    const absent = await missing(choice);
    if (absent) return absent;
    const stale = keyed(choice);
    if (stale) await accountsApi.remove(stale.id);
    const id = await accountsApi.add(worldId, choice.provider, keyLabel(choice), credential);
    try {await accountsApi.validate(id)}
    catch (e) {await accountsApi.remove(id).catch(() => {}); throw e}
    setKeyFor("");
    return share();
  });
  const on = (account: ConnectedAccount) => <span className="connector-on"><span aria-hidden="true">●</span> {current?.id === account.id ? "In use" : "Connected"}</span>;

  return <section className="quick-connect" aria-label="Connect your AI">
    <h3>AI connectors</h3>
    {current ? <p className="quick-connect-on"><span aria-hidden="true">●</span> Your employees work with <strong>{current.label}</strong>. Give work and they start right away.</p>
      : <p>No API key needed: sign in with Claude, ChatGPT or Google and every employee works with it. A key is optional.</p>}
    {accounts && !current && <DeviceSignIn worldId={worldId} onConnected={() => void step(share)}/>}
    <ul className="connectors">{choices.map(c => {
      const signed = mine.find(a => a.runtime === c.runtime), key = keyed(c);
      return [<li key={c.runtime}>
        <div><strong>{c.name}</strong><small>{c.by} · sign-in · uses your existing plan</small></div>
        {signed?.status === "connected" ? <>{on(signed)}<button type="button" disabled={busy} onClick={() => void signIn(c)}>Sign in again</button></>
          : <button type="button" disabled={busy || !accounts} onClick={() => void signIn(c)}>Sign in with {c.name}</button>}
      </li>, c.runtime !== "gemini" && <li key={c.provider}>
        <div><strong>{keyLabel(c)}</strong><small>{c.provider === "openai" ? "OpenAI" : c.by} · your own key · pay per use</small></div>
        {key?.status === "connected" ? <>{on(key)}<button type="button" disabled={busy} onClick={() => void step(async () => {await accountsApi.remove(key.id); return "Key removed."})}>Remove {c.name} key</button></>
          : keyFor === c.provider ? <form onSubmit={e => {e.preventDefault(); void useKey(c)}}>
            <label>{keyLabel(c)}<input type="password" required minLength={8} maxLength={16384} autoComplete="off" autoFocus value={secret} onChange={e => setSecret(e.target.value)}/></label>
            <button className="primary-btn" disabled={busy}>Connect</button>
            <button type="button" disabled={busy} onClick={() => {setKeyFor(""); setSecret("")}}>Cancel</button>
          </form>
          : <button type="button" disabled={busy || !accounts} onClick={() => {setKeyFor(c.provider); setSecret("")}}>Use a {c.name} API key</button>}
      </li>];
    })}</ul>
    <small>Keys are encrypted on this computer and checked with the provider before they are saved. Gemini, OpenRouter, Groq, DeepSeek, Mistral and xAI keys are under AI connections › Advanced; they write briefs but cannot do file work.</small>
    {waiting && <button type="button" className="primary-btn" disabled={busy} onClick={() => void confirm()}>I’ve signed in</button>}
    {message && <p role="status">{message}</p>}
    <label className="quick-connect-commands"><input type="checkbox" checked={commands} onChange={e => {allowCommands(worldId, e.target.checked); setCommands(e.target.checked)}}/>
      <span>Let employees run commands on this computer (needed to build or test software)<small>Claude: off, employees only read and write files; on, they can run any command as you, without asking. Codex always runs commands inside its own sandbox. Gemini edits files but never runs commands.</small></span></label>
  </section>;
}
