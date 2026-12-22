import { useState } from "react";
import { ipc as invoke } from "../connectIpc";
import { errorMessage } from "../api";

const clients = [
  ["agy", "Gemini · Google Antigravity"],
  ["claude", "Claude Code"],
  ["codex", "OpenAI Codex"],
  ["opencode", "OpenCode"],
  ["pi", "Pi"],
  ["freepi", "FreePi (free-pi-cli)"],
] as const;

type Client = typeof clients[number][0];
type AccountStatus = { installed: boolean; authenticated: boolean | null };

export function TerminalAccounts() {
  const [client, select] = useState<Client>("agy");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handle(action: "login" | "status") {
    setBusy(true);
    setMessage("");
    try {
      if (action === "login") {
        await invoke("terminal_account_login", { provider: client });
        setMessage("Complete setup in the terminal. Your CLI manages this device’s sign-in.");
      } else {
        const status = await invoke<AccountStatus>("terminal_account_status", { provider: client });
        if (!status.installed) setMessage("CLI not detected. Install the official client or check that it is on PATH.");
        else if (status.authenticated === true) setMessage("CLI installed and signed in.");
        else if (status.authenticated === false) setMessage("CLI installed. Sign-in required.");
        else setMessage("CLI installed. Check your account inside the terminal.");
      }
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <fieldset disabled={busy}>
    <legend>Sign in with a terminal account</legend>
    <p>Use your installed CLI for interactive work. For tracked employee runs, create an isolated Claude Code or Codex profile in the provider directory.</p>
    <label>AI client<select value={client} onChange={event => {
      select(event.target.value as Client);
      setMessage("");
    }}>{clients.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    {client === "freepi" && <p>FreePi permits one concurrent session. Review its advertising and session-data training terms before signing in.</p>}
    <button type="button" onClick={() => void handle("login")}>Open terminal setup</button>
    <button type="button" onClick={() => void handle("status")}>Check account</button>
    <p role="status">{busy ? "Checking terminal client…" : message}</p>
  </fieldset>;
}
