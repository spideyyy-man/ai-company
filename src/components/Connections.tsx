import {useEffect,useState} from "react";import {ipc as invoke} from "../connectIpc";import {errorMessage} from "../api";
import { AccountDirectory } from "./AccountDirectory";
import "./AccountDirectory.css";
import { TerminalAccounts } from "./TerminalAccounts";
import { QuickConnect } from "./QuickConnect";
export type Account={provider:string;models:string[]};
export function Connections({worldId}:{worldId:string}){
 const [accounts,set]=useState<Account[]>([]),[provider,choose]=useState("claude"),[key,enter]=useState(""),[msg,say]=useState(""),[busy,wait]=useState(false);
 const list=()=>invoke<Account[]>("provider_accounts",{worldId}).then(set);useEffect(()=>{void list().catch(e=>say(errorMessage(e)))},[worldId]);
 return <section className="company-connections"><QuickConnect key={"q"+worldId} worldId={worldId}/><details className="advanced-connections"><summary>Advanced: API keys, other providers and device clients</summary><AccountDirectory key={worldId} worldId={worldId}/><h4>Device and session options</h4><details><summary>Device terminal clients</summary><TerminalAccounts/></details><details><summary>Legacy session keys for the original report workflow</summary><p>Keys stay in memory until you disconnect or quit. Verification requests model names only.</p>
 <form onSubmit={async e=>{e.preventDefault();wait(true);say("");const secret=key;enter("");try{await invoke("provider_connect",{worldId,provider,key:secret});await list();say("Key verified. Choose a model in the employee’s operating policy.")}catch(e){say(errorMessage(e))}finally{wait(false)}}}><fieldset disabled={busy}><legend>Connect with an API key</legend><label>Service<select value={provider} onChange={e=>{choose(e.target.value);enter("")}}><option value="claude">Claude (Anthropic)</option><option value="gemini">Gemini (Google)</option><option value="openai">OpenAI API</option></select></label><label>Provider API key<input type="password" autoComplete="off" required value={key} onChange={e=>enter(e.target.value)}/></label><button>Verify and connect</button></fieldset></form>
 {accounts.map(a=><p key={a.provider}>{a.provider} · verified · {a.models.length} models listed <button onClick={async()=>{try{await invoke("provider_disconnect",{worldId,provider:a.provider});await list()}catch(e){say(errorMessage(e))}}}>Disconnect {a.provider}</button></p>)}
 </details><p><strong>Local models:</strong> use Ollama without a cloud key. <button onClick={async()=>{try{const models=await invoke<string[]>("palace_local_models");say(models.length?models.join(", "):"No local writing models found.")}catch(e){say(errorMessage(e))}}}>Check local models</button></p>
 <p role="status">{msg}</p></details></section>
}
