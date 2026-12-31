import {useEffect,useId,useRef,useState} from "react";
import {File,Folder,ArrowUp,X} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import "./ProjectFiles.css";

export interface ProjectEntry {name:string;kind:"folder"|"file"}
export interface ProjectFileContent {name:string;text:string;truncated:boolean;size:number;editable:boolean}

/** Read-only view of a project's folder and its text files. Both are confined to that folder by the backend. */
export function ProjectFiles({worldId,projectId,projectName}:{worldId:string;projectId:string;projectName:string}) {
  const [path,setPath]=useState<string[]>([]);
  const [fileName,setFileName]=useState<string|null>(null);
  const [file,setFile]=useState<{content:ProjectFileContent|null;error:string}>({content:null,error:""});
  const opener=useRef<HTMLButtonElement|null>(null), heading=useRef<HTMLHeadingElement>(null), headingId=useId();
  const go=(next:string[])=>{setPath(next);setFileName(null)};
  const close=()=>{setFileName(null);opener.current?.focus()};
  const [state,setState]=useState<{entries:ProjectEntry[]|null;error:string}>({entries:null,error:""});
  useEffect(()=>{
    let live=true;
    setState({entries:null,error:""});
    ipc<ProjectEntry[]>("palace_project_files",{worldId,project:projectId,path:path.join("/")})
      .then(entries=>{if(live)setState({entries,error:""})})
      .catch(error=>{if(live)setState({entries:null,error:errorMessage(error)})});
    return ()=>{live=false};
  },[worldId,projectId,path]);
  useEffect(()=>{
    if(fileName===null)return;
    let live=true;
    setFile({content:null,error:""});
    heading.current?.focus();
    ipc<ProjectFileContent>("palace_project_file",{worldId,project:projectId,path:[...path,fileName].join("/")})
      .then(content=>{if(live)setFile({content,error:""})})
      .catch(error=>{if(live)setFile({content:null,error:errorMessage(error)})});
    return ()=>{live=false};
  },[worldId,projectId,path,fileName]);
  const {entries,error}=state;
  return <section className="project-files" aria-label={"Files in "+projectName}>
    <nav aria-label="Folder path"><ol>
      <li><button type="button" onClick={()=>go([])} aria-current={path.length===0?"location":undefined}>{projectName}</button></li>
      {path.map((part,i)=><li key={i}><button type="button" onClick={()=>go(path.slice(0,i+1))} aria-current={i===path.length-1?"location":undefined}>{part}</button></li>)}
    </ol></nav>
    {path.length>0&&<button type="button" className="project-files-up" onClick={()=>go(path.slice(0,-1))}><ArrowUp size={14} aria-hidden/> Up</button>}
    {error?<p role="alert">{error}</p>
      :entries===null?<p role="status">Loading files…</p>
      :entries.length===0?<p>This folder is empty.</p>
      :<ul>{entries.map(entry=><li key={entry.kind+entry.name}>
        {entry.kind==="folder"
          ?<button type="button" onClick={()=>go([...path,entry.name])}><Folder size={14} aria-hidden/> {entry.name}</button>
          :<button type="button" onClick={e=>{opener.current=e.currentTarget;setFileName(entry.name)}}><File size={14} aria-hidden/> {entry.name}</button>}
      </li>)}</ul>}
    {fileName!==null&&<div className="project-file-viewer" role="region" aria-labelledby={headingId} onKeyDown={e=>{if(e.key==="Escape")close()}}>
      <div className="project-file-viewer-head">
        <h5 id={headingId} ref={heading} tabIndex={-1}>{fileName}</h5>
        <button type="button" onClick={close} aria-label={"Close "+fileName}><X size={14} aria-hidden/> Close</button>
      </div>
      {file.error?<p role="alert">{file.error}</p>
        :file.content===null?<p role="status">Loading file…</p>
        :<>{file.content.truncated&&<p className="project-file-note">Showing the first 1 MB of this file.</p>}
          <pre tabIndex={0}>{file.content.text}</pre></>}
    </div>}
  </section>;
}
