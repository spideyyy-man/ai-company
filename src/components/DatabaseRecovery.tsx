import {useState} from "react";
import {Archive, ArrowRight, ShieldCheck} from "lucide-react";
import {ipc} from "../connectIpc";
import {errorMessage} from "../api";
import "./DatabaseRecovery.css";

export function DatabaseRecovery() {
  const [destination,setDestination]=useState("");
  const [source,setSource]=useState("");
  const [recoveryDestination,setRecoveryDestination]=useState("");
  const [message,setMessage]=useState<{text:string;error:boolean}|null>(null);
  const [busy,setBusy]=useState<"backup"|"recovery"|null>(null);
  async function run(kind:"backup"|"recovery",command:string,args:Record<string,string>,success:string) {
    setBusy(kind); setMessage(null);
    try { await ipc(command,args); setMessage({text:success,error:false}); }
    catch(e) { setMessage({text:errorMessage(e),error:true}); }
    finally { setBusy(null); }
  }
  return <details className="database-recovery">
    <summary><span className="recovery-summary-icon"><ShieldCheck size={18}/></span><span><strong>Database backup and recovery copy</strong><small>Protect your company data</small></span></summary>
    <div className="recovery-body">
      <p className="recovery-intro">Backups include data for every company on this device. Choose a new file path in a folder you can access.</p>
      <section className="recovery-section" aria-labelledby="backup-title">
        <div className="recovery-heading"><span className="recovery-step">01</span><div><h4 id="backup-title">Create a backup</h4><p>Save a checked copy of your database to a new file.</p></div></div>
        <label>New backup file path<input value={destination} onChange={e=>setDestination(e.target.value)} placeholder={'D:\\Backups\\company.sqlite'} autoComplete="off" /></label>
        <button type="button" disabled={!!busy||!destination.trim()} onClick={()=>void run("backup","database_backup",{destination},"Backup created and checked.")}><Archive size={15}/>{busy==="backup"?"Creating backup…":"Create backup"}</button>
      </section>
      <section className="recovery-section" aria-labelledby="recovery-title">
        <div className="recovery-heading"><span className="recovery-step">02</span><div><h4 id="recovery-title">Create a recovery copy</h4><p>Check a backup and save a separate copy. The active database stays unchanged.</p></div></div>
        <label>Existing backup file path<input value={source} onChange={e=>setSource(e.target.value)} placeholder={'D:\\Backups\\company.sqlite'} autoComplete="off" /></label>
        <label>New recovery copy file path<input value={recoveryDestination} onChange={e=>setRecoveryDestination(e.target.value)} placeholder={'D:\\Backups\\company-recovered.sqlite'} autoComplete="off" /></label>
        <button type="button" disabled={!!busy||!source.trim()||!recoveryDestination.trim()} onClick={()=>void run("recovery","database_recover_copy",{source,destination:recoveryDestination},"Recovery copy created and checked. The active database is unchanged.")}><ArrowRight size={15}/>{busy==="recovery"?"Checking and creating…":"Create recovery copy"}</button>
      </section>
      {message&&<p className="recovery-message" data-error={message.error} role={message.error?"alert":"status"}>{message.text}</p>}
    </div>
  </details>;
}
