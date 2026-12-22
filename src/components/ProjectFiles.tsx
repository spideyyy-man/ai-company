import {useEffect,useState} from "react";
import {File,Folder,ArrowUp} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import "./ProjectFiles.css";

export interface ProjectEntry {name:string;kind:"folder"|"file"}

/** Read-only view of a project's folder. Listing is confined to that folder by the backend. */
export function ProjectFiles({worldId,projectId,projectName}:{worldId:string;projectId:string;projectName:string}) {
  const [path,setPath]=useState<string[]>([]);
  const [state,setState]=useState<{entries:ProjectEntry[]|null;error:string}>({entries:null,error:""});
  useEffect(()=>{
    let live=true;
    setState({entries:null,error:""});
    ipc<ProjectEntry[]>("palace_project_files",{worldId,project:projectId,path:path.join("/")})
      .then(entries=>{if(live)setState({entries,error:""})})
      .catch(error=>{if(live)setState({entries:null,error:errorMessage(error)})});
    return ()=>{live=false};
  },[worldId,projectId,path]);
  const {entries,error}=state;
  return <section className="project-files" aria-label={"Files in "+projectName}>
    <nav aria-label="Folder path"><ol>
      <li><button type="button" onClick={()=>setPath([])} aria-current={path.length===0?"location":undefined}>{projectName}</button></li>
      {path.map((part,i)=><li key={i}><button type="button" onClick={()=>setPath(path.slice(0,i+1))} aria-current={i===path.length-1?"location":undefined}>{part}</button></li>)}
    </ol></nav>
    {path.length>0&&<button type="button" className="project-files-up" onClick={()=>setPath(path.slice(0,-1))}><ArrowUp size={14} aria-hidden/> Up</button>}
    {error?<p role="alert">{error}</p>
      :entries===null?<p role="status">Loading files…</p>
      :entries.length===0?<p>This folder is empty.</p>
      :<ul>{entries.map(entry=><li key={entry.kind+entry.name}>
        {entry.kind==="folder"
          ?<button type="button" onClick={()=>setPath([...path,entry.name])}><Folder size={14} aria-hidden/> {entry.name}</button>
          :<span><File size={14} aria-hidden/> {entry.name}</span>}
      </li>)}</ul>}
  </section>;
}
