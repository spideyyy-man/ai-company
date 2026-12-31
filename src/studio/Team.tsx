import {useEffect, useState, useSyncExternalStore} from "react";
import {connectivity, loadRunPage} from "../connectIpc";
import {accountsApi} from "../connectAccounts";
import {allowCommands, autoRuns, commandsAllowed, companyAI, type AutoRun} from "../autoWork";
import type {ConnectedAccount, Execution, RunMetadata} from "../connectivityTypes";
import {DeviceSignIn} from "../components/DeviceSignIn";
import {GiveWork, type Run} from "../components/GiveWork";
import {ReviewCard, type DeskAction, type Work} from "../components/WorkDesk";
import type {Employee} from "../components/Workforce";
import {RunChanges} from "./RunChanges";

export type TeamProps = {visible: boolean; hidden: boolean; worldId: string; archived: boolean; project: {id: string; name: string}; employees: Employee[]; departments: {id: string; name: string}[]; heads: [string, string][]; board: Work[];
  busy: boolean; run: Run; act: DeskAction; onConnect: () => void; onDiff: (execution: string, path: string) => void; onRestored: () => void; onShow: () => void};

const outcome: Record<string, string> = {succeeded: "Finished", failed: "Did not finish", cancelled: "Stopped by you", timed_out: "Stopped after 2 hours", interrupted: "Cut off when the app closed", running: "Working", queued: "Waiting"};
const lasted = (r: RunMetadata) => {const s = (r.finished_at ?? r.started_at) - r.started_at; return s < 60 ? s + " s" : Math.round(s / 60) + " min"};
const clock = (since = Date.now()) => {const s = Math.max(0, Math.floor((Date.now() - since) / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0")};

function Live({job}: {job: AutoRun}) {
  const [, tick] = useState(0);
  useEffect(() => {const timer = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(timer)}, []);
  return <article className="team-card" data-state="working"><header><strong>{job.employee}</strong><span className="work-spinner" aria-hidden="true"/><small aria-hidden="true">{clock(job.since)}</small>
    <button type="button" disabled={job.stopping} onClick={() => void autoRuns.stop(job.workId)}>{job.stopping ? "Stopping…" : "Stop"}</button></header>
    <p>{job.title}</p>
    {!!job.log?.length && <ol className="team-steps" aria-label="Latest steps">{job.log.map((step, i) => <li key={i}>{step}</li>)}</ol>}</article>;
}

function Finished({run, worldId, onDiff, onRestored}: {run: RunMetadata} & Pick<TeamProps, "worldId" | "onDiff" | "onRestored">) {
  const [open, setOpen] = useState(false), [detail, setDetail] = useState<Execution | null>(null);
  useEffect(() => {if (open && !detail) connectivity("connectivity_execution_output", {worldId, executionId: run.id}).then(setDetail, () => {/* the changes still show */})}, [open]);
  const tokens = (detail?.input_tokens ?? 0) + (detail?.output_tokens ?? 0);
  return <details open={open} onToggle={e => setOpen(e.currentTarget.open)}><summary data-status={run.status}><strong>{run.work_title ?? "Task"}</strong><small>{run.employee_name} · {outcome[run.status] ?? run.status} · {lasted(run)}</small></summary>
    {open && <><RunChanges worldId={worldId} executionId={run.id} onOpen={path => onDiff(run.id, path)} onRestored={onRestored}/>
      {detail?.output.trim() && <pre>{detail.output.trim()}</pre>}
      {run.status !== "succeeded" && detail?.error && <pre>{detail.error}</pre>}
      {!!tokens && <small>{Intl.NumberFormat("en", {notation: "compact"}).format(tokens)} tokens{detail?.cost_usd != null && " · worth about $" + detail.cost_usd.toFixed(2) + " at pay-per-use prices"}</small>}</>}
  </details>;
}

/** Give work, watch it, look at what changed, accept it. */
export function Team(props: TeamProps) {
  const {visible, hidden, worldId, archived, project, employees, board, busy, act, onConnect, onDiff, onRestored, onShow} = props;
  const jobs = useSyncExternalStore(autoRuns.subscribe, autoRuns.list).filter(r => r.worldId === worldId && r.project === project.id);
  const [accounts, setAccounts] = useState<ConnectedAccount[] | null>(null), [none, setNone] = useState(false), [runs, setRuns] = useState<RunMetadata[]>([]), [commands, setCommands] = useState(() => commandsAllowed(worldId));
  const loadAccounts = () => accountsApi.list(worldId).then(setAccounts, () => {/* giving work reports the problem */});
  const states = jobs.map(j => j.workId + j.state).join();
  useEffect(() => {if (visible) {void loadAccounts(); setCommands(commandsAllowed(worldId))}}, [worldId, states, visible]);
  const revisions = board.map(w => w.id + w.revision).join();
  useEffect(() => {
    let live = true;
    loadRunPage(worldId, {limit: 60}).then(page => {if (live) setRuns(page.rows.filter(r => r.assignment_project_id === project.id))}, () => {});
    return () => {live = false};
  }, [worldId, project.id, revisions, states]);
  const mine = board.filter(w => w.project === project.id);
  const active = jobs.filter(j => j.state !== "ready"), shown = new Set(active.map(j => j.workId));
  const reviews = mine.filter(w => w.state === "review" && w.deliveries.length);
  const waiting = mine.filter(w => ["ready", "held"].includes(w.state) && !shown.has(w.id));
  const failed = active.filter(j => j.state === "failed"), working = active.filter(j => j.state !== "failed");
  const ai = accounts && companyAI(accounts, worldId);
  const person = (id: string) => employees.find(e => e.id === id);
  const lastRun = (work: string) => runs.find(r => r.work_id === work && r.status !== "running");
  const cancel = (w: Work) => void act("palace_work_action", {id: w.id, action: {kind: "cancel", revision: w.revision}}, "Cancelled “" + w.title + "”.", () => autoRuns.dismiss(w.id));
  const change = {onOpen: undefined, onRestored};

  return <aside className="studio-team" hidden={hidden} aria-label="Your team">
    {accounts && !ai && !archived && <section className="team-connect" aria-label="Connect an AI"><h4>Connect an AI</h4>
      <DeviceSignIn worldId={worldId} onConnected={() => void loadAccounts()} onNone={() => setNone(true)}/>
      <button type="button" className={none ? "primary-btn" : ""} onClick={onConnect}>{none ? "Sign in with Claude or ChatGPT" : "Another way"}</button></section>}
    {!archived && <GiveWork compact worldId={worldId} employees={employees} departments={props.departments} heads={props.heads} projects={[project]} board={board} busy={busy} run={props.run}/>}

    {!!(reviews.length + failed.length) && <h4>Needs you</h4>}
    {reviews.map(w => {const execution = w.deliveries[0].adapter.startsWith("cli-run:") ? w.deliveries[0].adapter.slice(8) : "";
      return <article key={w.id} className="team-card" data-state="review"><header><strong>{person(w.owner)?.name ?? "An employee"} finished</strong>{!!execution && <button type="button" onClick={onShow}>See it running</button>}</header>
        <p>{w.title}</p>
        <details open={w.deliveries[0].content.length < 700}><summary>What they say</summary><pre>{w.deliveries[0].content}</pre></details>
        {!archived && <ReviewCard {...{worldId, employees, busy, act}} work={w} onFile={path => onDiff(execution, path)} onRestored={onRestored}/>}</article>})}
    {failed.map(j => <article key={j.workId} className="team-card" data-state="failed"><header><strong>{j.employee} could not finish</strong><button type="button" aria-label={"Hide " + j.title} onClick={() => autoRuns.dismiss(j.workId)}>×</button></header>
      <p>{j.title}</p><p role="alert">{j.error}</p>
      {j.executionId && <RunChanges {...change} worldId={worldId} executionId={j.executionId} onOpen={path => onDiff(j.executionId!, path)}/>}
      <div className="company-actions">{/Connect an AI/.test(j.error ?? "") && <button type="button" onClick={onConnect}>Connect an AI</button>}
        <button type="button" className="primary-btn" onClick={() => void autoRuns.start(worldId, {id: j.workId, title: j.title, project: j.project}, {id: j.employeeId, name: j.employee}, j.note)}>Try again</button></div></article>)}

    {!!working.length && <h4>Working now</h4>}
    {working.map(j => j.state === "working" ? <Live key={j.workId} job={j}/> : <article key={j.workId} className="team-card"><header><strong>{j.employee}</strong><small>next in line</small><button type="button" onClick={() => void autoRuns.stop(j.workId)}>Remove</button></header><p>{j.title}</p></article>)}

    {!!waiting.length && <h4>Not running</h4>}
    {waiting.map(w => {
      const who = person(w.owner), last = lastRun(w.id), blocked = !!w.blockedBy?.length, able = who?.status === "active" && w.state === "ready" && !blocked;
      return <article key={w.id} className="team-card"><header><strong>{who?.name ?? "Nobody"}</strong><small>{blocked ? "waits for other work to be accepted" : w.state === "held" ? "on hold" : last ? (outcome[last.status] ?? last.status).toLowerCase() : "not started"}</small></header><p>{w.title}</p>
        {!archived && <div className="company-actions"><button type="button" disabled={busy} onClick={() => cancel(w)}>Cancel it</button>
          {!w.stages?.length && !able && !blocked && <select aria-label={"Give “" + w.title + "” to"} value="" disabled={busy} onChange={e => void act("palace_work_action", {id: w.id, action: {kind: "handoff", revision: w.revision, owner: e.target.value, contributor: null}}, "Handed over.")}>
            <option value="" disabled>Give it to…</option>{employees.filter(e => e.status === "active").map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>}
          {able && <button type="button" className="primary-btn" onClick={() => void autoRuns.start(worldId, {id: w.id, title: w.title, project: w.project}, who, w.deliveries.length ? w.reason : "")}>{last ? "Continue" : "Start"}</button>}</div>}</article>})}

    {!!runs.length && <h4>Earlier</h4>}
    <div className="team-history">{runs.filter(r => r.status !== "running" && !reviews.some(w => w.deliveries[0].adapter === "cli-run:" + r.id)).slice(0, 12).map(r => <Finished key={r.id} run={r} {...{worldId, onDiff, onRestored}}/>)}</div>
    {ai && <footer><small>Working with {ai.label}</small>
      {(ai.runtime === "claude_code" || (!ai.runtime && ai.provider_id === "anthropic")) && <label><input type="checkbox" checked={commands} onChange={e => {allowCommands(worldId, e.target.checked); setCommands(e.target.checked)}}/> Let Claude run commands on this computer without asking. Needed for it to test what it builds.</label>}</footer>}
  </aside>;
}
