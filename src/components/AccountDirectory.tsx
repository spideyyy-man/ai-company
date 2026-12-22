import { useCallback, useEffect, useRef, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { ModelCatalog } from "./ModelCatalog";
import { errorMessage } from "../api";
import { connectivity } from "../connectIpc";
import { executionSessions } from "../executionSession";
import { Feedback, ConfirmAction, EmptyState } from "./ConnectivityFeedback";
import { accountsApi as api, providers, type CatalogModel, type ConnectedAccount, type ProviderId, type Runtime } from "../connectAccounts";

export function AccountDirectory({worldId}: {worldId: string}) {
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [catalog, setCatalog] = useState<Record<string, CatalogModel[]>>({});
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [kind, setKind] = useState<"api" | Runtime>("api");
  const [label, setLabel] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [search, setSearch] = useState("");
  const [generating, setGenerating] = useState(false);
  const lock = useRef(false);
  const revision = useRef(0);
  const load = useCallback(async () => {
    const version = ++revision.current;
    const rows = await api.list(worldId);
    const entries = await Promise.all(rows.filter(a => a.auth_kind === "api_key").map(async a =>
      [a.id, await api.models(a.id)] as const));
    if (version === revision.current) {
      setAccounts(rows); setCatalog(Object.fromEntries(entries)); setLoaded(true);
    }
  }, [worldId]);
  useEffect(() => {
    void load().catch(e => setFailure(errorMessage(e)));
    return () => { revision.current++; };
  }, [load]);

  async function perform(title: string, action: () => Promise<string>) {
    if (lock.current || generating) return;
    lock.current = true; setBusy(title); setFailure(""); setMessage("");
    try { setMessage(await action()); }
    catch (e) { setFailure(errorMessage(e)); }
    finally {
      try { await load(); } catch(e) { setFailure(old => [old, errorMessage(e)].filter(Boolean).join(" ")); }
      lock.current = false; setBusy("");
    }
  }
  const selected = accounts.filter(a => a.provider_id === provider);
  const visible = selected.filter(a => a.label.toLowerCase().includes(search.trim().toLowerCase()));
  const disabled = !!busy || generating;
  const cli = provider === "anthropic" ? "claude_code" : provider === "openai" ? "codex" : null;
  return <section className="account-directory connect-surface" aria-label="Connectivity control center">
    <header className="account-heading"><div><h3>AI connections</h3><p>Choose a provider to manage accounts and model access for this company.</p></div>
      <button type="button" disabled={disabled} onClick={() => void perform("Refreshing directory…", async () => "Directory refreshed.")}><RefreshCw size={15} aria-hidden/> Refresh directory</button>
    </header>
    <Feedback error={failure} notice={message} busy={busy || (!loaded && !failure ? "Loading account directory." : "")}/>
    <fieldset disabled={disabled} className="account-providers">
      <legend>Provider directory</legend>
      <div className="provider-directory-grid">{(Object.keys(providers) as ProviderId[]).map(id => {
        const rows = accounts.filter(a => a.provider_id === id);
        const connected = rows.filter(a => a.status === "connected").length;
        const count = new Set(rows.flatMap(a => (catalog[a.id] ?? []).map(m => m.model_id))).size;
        return <button type="button" key={id} aria-pressed={id === provider} onClick={() => {
          setSearch(""); setProvider(id); setKind("api"); setLabel(""); setSecret(""); setConfirm(""); setMessage(""); setFailure("");
        }}><span>{providers[id]}{id===provider && <Check size={16} aria-hidden/>}</span>
          <small>{!loaded ? "—" : !rows.length ? "No accounts" : `${connected} connected · ${count} ${count===1?"model":"models"}`}</small></button>;
      })}</div>
    </fieldset>
    <h4>{providers[provider]} accounts</h4>
    <form onSubmit={event => {
      event.preventDefault();
      void perform("Saving account…", async () => {
        if (kind === "api") {
          const credential = secret;
          setSecret("");
          const id = await api.add(worldId, provider, label.trim(), credential);
          setLabel("");
          const models = await api.validate(id);
          return `Account validated. ${models.length} models discovered.`;
        }
        await api.createCli(worldId, kind, label.trim()); setLabel("");
        return "Isolated profile created. Open its sign-in below.";
      });
    }}><fieldset disabled={disabled || !loaded} className="connect-form-grid"><legend>Add {providers[provider]} account</legend>
      <label>Connection type<select aria-label="Connection type" value={kind} onChange={e => {setKind(e.target.value as typeof kind); setSecret("");}}>
        <option value="api">API key</option>{cli && <option value={cli}>Isolated {cli === "codex" ? "Codex" : "Claude Code"} profile</option>}
      </select></label>
      <label>Account name<input required maxLength={80} value={label} onChange={e => setLabel(e.target.value)}/></label>
      {kind === "api" && <label>API key<input required type="password" minLength={8} maxLength={16384} autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)}/></label>}
      <button className="primary-btn" disabled={!label.trim()}>{kind === "api" ? "Save and validate" : "Create profile"}</button>
    </fieldset></form>
    {!!selected.length && <label>Find an account<input type="search" value={search} disabled={disabled} onChange={e=>setSearch(e.target.value)}/></label>}
    {!!selected.length && !visible.length && <EmptyState>No accounts match this search.</EmptyState>}
    {visible.map(account => <details key={account.id}><summary>{account.label} · {account.runtime==="claude_code"?"Claude Code":account.runtime==="codex"?"Codex":account.runtime || "API"} <span className="account-state" data-status={account.status}>{account.status.replaceAll("_"," ")}</span></summary>
      <fieldset disabled={disabled}><legend>{providers[provider]} · {account.label}</legend><code>{account.id}</code>
        {account.runtime ? <>
          <button onClick={() => void perform("Opening sign-in…", async () => { await api.login(account.id); return "Complete the official sign-in, then check this profile."; })}>Open official sign-in</button>
          <button onClick={() => void perform("Checking profile…", async () => await api.check(account.id) ? "Profile authenticated." : "Profile requires sign-in.")}>Check profile</button>
        </> : <>
          <button onClick={() => void perform("Validating credential…", async () => `Validated. ${(await api.validate(account.id)).length} models discovered.`)}>Validate and refresh models</button>
          <ModelCatalog models={catalog[account.id] ?? []} onToggle={(modelId,enabled)=>void perform("Saving model access.",async()=>{await api.enable(account.id,modelId,enabled);return "Model access saved.";})}/>
          {account.status === "connected" && <Generate worldId={worldId} account={account} models={catalog[account.id] ?? []} onBusy={setGenerating}/>}
        </>}
        {confirm === account.id ? <ConfirmAction confirm="Confirm removal" cancel="Keep account" onCancel={()=>setConfirm("")} onConfirm={()=>void perform("Removing account.",async()=>{
          const runs=await connectivity("connectivity_execution_history",{worldId,limit:100});
          const submitted=executionSessions.get(worldId);
          if(submitted.pending&&submitted.draft.accountId===account.id)throw Error("Wait for this account's submitted task to finish before removing it.");
          if(runs.some(r=>r.account_id===account.id&&r.status==="running"))throw Error("This account has a running execution. Wait for completion before removing it.");
          await api.remove(account.id);setConfirm("");return "Account removed.";
        })}>Remove {account.label} and its saved credential or isolated profile? Employee grants to it will also be removed.</ConfirmAction> :
          <button onClick={() => setConfirm(account.id)}>Remove account</button>}
      </fieldset></details>)}
  </section>;
}

function Generate({worldId, account, models, onBusy}: {worldId: string; account: ConnectedAccount; models: CatalogModel[]; onBusy:(busy:boolean)=>void}) {
  const [modelId, select] = useState("");
  const [prompt, setPrompt] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const lock = useRef(false);
  const enabled = models.filter(m => m.enabled);
  const valid = enabled.some(m => m.model_id === modelId);
  return <details><summary>Director prompt</summary><form onSubmit={async e => {
    e.preventDefault(); if (lock.current || !valid || !prompt.trim()) return;
    lock.current = true; setRunning(true); onBusy(true); setOutput(""); setError("");
    try {setOutput(await api.generate(worldId, account.id, modelId, prompt));}
    catch (err) {setError(errorMessage(err));}
    finally {lock.current = false; setRunning(false); onBusy(false);}
  }}><fieldset disabled={running}><legend>Send using {account.label}</legend>
    <label>Enabled model<select required value={valid ? modelId : ""} onChange={e => select(e.target.value)}><option value="">Choose a model</option>
      {enabled.map(m => <option key={m.model_id} value={m.model_id}>{m.display_name}</option>)}</select></label>
    <label>Prompt<textarea required maxLength={100000} value={prompt} onChange={e => setPrompt(e.target.value)}/></label>
    <button disabled={!valid || !prompt.trim()}>{running ? "Generating…" : "Send to provider"}</button>
  </fieldset>{error && <p role="alert">{error}</p>}{output && <pre className="provider-output">{output}</pre>}</form></details>;
}
