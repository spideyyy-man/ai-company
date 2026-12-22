import type {Work} from "./WorkDesk";
import {handoffText} from "./assignmentContract";
import { useState } from "react";
import { ipc as invoke } from "../connectIpc";
import { errorMessage } from "../api";

export function GeminiHandoff({work, stage}: {work:Work; stage?:string}) {
  const [message,setMessage]=useState("");
  const [opening,setOpening]=useState(false);
  const brief=handoffText(work,stage);

  async function openTerminal() {
    setOpening(true);
    try {
      await invoke("terminal_account_login", {provider: "agy"});
      setMessage("Paste your brief into Antigravity when ready.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setOpening(false);
    }
  }

  return <details><summary>Work on this brief with Gemini</summary>
    <label>Text to share<textarea readOnly value={brief} rows={4} onFocus={e => e.currentTarget.select()}/></label>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(brief); setMessage("Brief copied."); }
      catch { setMessage("Select the text above and copy it manually."); }
    }}>Copy brief</button>
    <button type="button" disabled={opening} onClick={() => void openTerminal()}>Open Antigravity terminal</button>
    <p>Review the text, then paste it into your Gemini session. Replies stay in the terminal.</p>
    <p role="status">{message}</p>
  </details>;
}
