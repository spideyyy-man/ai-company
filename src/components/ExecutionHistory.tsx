import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {connectivity,loadRunPage,ipc} from "../connectIpc";
import {errorMessage} from "../api";
import {executionSessions} from "../executionSession";
import {modeLabel,runtimeLabel,type Execution,type RunCursor,type RunMetadata,type RunPage,type RunQuery} from "../connectivityTypes";
import {EmptyState,Feedback} from "./ConnectivityFeedback";
import {Button,Field} from "./CompanyControls";
import {activeRun,duration,nextCursor,secondsLabel,timeLabel} from "./runHistory";
import "./ExecutionHistory.css";

interface Props {
  worldId:string;
  employees?:{id:string;name:string}[];
  board?:{id:string;title:string}[];
  employeeId?:string;
  workId?:string;
  runId?:string;
  compact?:boolean;
  onWork?:(id:string,runId:string)=>void;
  onEmployee?:(id:string,runId:string)=>void;
  onClearFilter?:()=>void;
  onRun?:(id:string)=>void;
}
const statusLabel=(raw:string)=>raw.replaceAll("_"," ");
function RunIdentity({id}:{id:string}){
  return <code className="run-identity" title={id}>{id}</code>;
}
function Timer({run}:{run:RunMetadata}){
  const [now,tick]=useState(Date.now);
  const running=run.status==="running";
  useEffect(()=>{
    if(!running||run.started_at==null)return;
    const timer=window.setInterval(()=>tick(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[running,run.started_at]);
  const elapsed=duration(run,now);
  return <time data-kind={running?"elapsed":"duration"} dateTime={elapsed==null?undefined:"PT"+elapsed+"S"}>{secondsLabel(elapsed)}</time>;
}

export function ExecutionOutput({run}:{run:Execution}){
  const [term,setTerm]=useState("");
  const [matchIndex,setMatchIndex]=useState(0);
  const outputRef=useRef<HTMLPreElement>(null);
  const output=run.output??"";
  const matches=useMemo(()=>{
    const needle=term.trim().toLocaleLowerCase();
    if(!needle)return [];
    const haystack=output.toLocaleLowerCase();
    const found:number[]=[];
    let offset=0;
    while(offset<haystack.length){
      const at=haystack.indexOf(needle,offset);
      if(at<0)break;
      found.push(at);
      offset=at+needle.length;
    }
    return found;
  },[output,term]);
  const current=matches.length?Math.min(matchIndex,matches.length-1):0;
  useEffect(()=>{
    if(!matches.length)return;
    outputRef.current?.querySelector<HTMLElement>('[data-current="true"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
  },[current,matches]);
  const changeMatch=(delta:number)=>setMatchIndex((current+delta+matches.length)%matches.length);
  const renderOutput=()=>{
    if(!matches.length)return output;
    const length=term.trim().length;
    const pieces:React.ReactNode[]=[];
    let start=0;
    matches.forEach((position,index)=>{
      pieces.push(output.slice(start,position));
      pieces.push(<mark key={position} data-current={index===current}>{output.slice(position,position+length)}</mark>);
      start=position+length;
    });
    pieces.push(output.slice(start));
    return pieces;
  };
  return <>
    <div className="connect-toolbar">
      <span className="connect-status" data-status={run.status}>{statusLabel(run.status)}</span>
      <span>Exit code: {run.exit_code ?? (activeRun(run)?"Pending":"Unavailable")}</span>
    </div>
    {run.error&&<div><h5>Error details</h5><pre className="connect-output">{run.error}</pre></div>}
    {run.output?<div><h5>Output</h5><div className="run-output-search">
      <label htmlFor={`run-search-${run.id}`}>Find in output</label>
      <input id={`run-search-${run.id}`} type="search" value={term} onChange={e=>{setTerm(e.target.value);setMatchIndex(0)}} onKeyDown={e=>{if(e.key==="Enter"&&matches.length){e.preventDefault();changeMatch(e.shiftKey?-1:1)}}} placeholder="Search captured output" />
      <span role="status" aria-live="polite">{term.trim()?matches.length?`${current+1} of ${matches.length}`:"No matches":""}</span>
      <button type="button" disabled={!matches.length} onClick={()=>changeMatch(-1)} aria-label="Previous match">Previous</button>
      <button type="button" disabled={!matches.length} onClick={()=>changeMatch(1)} aria-label="Next match">Next</button>
    </div><pre ref={outputRef} className="connect-output">{renderOutput()}</pre></div>:
      <EmptyState>{activeRun(run)?"Waiting for output.":"No output was returned."}</EmptyState>}
    <small>{run.output_truncated===true?"Output was truncated at 512 KiB.":run.output_truncated===false?"Output capture is complete.":"Output completeness is unknown."} {run.error_truncated===true?"Error details were truncated.":run.error_truncated===false?"Error capture is complete.":"Error capture completeness is unknown."}</small>
  </>;
}

function RunDetail({run,props,refresh,revision}:{run:RunMetadata;props:Props;refresh:()=>void;revision:number}){
  const {worldId,onWork,onEmployee}=props;
  const [snapshot,setSnapshot]=useState<Execution|null>(null);
  const [error,setError]=useState("");
  const [stopError,setStopError]=useState("");
  const [submission,setSubmission]=useState<"idle"|"pending"|"submitted">("idle");
  const [submissionError,setSubmissionError]=useState("");
  const [stop,setStop]=useState<"ready"|"pending"|"confirmed">("ready");
  const stopping=useRef(false);
  useEffect(()=>{
    let live=true;
    let timer:number|undefined;
    async function read(){
      try{
        const current=await connectivity("connectivity_execution_output",{worldId,executionId:run.id});
        if(!live)return;
        setSnapshot(current);
        setError("");
        if(current.status!==run.status && activeRun(run))refresh();
      }catch(e){
        if(live)setError(errorMessage(e));
      }finally{
        if(live&&activeRun(run))timer=window.setTimeout(read,3000);
      }
    }
    void read();
    return ()=>{live=false;window.clearTimeout(timer)};
  },[worldId,run.id,run.status,revision]);

  async function cancel(){
    if(stopping.current||run.status!=="running")return;
    stopping.current=true;
    setStop("pending");
    setStopError("");
    try{
      await connectivity("connectivity_cancel_cli_execution",{worldId,executionId:run.id});
      setStop("confirmed");
    }catch(e){
      stopping.current=false;
      setStop("ready");
      setStopError(errorMessage(e));
    }
    refresh();
  }

  return <div className="run-detail">
    <div className="run-links">
      {run.work_id&&onWork&&run.work_title&&<Button onClick={()=>onWork(run.work_id!,run.id)}>Open assignment</Button>}
      {run.owner_id&&onEmployee&&run.owner_name&&run.employee_id!==run.owner_id&&<Button onClick={()=>onEmployee(run.owner_id!,run.id)}>Owner: {run.owner_name}</Button>}
      {run.employee_id&&onEmployee&&run.employee_name&&
        <Button onClick={()=>onEmployee(run.employee_id!,run.id)}>Executed by: {run.employee_name}</Button>}
    </div>
    {run.status==="succeeded"&&run.work_id&&onWork&&<div>
      <p>Submit this output to the assignment for review. A successful run does not approve the work.</p>
      <Button disabled={submission!=="idle"} onClick={()=>{setSubmission("pending");setSubmissionError("");
        void ipc("palace_submit_run",{worldId,executionId:run.id}).then(()=>setSubmission("submitted"))
          .catch(e=>{setSubmissionError(errorMessage(e));setSubmission("idle")});}}>
        {submission==="pending"?"Submitting…":submission==="submitted"?"Submitted for review":"Submit output for review"}
      </Button>
      <Feedback error={submissionError}/>
      {submission==="submitted"&&<p role="status">Output submitted. Open the assignment to review it.</p>}
    </div>}
    <dl className="connect-metadata">
      <div><dt>Execution</dt><dd><code>{run.id}</code></dd></div>
      <div><dt>Assignment</dt><dd>{run.work_id?run.work_title??"Assignment unavailable":"Director task"}</dd></div>
      {run.work_id&&<div><dt>Assignment at start</dt><dd>{run.assignment_revision==null ? "Revision unavailable for this older run" : <>{run.assignment_title_at_start} · Revision {run.assignment_revision}{run.assignment_revision_current==null ? " · Assignment unavailable" : run.assignment_revision_current!==run.assignment_revision ? " · Assignment has changed since this run" : " · Current revision"}</>}</dd></div>}
      {run.assignment_criteria_at_start&&<div><dt>Criteria at start</dt><dd>{run.assignment_criteria_at_start}</dd></div>}
      {run.work_id&&<div><dt>Current owner</dt><dd>{run.owner_name??run.owner_id??"Unavailable"}</dd></div>}
      <div><dt>Executed by</dt><dd>{run.employee_name??run.employee_id??(run.work_id?"Unavailable":"Director")}</dd></div>
      <div><dt>Account</dt><dd>{run.account_label??"Account removed or unavailable"}<code className="connect-account-id">{run.account_id}</code></dd></div>
      <div><dt>Runtime</dt><dd>{runtimeLabel(run.runtime)}</dd></div>
      <div><dt>Permission</dt><dd>{modeLabel(run.permission_mode)}</dd></div>
      <div><dt>Working directory</dt><dd><code>{run.working_directory||"Unavailable"}</code></dd></div>
      <div><dt>Started</dt><dd>{timeLabel(run.started_at)}</dd></div>
      <div><dt>Completed</dt><dd>{activeRun(run)?"Pending":timeLabel(run.finished_at)}</dd></div>
      {run.status!=="queued"&&<div><dt>{run.status==="running"?"Elapsed":"Duration"}</dt><dd><Timer run={run}/></dd></div>}
    </dl>
    {run.status==="running"&&<>
      <Feedback error={stopError}/>
      {stop==="confirmed"?<p role="status">Process stopped. Saving the final record…</p>:
        <Button variant="danger" pending={stop==="pending"} onClick={()=>void cancel()}>{stop==="pending"?"Stopping execution…":"Cancel execution"}</Button>}
    </>}
    <Feedback error={error} retry={refresh}/>
    {snapshot?.status===run.status?<ExecutionOutput run={snapshot}/>:!error&&<p role="status">Loading execution output…</p>}
  </div>;
}

type Filters=Pick<RunQuery,"accountId"|"employeeId"|"runtime"|"status">;
const empty:RunPage={rows:[],has_more:false};
export function ExecutionHistory(props:Props){
  const {worldId,workId,employeeId,runId,compact}=props;
  return <History key={JSON.stringify([worldId,workId,employeeId,runId,compact])} {...props}/>;
}
function History(props:Props){
  const {worldId,workId,employeeId,runId,compact,onClearFilter,onRun}=props;
  const session=useSyncExternalStore(executionSessions.subscribe,()=>executionSessions.get(worldId));
  const [filters,setFilters]=useState<Filters>({});
  const [cursors,setCursors]=useState<RunCursor[]>([]);
  const [opened,open]=useState(runId??"");
  const [revision,reload]=useState(0);
  const [page,setPage]=useState<RunPage>(empty);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [accounts,setAccounts]=useState<{id:string;label:string}[]>([]);
  const {rows,has_more}=page;
  const refresh=()=>reload(n=>n+1);
  const query=useMemo(()=>({
    limit:compact?5:25,...filters,workId,employeeId:employeeId||filters.employeeId,runId,before:cursors.at(-1)
  }),[filters,cursors,workId,employeeId,runId,compact]);
  useEffect(()=>{
    if(compact||runId)return;
    let live=true;
    connectivity("connectivity_accounts",{worldId}).then(values=>{if(live)setAccounts(values)})
      .catch(()=>{if(live)setAccounts([])});
    return ()=>{live=false};
  },[worldId,compact,runId,revision]);

  useEffect(()=>{
    let live=true;
    let timer:number|undefined;
    let active=session.pending;
    async function read(){
      try {
        const result=await loadRunPage(worldId,query);
        if(!live)return;
        if(!Array.isArray(result?.rows))throw new Error("Run history is unavailable.");
        active=session.pending||result.rows.some(activeRun);
        setPage(result);
        setError("");
      }catch(e){if(live)setError(errorMessage(e))}
      finally{
        if(live){
          setBusy(false);
          if(active)timer=window.setTimeout(read,3000);
        }
      }
    }
    setBusy(true);
    void read();
    return ()=>{live=false;window.clearTimeout(timer)};
  },[query,worldId,revision,session.revision,session.pending]);

  function changePage(next:RunCursor[]){
    setPage(empty);setCursors(next);open("");setBusy(true);setError("");
  }
  function changeFilter(next:Filters){setFilters(next);changePage([])}
  const filtered=Object.values(filters).some(Boolean);
  const groups={
    employeeId:new Map((props.employees??[]).map(p=>[p.id,p.name])),
    accountId:new Map(accounts.map(a=>[a.id,a.label])),
    runtime:new Map(["codex","claude_code","gemini"].map(k=>[k,runtimeLabel(k)])),
    status:new Map(["queued","running","succeeded","failed","cancelled","timed_out","interrupted"].map(k=>[k,statusLabel(k)]))
  };
  for(const r of rows){
    if(r.employee_id)groups.employeeId.set(r.employee_id,r.employee_name??r.employee_id);
    if(r.account_id)groups.accountId.set(r.account_id,r.account_label??r.account_id);
  }
  const labels={employeeId:"employee",accountId:"account",runtime:"runtime",status:"status"};
  return <section className={"run-history"+(compact?" compact-history":"")} aria-label={compact?"Run attempts":"Execution history"}>
    <header className="connect-toolbar">
      <div><h4>{compact?"Run attempts":"Runs"}</h4>
        <small>{runId?"Selected run":employeeId?"Executed by this worker, newest first":workId?"Attempts for this assignment, newest first":"Saved runs for this company, newest first"}</small>
      </div>
      <div className="run-links">
        {onClearFilter&&(workId||employeeId||runId)&&<Button onClick={onClearFilter}>Show all runs</Button>}
        <Button disabled={busy} onClick={refresh}>Refresh history</Button>
      </div>
    </header>
    {!compact&&!runId&&<fieldset className="run-filters">
      <legend>Filter runs</legend>
      {(Object.keys(labels) as (keyof Filters)[]).map(key=>{
        if(key==="employeeId"&&employeeId)return null;
        const label=labels[key];
        const value=filters[key]||"";
        if(value&&!groups[key].has(value))groups[key].set(value,value);
        return <Field key={key} label={label.charAt(0).toUpperCase()+label.slice(1)}>
          <select aria-label={"Filter by "+label} value={value} onChange={e=>changeFilter({...filters,[key]:e.target.value||undefined})}>
            <option value="">All</option>
            {Array.from(groups[key],([id,title])=><option key={id} value={id}>{title}</option>)}
          </select>
        </Field>;
      })}
      <Button variant="ghost" disabled={!filtered} onClick={()=>changeFilter({})}>Clear filters</Button>
    </fieldset>}
    <Feedback error={error} retry={refresh} busy={busy?"Loading history.":""}/>
    {!busy&&!error&&!rows.length&&<EmptyState>{runId?"This run is unavailable in the selected company.":filtered?"No runs match these filters.":workId||employeeId?"No saved runs yet.":"Run an assigned task to see its execution record here."}</EmptyState>}
    {rows.map(run=>{
      const title=run.work_id?run.work_title||run.work_id:"Director task";
      const caption=<span className="run-caption">
        {(!compact||!workId)&&<><span>{title}</span><span className="run-divider"> / </span></>}
        <span className="run-runtime">{runtimeLabel(run.runtime)}</span><span className="run-divider"> / </span>
        <span className="run-outcome" data-status={run.status}>{statusLabel(run.status)}</span>
      </span>;
      return compact&&onRun?<div key={run.id} className="run-row">
        <div><strong>{caption}</strong><small>{timeLabel(run.started_at)} · {run.employee_name||run.employee_id||(run.work_id?"Unavailable":"Director")}
          {run.status!=="queued"&&<> · <Timer run={run}/></>}</small><RunIdentity id={run.id}/></div>
        <Button onClick={()=>onRun(run.id)}>Open run</Button>
      </div>:<details key={run.id} open={opened===run.id}>
        <summary onClick={event=>{event.preventDefault();open(opened===run.id?"":run.id)}}>
          <span>{caption}</span> <small>{timeLabel(run.started_at)} · <RunIdentity id={run.id}/></small>
        </summary>
        {opened===run.id&&<RunDetail run={run} props={props} revision={revision} refresh={refresh}/>}
      </details>;
    })}
    {(!!cursors.length||has_more)&&<nav className="run-links" aria-label="History pages">
      <Button disabled={busy||!cursors.length} onClick={()=>changePage(cursors.slice(0,-1))}>Newer runs</Button>
      <small>Page {cursors.length+1}</small>
      <Button disabled={busy||!has_more||!rows.length} onClick={()=>changePage([...cursors,nextCursor(rows[rows.length-1])])}>Older runs</Button>
    </nav>}
  </section>;
}
