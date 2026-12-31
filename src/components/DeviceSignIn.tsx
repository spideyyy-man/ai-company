import {useEffect, useState} from "react";
import {connectivity, ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {autoRuns} from "../autoWork";
import type {Runtime} from "../connectivityTypes";

const known = [{runtime: "claude_code" as Runtime, cli: "claude", name: "Claude"}, {runtime: "codex" as Runtime, cli: "codex", name: "ChatGPT"}];

/** One press to work with the Claude or ChatGPT sign-in this computer already has. Shows nothing when there is none. */
export function DeviceSignIn({worldId, onConnected, onNone}: {worldId: string; onConnected: () => void; onNone?: () => void}) {
  const [found, setFound] = useState<typeof known | null>(null), [busy, setBusy] = useState(false), [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    void Promise.all(known.map(async k => (await ipc<{authenticated: boolean | null}>("terminal_account_status", {provider: k.cli}).catch(() => null))?.authenticated ? k : null))
      .then(list => {if (!live) return; const ready = list.filter(k => k !== null); setFound(ready); if (!ready.length) onNone?.()});
    return () => {live = false};
  }, [worldId]);
  async function use(runtime: Runtime) {
    setBusy(true); fail("");
    try {await connectivity("connectivity_use_device_account", {worldId, runtime}); autoRuns.connected(worldId); onConnected()}
    catch (e) {fail(errorMessage(e))}
    finally {setBusy(false)}
  }
  if (!found) return <p role="status">Looking for a sign-in on this computer…</p>;
  if (!found.length) return null;
  return <div className="device-sign-in"><p>This computer is already signed in. Employees will work on that plan.</p>
    {found.map((k, i) => <button key={k.runtime} type="button" className={i ? "" : "primary-btn"} disabled={busy} onClick={() => void use(k.runtime)}>Use my {k.name} sign-in</button>)}
    {error && <p role="alert">{error}</p>}</div>;
}
