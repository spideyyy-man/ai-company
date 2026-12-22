import {useRef} from "react";
import {Button, Field} from "./CompanyControls";
import {changedFields, settingsFields, validateProfile, type Draft, type SettingsField} from "./companyProfile";
import type {World} from "./WorldDetails";

const labels:Record<SettingsField,string> = {
  name:"Company name", description:"Description", profile:"Organisation profile", accent:"Accent hex",
};

export function ProfileEditor({draft, pending, latest, onChange, onSave, onCancel, resolve}:{
  draft: Draft;
  pending:string;
  latest:World|null;
  onChange:(value:Draft)=>void;
  onSave:()=>void;
  onCancel:()=>void;
  resolve:(keep:boolean)=>void;
}) {
  const confirm=useRef<HTMLDialogElement>(null);
  const {base, value}=draft;
  const issues=validateProfile(value);
  const changed=changedFields(draft);
  const inputs=(field:SettingsField)=>({
    name:field, value:value[field],
    onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>
      onChange({...draft,value:{...value,[field]:event.target.value}}),
  });
  const count=(key:"description"|"profile")=>Array.from(value[key]).length+" / 1,000";
  function cancel(){
    if(changed.length)confirm.current?.showModal();
    else onCancel();
  }
  const canSave=changed.length>0 && !pending && !latest && Object.keys(issues).length===0;
  return <form className="profile-editor" aria-label="Edit company" noValidate
    onSubmit={event=>{event.preventDefault();if(canSave)onSave()}}>
    <fieldset disabled={!!pending||!!latest}>
      <legend>Identity and purpose</legend>
      <Field label={labels.name} error={issues.name} hint="Use up to 100 characters.">
        <input {...inputs("name")} required autoFocus/>
      </Field>
      <Field label={labels.description} error={issues.description} hint={count("description")}>
        <textarea {...inputs("description")} rows={2} placeholder="What does this company do?"/>
      </Field>
      <Field label={labels.profile} error={issues.profile} hint={count("profile")}>
        <textarea {...inputs("profile")} rows={4} placeholder="Describe the company’s purpose and how its teams work."/>
      </Field>
      <div className="profile-accent">
        <Field label="Accent colour">
          <input type="color" {...inputs("accent")} value={issues.accent?base.accent:value.accent}/>
        </Field>
        <Field label={labels.accent} error={issues.accent}>
          <input {...inputs("accent")} spellCheck={false} autoCapitalize="off"/>
        </Field>
      </div>
    </fieldset>
    {latest&&<div className="settings-callout">
      <h4>Compare changes</h4>
      <p>{latest.archived?"This company was archived. Using the saved version closes this workspace.":
        "Review the latest version before you save. Keeping your edits also brings in updates to fields you left alone."}</p>
      {settingsFields.filter(key=>latest[key]!==base[key]||changed.includes(key)).map(key=>
        <div key={key} className="compare-field"><strong>{labels[key]}</strong>
          <p>Saved · {latest[key]||"Empty"}</p>
          <p>Your draft · {value[key]||"Empty"}</p>
        </div>)}
      <div className="company-actions">
        {!latest.archived&&<Button onClick={()=>resolve(true)}>Keep my edits</Button>}
        <Button variant="danger" onClick={()=>resolve(false)}>Use latest</Button>
      </div>
    </div>}
    <div className="company-actions">
      <Button type="submit" variant="primary" disabled={!canSave} pending={pending==="save"}>
        {pending==="save"?"Saving…":"Save changes"}
      </Button>
      <Button onClick={cancel} disabled={!!pending}>Cancel</Button>
      <small role="status">{changed.length?"Unsaved changes":"No changes"}</small>
    </div>
    <dialog className="company-confirm" ref={confirm} aria-labelledby="cancel-profile-title">
      <h3 id="cancel-profile-title">Discard changes to this profile?</h3>
      <p>Your saved settings will stay the same.</p>
      <div className="company-actions">
        <Button onClick={()=>confirm.current?.close()}>Keep editing</Button>
        <Button variant="danger" onClick={()=>{confirm.current?.close();onCancel()}}>Discard changes</Button>
      </div>
    </dialog>
  </form>;
}
