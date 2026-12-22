import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../api";
import { Feedback, ConfirmAction } from "./ConnectivityFeedback";
import { accountAccess, grantAccount, revokeAccount, type EmployeeContext } from "../employeeConnectivity";

export function EmployeeAccess({ worldId, employeeId, editable, archived }: EmployeeContext & {
  editable: boolean; archived: boolean;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof accountAccess>> | null>(null);
  const [revision, reload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState("");
  const lock = useRef(false);
  const context = { worldId, employeeId };

  useEffect(() => {
    let live = true;
    setLoading(true);
    setData(null);
    setError("");
    accountAccess({ worldId, employeeId }).then(value => {
      if (live) setData(value);
    }).catch(e => { if (live) setError(errorMessage(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [worldId, employeeId, revision]);

  async function change(action: () => Promise<void>, success: string) {
    if (lock.current || loading) return;
    lock.current = true;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await action();
      setConfirm("");
      setNotice(success);
      reload(n => n + 1);
    } catch (e) { setError(errorMessage(e)); setLoading(false); }
    finally { lock.current = false; }
  }

  return <section className="connect-surface" aria-label="Employee AI accounts">
    <h4>Authorised AI accounts</h4>
    <Feedback error={error} notice={notice} retry={()=>reload(n=>n+1)}/>
    <div className="connect-actions"><button type="button" disabled={loading} onClick={()=>reload(n=>n+1)}>Refresh account access</button></div>
    {loading && <p role="status">Updating account access…</p>}
    {data && <>
      {!data.grants.length && <p>This employee has no account access.</p>}
      {data.grants.map(a => <div key={a.account_id} className="connect-row">
        <span><strong>{a.label}</strong> · {a.provider_id} · {a.runtime ?? "API"} · {a.status} · {a.is_default ? "Default" : "Approved alternative"}</span>
        {!a.is_default && editable && <button disabled={loading || a.status !== "connected"} onClick={() =>
          void change(() => grantAccount(context, a.account_id, true), "Default account saved.")}>Set default</button>}
        {!archived && (confirm === a.account_id ? <ConfirmAction busy={loading} confirm="Confirm revocation" cancel="Keep access"
          onConfirm={()=>void change(()=>revokeAccount(context,a.account_id),"Access revoked.")} onCancel={()=>setConfirm("")}>
          Revoke access to {a.label}? This prevents new tasks using this account; it does not cancel an existing run.
        </ConfirmAction> : <button disabled={loading} onClick={() => setConfirm(a.account_id)}>Revoke</button>)}
      </div>)}
      {editable && (data.available.length ? <form onSubmit={event => {
        event.preventDefault();
        const f = new FormData(event.currentTarget);
        void change(() => grantAccount(context, String(f.get("account")), f.has("default")), "Account access granted.");
      }}><fieldset disabled={loading}><legend>Grant access</legend>
        <label>Connected company account<select name="account" required>{data.available.map(a =>
          <option key={a.id} value={a.id}>{a.label} · {a.provider_id} · {a.runtime ?? "API"}</option>)}</select></label>
        <label><input type="checkbox" name="default"/> Make this the default account</label><button>Grant account</button>
      </fieldset></form> : <small>Connect another account in AI connections to grant additional access.</small>)}
      {!editable && !archived && <small>Activate this employee to grant an account.</small>}
    </>}
  </section>;
}
