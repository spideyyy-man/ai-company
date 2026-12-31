import {useEffect, useState} from "react";
import {ExternalLink, RotateCw} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {pageAddress} from "./project";

/** The project's page as visitors see it. `version` goes up when files change. */
export function Preview({url, starting, visible, version, onUrl}: {url: string; starting: boolean; visible: boolean; version: number; onUrl: (url: string) => void}) {
  const [typed, type] = useState(url), [again, reload] = useState(0), [problem, report] = useState("");
  useEffect(() => {type(url); report("")}, [url]);
  // A page with its own development server refreshes itself; plain files need a reload.
  const plain = url.startsWith("http://127.0.0.1:");
  return <section className="studio-preview" aria-label="Preview" hidden={!visible}>
    <form onSubmit={e => {e.preventDefault(); const next = pageAddress(typed); if (next) {report(""); onUrl(next); reload(n => n + 1)} else report("Only pages on this computer can be shown, such as localhost:3000.")}}>
      <button type="button" aria-label="Reload the page" title="Reload" onClick={() => reload(n => n + 1)}><RotateCw size={15}/></button>
      <input aria-label="Page address" value={typed} onChange={e => type(e.target.value)} spellCheck={false}/>
      <button type="button" aria-label="Open in your browser" title="Open in your browser" onClick={() => void ipc("preview_open_browser", {url}).catch(e => report(errorMessage(e)))}><ExternalLink size={15}/></button>
    </form>
    {problem && <p role="alert">{problem}</p>}
    {!url ? <p role="status" className="studio-empty">{starting ? "Starting… the page appears here as soon as the project gives its address. What it prints is below. If it only names a port, type localhost and that port above, such as localhost:3000." : "It stopped before giving an address. What it printed is below; press Run to try again."}</p> : <iframe key={again + "/" + (plain ? version : 0)} title="Your page" src={url} sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"/>}
  </section>;
}
