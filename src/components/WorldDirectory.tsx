import {countLabel} from "./countLabel";
import {Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode} from "react";
import {ArrowUpRight, Eye, Search} from "lucide-react";
import {ipc} from "../connectIpc";
import {hasWebGL} from "../scene/palette";
import {directoryPages,planProperties,propertySummary} from "../scene/worldDirectory";
import type {World} from "./WorldDetails";
import "./WorldDirectory.css";

const Atlas = lazy(()=>import("./WorldAtlas"));
class AtlasBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed ? <p role="status">The 3D overview is unavailable. Open a company from the list.</p> : this.props.children}
}

function Counts({id}:{id:string}) {
  const [summary,setSummary]=useState<ReturnType<typeof propertySummary>>();
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let live=true;
    setFailed(false);
    Promise.all([
      ipc<Parameters<typeof propertySummary>[0]>("campus_snapshot",{worldId:id,previous:null}),
      ipc<unknown[]>("palace_world_projects",{id,available:false}),
    ]).then(([snapshot,projects])=>{
      if(live)setSummary(propertySummary(snapshot,projects));
    }).catch(()=>{if(live)setFailed(true)});
    return ()=>{live=false};
  },[id,attempt]);
  if(failed)return <p role="status">Counts unavailable. <button onClick={()=>retry(n=>n+1)}>Retry counts</button></p>;
  return <p role="status">{summary
    ? `${countLabel(summary.departments,"department")} · ${countLabel(summary.employees,"employee")} · ${countLabel(summary.projects,"assigned project")} · ${countLabel(summary.assignments,"open assignment")}`
    : "Loading company counts…"}</p>;
}

interface Props {
  worlds: World[];
  archived: boolean;
  disabled: boolean;
  open: (id:string)=>void;
  setArchived: (value:boolean)=>void;
  create: ()=>void;
  initialId: string | null;
  /** The new-company card, shown over the map while you add one. */
  builder?: ReactNode;
}

export function WorldDirectory({worlds,archived,disabled,open,setArchived,create,initialId,builder}:Props) {
  const [search,setSearch]=useState("");
  const plots=useMemo(()=>planProperties(worlds),[worlds]);
  const pages=useMemo(()=>directoryPages(worlds,plots,archived,search),[worlds,plots,archived,search]);
  const [page,setPage]=useState(()=>Math.max(0,pages.findIndex(rows=>rows.some(row=>row.id===initialId))));
  const current=Math.min(page,Math.max(0,pages.length-1));
  const rows=pages[current] ?? [];
  const [preview,highlight]=useState(initialId);
  const [inspected,inspect]=useState<string|null>(null);
  const selected=rows.find(row=>row.id===preview) ?? rows[0];
  const [showMap,toggle]=useState(true);
  const gl=!archived && hasWebGL();
  function navigate(index:number) {
    setPage(index);
    inspect(null);
    highlight(null);
  }
  return <section className="world-directory" aria-labelledby="directory-heading">
    <div className="world-tools">
      <h2 id="directory-heading">{archived?"Archived companies":"Your companies"}</h2>
      <button disabled={disabled} onClick={()=>setArchived(!archived)}>{archived?"Active companies":"Archived companies"}</button>
      {!archived&&<button disabled={disabled} onClick={create}>New company</button>}
    </div>
    {builder&&<div className="world-builder">{builder}</div>}
    {worlds.some(w=>w.archived===archived)?<>
      <div className="world-tools">
        <label><Search size={16} aria-hidden="true"/>
          <input type="search" aria-label="Find a company" placeholder="Find a company" value={search}
            onChange={event=>{setSearch(event.target.value);navigate(0)}}/>
        </label>
        {gl&&<button aria-pressed={showMap} onClick={()=>toggle(value=>!value)}>{showMap?"Hide map":"Show map"}</button>}
        {pages.length>1&&<nav aria-label="World pages">
          <button disabled={!current} onClick={()=>navigate(current-1)}>Previous</button>
          <span> {current+1} / {pages.length} </span>
          <button disabled={current===pages.length-1} onClick={()=>navigate(current+1)}>Next</button>
        </nav>}
      </div>
      {!selected?<p role="status">No companies match this search. <button onClick={()=>setSearch("")}>Clear search</button></p>:
        <div className="world-content">
          {gl&&showMap&&<AtlasBoundary><Suspense fallback={<p role="status">Opening district…</p>}>
            <Atlas worlds={rows} plots={plots} selected={selected.id} highlight={id=>{if(!inspected)highlight(id)}}
              disabled={disabled} open={open} add={current===pages.length-1&&!search?create:undefined} nextPlot={worlds.length}/>
          </Suspense></AtlasBoundary>}
          <div className="world-directory-list">
            <ul aria-label="Companies">
              {rows.map(world=>{
                const place=plots.get(world.id)!;
                return <li key={world.id} data-selected={selected.id===world.id} style={{borderLeftColor:place.accent}}>
                  <button disabled={disabled} onClick={()=>open(world.id)} onFocus={()=>{highlight(world.id);inspect(null)}}
                    onMouseEnter={()=>{if(!inspected)highlight(world.id)}}>
                    <span>{world.name}</span><ArrowUpRight size={16} aria-hidden="true"/>
                  </button>
                  {!archived&&<button aria-label={`Inspect company ${place.plot+1}`} aria-description={world.name} title="Inspect company" aria-pressed={inspected===world.id}
                    onClick={()=>{highlight(world.id);inspect(inspected===world.id?null:world.id)}}>
                    <Eye size={17} aria-hidden="true"/>
                  </button>}
                </li>;
              })}
            </ul>
            <aside aria-label="Company details" className="world-inspection">
              <small>{archived?"Archived":"Campus " + (plots.get(selected.id)!.plot+1)}</small>
              <h3>{selected.name}</h3>
              <p>{selected.description || selected.profile || "No description yet."}</p>
              {selected.description&&selected.profile&&<p>{selected.profile}</p>}
              {inspected===selected.id?<Counts key={selected.id} id={selected.id}/>:!archived&&
                <button onClick={()=>inspect(selected.id)}>View company counts</button>}
            </aside>
          </div>
        </div>}
    </>:<p>{archived?"No archived worlds.":"Create a company below."}</p>}
  </section>;
}
