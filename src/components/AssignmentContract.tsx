import {useMemo, useRef, useState} from "react";
import {Button, Field, useCompanyGuard} from "./CompanyControls";
import {blockers, excludedDependencies, limits, readContract, unavailableSelections, validateText, type ContractText} from "./assignmentContract";
import type {DeskAction, Work} from "./WorkDesk";
import "./AssignmentContract.css";

type FieldsProps = { board:Work[]; base?:Pick<Work,"id"|"title"|"criteria"|"details">; route?:boolean };

export function ContractFields({board,base,route=false}:FieldsProps) {
  const d=base?.details;
  const [query,search]=useState("");
  const [selected,setSelected]=useState<string[]>(d?.dependencies??[]);
  const excluded=useMemo(()=>base ? excludedDependencies(base.id,board) : new Set<string>(),[base,board]);
  const candidates=board.filter(w=>!excluded.has(w.id));
  const unavailable=unavailableSelections(selected,candidates);
  const prefix=(label:string)=>route?"Route "+label.toLowerCase():label;
  const matching=(w:Work)=>w.title.toLowerCase().includes(query.trim().toLowerCase());
  function control(name:keyof ContractText) {
    return {
      name,required:name!=="inputs",
      onInput:(e:React.FormEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
        e.currentTarget.setCustomValidity(validateText(name,e.currentTarget.value));
      },
    };
  }
  return <>
    <Field label={route?"Route title":"Brief title"}>
      <input {...control("title")} defaultValue={base?.title} placeholder="Name the outcome"/>
    </Field>
    <Field label={prefix("Priority")} hint="For planning only. This does not schedule a run.">
      <select name="priority" defaultValue={d?.priority??"normal"}>
        <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
      </select>
    </Field>
    <Field label={prefix("Objective")}>
      <textarea {...control("brief")} rows={3} defaultValue={d?.brief} placeholder="Describe the change and who it helps."/>
    </Field>
    <Field label={prefix("Expected deliverable")}>
      <textarea {...control("deliverable")} rows={3} defaultValue={d?.deliverable} placeholder="What should the owner submit for review?"/>
    </Field>
    <Field label={prefix("Acceptance criteria")} hint="Use one verifiable condition per line.">
      <textarea {...control("criteria")} rows={3} defaultValue={base?.criteria} placeholder="What must be true for you to accept the work?"/>
    </Field>
    <Field label={prefix("Input references")} hint="Optional. Text is shared with the worker. Keep secrets out.">
      <textarea {...control("inputs")} rows={3} defaultValue={d?.inputs} placeholder="Project paths, issue references or context"/>
    </Field>
    {unavailable.length>0&&<div className="assignment-invalid" role="alert">
      <input type="hidden" name="invalidDependency" value="true"/>
      <p>Some prerequisites are no longer available or would create a cycle. Remove them to save.</p>
      {unavailable.map(id=><Button key={id} onClick={()=>setSelected(selected.filter(item=>item!==id))}>
        Remove {board.find(w=>w.id===id)?.title??"unavailable prerequisite"}
      </Button>)}
    </div>}
    <details className="assignment-deps">
      <summary>{prefix("Dependencies")} <small>· {selected.length} selected</small></summary>
      <p>Each prerequisite must be accepted before work can run. Choose up to 32.</p>
      {candidates.length>6&&<Field label="Filter dependencies"><input type="search" value={query} onChange={e=>search(e.target.value)}/></Field>}
      {!candidates.some(matching)&&<p>{query?"No matching assignments.":"No eligible prerequisites."}</p>}
      <div className="assignment-options">
        {candidates.map(w=>{
          const checked=selected.includes(w.id);
          return <label key={w.id} hidden={!matching(w)}>
            <input type="checkbox" name="dependency" value={w.id} checked={checked}
              aria-label={"Depends on: "+w.title} disabled={!checked&&selected.length>=32}
              onChange={()=>setSelected(checked?selected.filter(id=>id!==w.id):[...selected,w.id])}/>
            <span>{w.title}</span><small>{w.state}</small>
          </label>;
        })}
      </div>
    </details>
  </>;
}

// Validate programmatically prepared values as well as direct keyboard input.
export function checkedContract(form:HTMLFormElement) {
  const data=new FormData(form);
  if(data.has("invalidDependency")){
    form.querySelector<HTMLButtonElement>(".assignment-invalid button")?.focus();
    return null;
  }
  for(const key of Object.keys(limits) as (keyof ContractText)[]){
    const field=form.elements.namedItem(key);
    if(field instanceof HTMLInputElement||field instanceof HTMLTextAreaElement){
      field.setCustomValidity(validateText(key,field.value));
      if(!field.reportValidity())return null;
    }
  }
  return readContract(data);
}

export function AssignmentContract({work,board,canEdit,busy,act}:{
  work:Work;board:Work[];canEdit:boolean;busy:boolean;act:DeskAction;
}) {
  const [base,edit]=useState<Work|null>(null);
  const toggle=useRef<HTMLDivElement>(null);
  const blocking=blockers(work,board);
  const d=work.details;
  const stale=base&&base.revision!==work.revision;
  useCompanyGuard(!!base,busy&&!!base);
  function close(){
    edit(null);
    requestAnimationFrame(()=>toggle.current?.focus());
  }
  return <div className="assignment-contract">
    <div className="assignment-meta" ref={toggle} tabIndex={-1}>
      {d ? <small>Contract v{d.version} · Revision {work.revision} · {d.priority} priority</small>
        : <small>Legacy brief · Revision {work.revision}</small>}
      {canEdit&&!base&&<Button disabled={busy} onClick={()=>edit(work)}>Edit assignment</Button>}
    </div>
    {d&&<dl>
      <div><dt>Objective</dt><dd>{d.brief}</dd></div>
      <div><dt>Expected deliverable</dt><dd>{d.deliverable}</dd></div>
      {d.inputs&&<div><dt>Input references</dt><dd>{d.inputs}</dd></div>}
    </dl>}
    <div className="assignment-criteria"><strong>Acceptance criteria</strong><p>{work.criteria||"No criteria recorded."}</p></div>
    {(!!d?.dependencies.length||blocking.length>0)&&<div>
      <strong className={blocking.length?"assignment-blocked":""}>{blocking.length?"Blocked by dependencies":"Prerequisites accepted"}</strong>
      <ul>{Array.from(new Set([...(d?.dependencies??[]),...blocking])).map(id=>{
        const target=board.find(w=>w.id===id);
        const status=blocking.includes(id)&&target?.state==="accepted"?"Waiting for a refreshed dependency check":target?.state??"unresolved";
        return <li key={id}>{target?.title??"Unavailable assignment"} · {status}</li>;
      })}</ul>
    </div>}
    {base&&<form aria-label="Edit assignment" className="assignment-editor" onSubmit={event=>{
      event.preventDefault();
      if(stale||busy||!canEdit)return;
      const contract=checkedContract(event.currentTarget);
      if(contract)void act("palace_edit_work",{id:work.id,revision:base.revision,...contract},"Assignment saved.",close);
    }}>
      <fieldset disabled={busy}>
        <legend>Edit assignment · Revision {base.revision}</legend>
        <ContractFields base={base} board={board}/>
        {(stale||!canEdit)&&<p role="alert">This assignment changed. Your draft is still here. Copy your edits, then cancel to review the latest revision.</p>}
        <div className="company-actions">
          <Button type="submit" variant="primary" disabled={!!stale||!canEdit}>Save assignment</Button>
          <Button onClick={close}>Cancel</Button>
        </div>
      </fieldset>
    </form>}
  </div>;
}
