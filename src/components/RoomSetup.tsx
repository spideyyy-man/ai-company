import {useState} from "react";
import {ipc as invoke} from "../connectIpc";
import {OperatingInstructions} from "./OperatingInstructions";
import {profileFor, suggestName} from "./QuickHire";
import {departmentHead} from "./assignWork";
import type {Department, Employee} from "./Workforce";
import type {Run} from "./GiveWork";

// Common teams with the first job each one usually needs; a custom name is always allowed.
export const teamTemplates = [
  ["Engineering", "Software engineer"], ["Design", "Product designer"], ["Marketing", "Marketing specialist"],
  ["Sales", "Sales lead"], ["Finance", "Finance analyst"], ["Operations", "Operations coordinator"],
  ["Customer support", "Support specialist"], ["Research", "Research analyst"], ["Legal", "Legal advisor"], ["People & hiring", "People partner"],
] as const;

export function unusedTemplates(departments: {name: string}[]) {
  const taken = new Set(departments.map(d => d.name.trim().toLocaleLowerCase()));
  return teamTemplates.filter(([name]) => !taken.has(name.toLocaleLowerCase()));
}

type Props = {worldId: string; departments: Department[]; employees: Employee[]; heads: [string, string][]; busy: boolean; run: Run; departmentId?: string; onCreated?: (id: string) => void};

/** Add a department in one click, or set up the room you are standing in. */
export function RoomSetup(props: Props) {
  return props.departmentId ? <RoomSettings {...props} departmentId={props.departmentId}/> : <AddDepartment {...props}/>;
}

function AddDepartment({worldId, departments, employees, busy, run, onCreated}: Props) {
  const [custom, setCustom] = useState(""), [staff, setStaff] = useState(true);
  function create(name: string, job: string) {
    const id = crypto.randomUUID(), person = suggestName(employees.map(e => e.name));
    void run(async () => {
      await invoke("palace_create_department", {worldId, id, name});
      if (!staff) return;
      const hired = await invoke<Employee>("palace_save_employee", {worldId, id: crypto.randomUUID(), revision: 0, profile: {name: person, role: job, departmentId: id, capacity: 2, ...profileFor(job, name)}});
      await invoke("palace_transition_employee", {worldId, id: hired.id, revision: hired.revision, status: "active", reason: "Started working when the department opened."});
    }, staff ? `${name} is open. ${person} (${job}) started working there.` : `${name} is open.`, () => {setCustom(""); onCreated?.(id)});
  }
  const choices = unusedTemplates(departments.filter(d => !d.archived));
  return <section className="room-setup" aria-label="Add a department"><fieldset disabled={busy}><legend>Add a department</legend>
    <p>Pick a team. It gets its own room in the 3D office.</p>
    <div className="room-templates">{choices.map(([name, job]) =>
      <button key={name} type="button" onClick={() => create(name, job)}>{name}<small>{staff ? "with a " + job.toLocaleLowerCase() : "empty room"}</small></button>)}</div>
    <label className="quick-hire-start"><input type="checkbox" checked={staff} onChange={e => setStaff(e.target.checked)}/> Hire a first person who starts working now</label>
    <form onSubmit={e => {e.preventDefault(); if (custom.trim()) create(custom.trim(), "Specialist")}}>
      <label>Or name your own<input maxLength={100} value={custom} placeholder="e.g. Partnerships" onChange={e => setCustom(e.target.value)}/></label>
      <button disabled={!custom.trim()}>Add {custom.trim() || "department"}</button>
    </form>
  </fieldset></section>;
}

function RoomSettings({worldId, departments, employees, heads, busy, run, departmentId}: Props & {departmentId: string}) {
  const room = departments.find(d => d.id === departmentId);
  const [name, setName] = useState(room?.name ?? ""), [closing, confirmClose] = useState(false);
  if (!room) return <p>This department no longer exists.</p>;
  const team = employees.filter(e => e.departmentId === room.id && e.status !== "retired");
  const head = departmentHead(team, room.id, heads);
  const save = (archived: boolean, message: string) => void run(() => invoke("palace_configure_department", {worldId, id: room.id, revision: room.revision, name: name.trim(), archived}), message);
  return <section className="room-setup" aria-label={"Set up " + room.name}><fieldset disabled={busy}><legend>Set up {room.name}</legend>
    <form onSubmit={e => {e.preventDefault(); if (name.trim() && name.trim() !== room.name) save(false, "Renamed to " + name.trim() + ".")}}>
      <label>Room name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)}/></label>
      <button disabled={!name.trim() || name.trim() === room.name}>Rename</button>
    </form>
    {team.length > 0 && <label>Head of {room.name}<select value={head?.id ?? ""} onChange={e => void run(() => invoke("palace_set_department_head", {worldId, departmentId: room.id, employeeId: e.target.value}), e.target.value ? (team.find(p => p.id === e.target.value)?.name ?? "") + " now leads " + room.name + "." : "Head removed.")}>
      <option value="">No head chosen</option>{team.map(p => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
    </select></label>}
    <details><summary>How this team works</summary><OperatingInstructions worldId={worldId} departmentId={room.id} archived={false}/></details>
    {closing ? <div className="settings-callout"><p>Close {room.name}? {team.length ? `Its ${team.length} people keep their records.` : ""} You can reopen it from Departments.</p>
      <button className="danger-btn" onClick={() => save(true, room.name + " is closed.")}>Close room</button> <button onClick={() => confirmClose(false)}>Keep it open</button></div>
      : <button onClick={() => confirmClose(true)}>Close this room…</button>}
  </fieldset></section>;
}
