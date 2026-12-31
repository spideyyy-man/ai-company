import {useEffect,useRef,useState} from "react";
import {ArrowLeft, FolderKanban, History, Settings2, Pencil, Archive} from "lucide-react";
import {ipc as invoke} from "../connectIpc";
import {errorMessage} from "../api";
import Workforce from "./Workforce";
import {Button,Field,useCompanyGuard,useNavigate} from "./CompanyControls";
import {ProfileEditor} from "./ProfileEditor";
import {OperatingInstructions} from "./OperatingInstructions";
import {DatabaseRecovery} from "./DatabaseRecovery";
import {ProjectFiles} from "./ProjectFiles";
import {changedFields,latestCompany,normalizeProfile,rebaseDraft,type Draft} from "./companyProfile";
import "./CompanySettings.css";

export interface World {
  id: string;
  name: string;
  description: string;
  created_at: string;
  revision: number;
  archived: boolean;
  accent: string;
  profile: string;
}
interface ProjectLink {id:string;name:string;folder?:string|null}
interface Records {assigned:ProjectLink[]; available:ProjectLink[]; history:World[]}

export function WorldDetails({world,onChange}:{
  world:World;onChange:(updated:World)=>void;
}) {
  const navigate=useNavigate();
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [latest,setLatest]=useState<World|null>(null);
  const [confirmArchive,setConfirmArchive]=useState(false);
  const [error,setError]=useState("");
  const [status,setStatus]=useState("");
  const [pending,setPending]=useState("");
  const [reload,setReload]=useState(0);
  const [data,setData]=useState<Records|null>(null);
  const [loadError,setLoadError]=useState("");
  const [project,setProject]=useState("");
  const [newName,setNewName]=useState("");
  const [folderEdit,setFolderEdit]=useState<string|null>(null);
  const [folderDraft,setFolderDraft]=useState("");
  const [browsing,setBrowsing]=useState<string|null>(null);
  const settings=useRef<HTMLHeadingElement>(null);
  const workspace=useRef<HTMLHeadingElement>(null);
  const alert=useRef<HTMLDivElement>(null);
  const lock=useRef(false);
  const busy=!!pending;
  const hasProject=!!newName.trim();
  const projectError=newName.length&&!hasProject?"Enter a project name.":
    Array.from(newName.trim()).length>120?"Use up to 120 characters.":"";
  useCompanyGuard(!!(draft&&changedFields(draft).length)||hasProject,busy);

  useEffect(()=>{
    let current=true;
    const id=world.id;
    setLoadError("");
    setProject("");
    Promise.all([
      invoke<ProjectLink[]>("palace_world_projects",{id,available:false}),
      world.archived?Promise.resolve([]):invoke<ProjectLink[]>("palace_world_projects",{id,available:true}),
      invoke<World[]>("palace_world_history",{id}),
    ]).then(([assigned,available,history])=>{
      if(current)setData({assigned,available,history});
    }).catch(e=>{if(current)setLoadError(errorMessage(e))});
    return ()=>{current=false};
  },[world.id,world.revision,world.archived,reload]);

  function focusSettings(){
    if (!settingsOpen) {
      setSettingsOpen(true);
      return;
    }
    settings.current?.focus({preventScroll:true});
    settings.current?.scrollIntoView({block:"start"});
  }
  useEffect(()=>{
    if(settingsOpen){
      settings.current?.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  },[settingsOpen]);
  function backToWorkspace(){
    setSettingsOpen(false);
    workspace.current?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function clear(){
    setError("");
    setStatus("");
    setConfirmArchive(false);
  }
  async function run(key:string,action:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;
    setPending(key);
    setError("");
    setStatus("");
    try{await action()}
    catch(e){
      setError(errorMessage(e));
      requestAnimationFrame(()=>alert.current?.focus());
    } finally {lock.current=false;setPending("")}
  }

  function closeEditor(){
    setDraft(null);setLatest(null);clear();
    requestAnimationFrame(focusSettings);
  }
  function save(){
    if(!draft||latest)return;
    void run("save",async()=>{
      const updated=await invoke<World>("palace_configure_world",{
        id:draft.base.id,revision:draft.base.revision,config:normalizeProfile(draft.value),
      });
      onChange(updated);
      closeEditor();
      setStatus("Company settings saved · Version "+updated.revision);
    });
  }
  function refresh(){
    void run("refresh",async()=>{
      const [active,archived]=await Promise.all([false,true].map(archived=>
        invoke<World[]>("palace_list_worlds",{archived})));
      const saved=latestCompany(world,active,archived);
      setConfirmArchive(false);
      if(saved.archived&&hasProject)throw new Error("Copy or clear your new project name before reloading the archived company.");
      if(draft&&saved.revision!==draft.base.revision){
        setLatest(saved);
        setStatus("Version "+saved.revision+" is available. Compare your changes below.");
      } else {
        onChange(saved);
        setReload(n=>n+1);
        setStatus("Company details refreshed.");
      }
    });
  }
  function resolve(keep:boolean){
    if(!draft||!latest)return;
    onChange(latest);
    if(keep){
      setDraft(rebaseDraft(draft,latest));setLatest(null);
      setStatus("Review your edits before saving version "+(latest.revision+1)+".");
      requestAnimationFrame(focusSettings);
    }else closeEditor();
  }
  function assignment(id:string,attach:boolean){
    void run("assign:"+id,async()=>{
      await invoke("palace_assign_project",{id:world.id,project:id,attach});
      setStatus(attach?"Project linked to this company.":"Project unlinked from this company. Other companies keep their links.");
      setReload(n=>n+1);
    });
  }
  function archive(){
    void run("archive",async()=>{
      const updated=await invoke<World>("palace_archive_world",{
        id:world.id,revision:world.revision,archived:!world.archived,
      });
      setConfirmArchive(false);
      onChange(updated);
      if(!updated.archived)setStatus("Company restored.");
    });
  }

  return <article className="panel palace-panel company-workspace">
    <header className="workspace-heading">
      <div className="workspace-identity">
        <h2 ref={workspace} tabIndex={-1}><span aria-hidden="true" className="profile-chip" style={{backgroundColor:world.accent}}/>{world.name}</h2>
        {world.archived&&<small>Archived</small>}
      </div>
      {!settingsOpen&&<Button variant="ghost" onClick={focusSettings}><Settings2 size={16}/>Company settings</Button>}
    </header>
    <div className="workspace-body">
    <Workforce key={world.id} worldId={world.id} archived={world.archived} accent={world.accent}
      projectCount={data?.assigned.length} projects={data?.assigned??[]} onProjectsChanged={()=>setReload(n=>n+1)}/>
    </div>
    <section hidden={!settingsOpen} className="company-settings world-sheet" aria-labelledby="company-settings-title">
      <div className="settings-title">
        <h3 id="company-settings-title" ref={settings} tabIndex={-1}>Company settings</h3>
        <Button variant="ghost" onClick={backToWorkspace} disabled={busy}><ArrowLeft size={16}/>Back to workspace</Button>
      </div>
      {status&&<p role="status" className="settings-success">{status}</p>}
      {(error||loadError)&&<div ref={alert} tabIndex={-1} role="alert" className="settings-error">
        {error&&<p>{error}</p>}
        {loadError&&<p>Could not load projects and history. {loadError}</p>}
        <Button pending={pending==="refresh"} disabled={busy} onClick={refresh}>Reload latest</Button>
      </div>}
      <div className="settings-grid">
        <OperatingInstructions worldId={world.id} archived={world.archived}/>
        <DatabaseRecovery/>
        <section className="settings-card">
          <div className="settings-title">
            <h4>Company profile</h4>
            {!world.archived&&!draft&&<Button disabled={busy||hasProject} title={hasProject?"Create or clear your new project first.":undefined} onClick={()=>{
              clear();setDraft({base:world,value:normalizeProfile(world)});
            }}><Pencil size={15}/>Edit company</Button>}
          </div>
          {draft?<ProfileEditor draft={draft} pending={pending} latest={latest} onChange={setDraft}
            onSave={save} onCancel={()=>{if(latest)onChange(latest);closeEditor()}} resolve={resolve}/>:
            <dl className="company-facts">
              <dt>Company name</dt><dd>{world.name}</dd>
              <dt>Description</dt><dd>{world.description||"No description yet."}</dd>
              <dt>Organisation profile</dt><dd>{world.profile||"No profile yet."}</dd>
              <dt>Accent colour</dt><dd><span className="profile-chip" style={{backgroundColor:world.accent}}/>{world.accent}</dd>
            </dl>}
        </section>
        <section className="settings-card">
          <h4><FolderKanban size={17}/>Company projects</h4>
          <p>Link existing projects to this company. A project can also be linked to other companies.</p>
          <small>Unassigning a project puts this company's ready or review work on hold and removes its department responsibility. Other companies keep their links.</small>
          {!data&&!loadError&&<p role="status">Loading company records…</p>}
          {data&&<>
            {!world.archived&&<form className="project-fields" onSubmit={event=>{
              event.preventDefault();
              if(!hasProject||projectError||draft||busy)return;
              void run("create",async()=>{
                await invoke("company_create_project",{worldId:world.id,name:newName.trim()});
                setNewName("");setStatus("Project created and assigned.");setReload(n=>n+1);
              });
            }}>
              <Field label="New company project" error={projectError}>
                <input value={newName} required disabled={busy||!!draft} onChange={e=>setNewName(e.target.value)}/>
              </Field>
              <Button type="submit" pending={pending==="create"} disabled={busy||!!draft||!hasProject||!!projectError}>Create project</Button>
            </form>}
            {data.assigned.length?<ul className="assigned-list">{data.assigned.map(p=>
              <li key={p.id}><span>{p.name}{p.folder&&<small>Folder: {p.folder}</small>}</span>
                {!world.archived&&<Button variant="ghost" disabled={busy||!!draft} onClick={()=>{setFolderEdit(p.id);setFolderDraft(p.folder||"")}}> {p.folder?"Change folder":"Connect folder"}</Button>}
                {!world.archived&&p.folder&&<Button variant="ghost" aria-expanded={browsing===p.id} onClick={()=>setBrowsing(browsing===p.id?null:p.id)}>{browsing===p.id?"Hide files":"Browse files"}</Button>}
                {!world.archived&&<Button variant="ghost" disabled={busy||!!draft} pending={pending==="assign:"+p.id}
                  aria-label={"Unassign "+p.name} onClick={()=>navigate(()=>assignment(p.id,false))}>Unassign</Button>}
                {folderEdit===p.id&&<form onSubmit={event=>{event.preventDefault();navigate(()=>void run("folder:"+p.id,async()=>{await invoke("palace_set_project_folder",{worldId:world.id,project:p.id,folder:folderDraft});setFolderEdit(null);setStatus("Project folder saved. All companies linked to this project see the same folder.");setReload(n=>n+1)}))}}>
                  <label>Local project folder<input value={folderDraft} onChange={e=>setFolderDraft(e.target.value)} placeholder="D:\\Projects\\My project" disabled={busy}/></label>
                  <small>Enter an absolute existing folder path. Leave empty to disconnect it. This folder is shared by all companies linked to this project.</small>
                  <Button type="submit" disabled={busy} pending={pending==="folder:"+p.id}>Save folder</Button><Button type="button" disabled={busy} onClick={()=>setFolderEdit(null)}>Cancel</Button>
                </form>}
                {browsing===p.id&&p.folder&&!world.archived&&<ProjectFiles key={p.folder} worldId={world.id} projectId={p.id} projectName={p.name}/>}</li>)}
            </ul>:<p>No projects assigned.</p>}
            {!world.archived&&data.available.length>0&&<div className="project-fields">
              <Field label="Link an existing project">
                <select value={project} disabled={busy||!!draft} onChange={e=>setProject(e.target.value)}>
                  <option value="">Choose a project</option>
                  {data.available.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
                </select>
              </Field>
              <Button pending={pending==="assign:"+project} disabled={!project||busy||!!draft} onClick={()=>assignment(project,true)}>Assign project</Button>
            </div>}
            {draft&&<small>Finish editing the profile to change projects.</small>}
          </>}
        </section>
        <section className="settings-card">
          <h4><History size={17}/>Configuration history</h4>
          {data&&<details><summary>View history ({data.history.length})</summary>
            <ol>{data.history.map(row=><li key={row.revision}>
              <strong>Version {row.revision} · {row.name}</strong>
              <small>{row.archived?"Archived":"Active"} · {row.created_at} UTC</small>
              <p>{row.description}</p><p>{row.profile}</p>
              <small>Accent {row.accent}</small>
            </li>)}</ol>
          </details>}
        </section>
        <section className="settings-card">
          <h4><Archive size={17}/>Company lifecycle</h4>
          <p>{world.archived?"Archived":"Active"} · Version {world.revision}</p>
          <small>Created {world.created_at} UTC</small>
          {world.archived?<Button disabled={busy} pending={pending==="archive"} onClick={archive}>Restore company</Button>:
            confirmArchive?<div className="settings-callout">
              <p>Archive {world.name}? It will leave the active directory. Its projects and history will stay available when you restore it.</p>
              <div className="company-actions">
                <Button variant="danger" disabled={busy||hasProject} pending={pending==="archive"} onClick={()=>navigate(archive)}>Confirm archive</Button>
                <Button disabled={busy} onClick={()=>setConfirmArchive(false)}>Cancel</Button>
              </div>
            </div>:<>
              <Button variant="danger" disabled={busy||!!draft||hasProject} onClick={()=>{clear();setConfirmArchive(true)}}>Archive company</Button>
              {(hasProject||draft)&&<small>Finish editing before archiving this company.</small>}
            </>}
        </section>
      </div>
    </section>
  </article>;
}
