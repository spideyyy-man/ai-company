import {useEffect,useRef,useState,type FormEvent} from "react";
import {Building2,Layers3,BriefcaseBusiness,SquarePlus} from "lucide-react";
import {ipc as invoke} from "../connectIpc";
import {errorMessage} from "../api";
import {CompanyNavigationContext, CompanySwitcher} from "./CompanySwitcher";
import {WorldDetails,type World} from "./WorldDetails";
import {WorldDirectory} from "./WorldDirectory";
import {Button,CompanyGuard,Field,useCompanyGuard} from "./CompanyControls";
import {awaitingSetup,checkDraft,initialCompany,requestFor,starterCompany,templates} from "./companyDraft";
import "./Palace.css";
import "./WorkspaceShell.css";

const lastCompanyKey = "ai-company.last-active-world";

function readLastCompany() {
  try { return localStorage.getItem(lastCompanyKey); }
  catch { return null; }
}

function rememberCompany(id: string | null) {
  try {
    if (id) localStorage.setItem(lastCompanyKey, id);
    else localStorage.removeItem(lastCompanyKey);
  } catch {
    // Navigation still works when the WebView profile cannot save preferences.
  }
}

export default function Palace(){
  return <CompanyGuard>{navigate=><CompanyPage navigate={navigate}/>}</CompanyGuard>;
}
function CompanyPage({navigate}:{navigate:(action:()=>void)=>void}) {
  const [worlds, setWorlds] = useState<World[]>([]);
  const [selectedId, select] = useState<string | null>(null);
  const [draft,setDraft]=useState(initialCompany);
  const [creationError,setCreationError]=useState("");
  const [touched,setTouched]=useState(false);
  const [origin,setOrigin]=useState<string|null>(null);
  const [adding,setAdding]=useState(false);
  const previous=useRef<ReturnType<typeof requestFor>|undefined>(undefined);
  const inFlight=useRef(false);
  const {dirty,errors,valid,data}=checkDraft(draft);
  const [welcomeWorld, setWelcomeWorld] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, retry] = useState(0);
  const [lastVisited, setLastVisited] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const [focusCreation, setFocusCreation] = useState(false);
  useCompanyGuard(dirty,creating);
  const companyName = useRef<HTMLInputElement>(null);
  const initialized = useRef(false);

  const selected = worlds.find(world => world.id === selectedId) ?? null;
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    Promise.all([
      invoke<World[]>("palace_list_worlds", {archived: false}),
      invoke<World[]>("palace_list_worlds", {archived: true}),
    ]).then(([activeWorlds, archivedWorlds]) => {
      if (!current) return;
      setWorlds([...activeWorlds, ...archivedWorlds]);
      setLoaded(true);
      if (!initialized.current) {
        initialized.current = true;
        // Always open a company's 3D world: the last one visited, otherwise the first active one.
        const remembered = readLastCompany();
        const landing = activeWorlds.find(world => world.id === remembered) ?? activeWorlds[0];
        if (landing) select(landing.id);
        else {
          if (remembered) rememberCompany(null);
          if (!archivedWorlds.length) void startWithStarter();
        }
      }
    }).catch(e => { if (current) setError(errorMessage(e)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [attempt]);

  useEffect(() => {
    if (focusCreation && !selected && !archived && companyName.current) {
      companyName.current.focus();
      setFocusCreation(false);
    }
  }, [archived, focusCreation, loaded, selected]);

  useEffect(() => {
    if (selectedId && selected?.archived === false) rememberCompany(selectedId);
  }, [selectedId, selected?.archived]);

  function updateWorld(world: World) {
    setWorlds(rows => {
      const latest = rows.find(row => row.id === world.id);
      if (latest && latest.revision > world.revision) return rows;
      return [...rows.filter(row => row.id !== world.id), world].sort((a,b) => a.name.localeCompare(b.name));
    });
    if (world.archived) {
      if (readLastCompany() === world.id) rememberCompany(null);
      select(id => id === world.id ? null : id);
    }
  }

  function resetForm(){
    setAdding(false);
    setDraft(initialCompany);
    setCreationError("");
    setTouched(false);
    setOrigin(null);
    previous.current=undefined;
  }
  function open(id: string) {
    const world = worlds.find(row => row.id === id);
    if (!world || world.id===selectedId) return;
    navigate(()=>{
      resetForm();
      if (!world.archived) rememberCompany(world.id);
      select(world.id);
      window.scrollTo(0, 0);
    });
  }

  function leaveCompany() {
    select(null);
    setLastVisited(selectedId);
    setArchived(false);
    window.scrollTo(0,0);
  }
  const showDirectory=()=>navigate(leaveCompany);
  function startCompany() {
    if(!selected){setAdding(true);setFocusCreation(true);return}
    navigate(()=>{
      setOrigin(selected.id);
      leaveCompany();
      setAdding(true);
      setFocusCreation(true);
    });
  }

  function cancelCreation(){
    navigate(()=>{
      resetForm();
      select(origin);
      if(!origin)companyName.current?.focus();
      else window.scrollTo(0,0);
    });
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || loading) return;
    setTouched(true);
    if(!valid){companyName.current?.focus();return}
    inFlight.current=true;
    setCreating(true);
    setCreationError("");
    try {
      previous.current=requestFor(data,previous.current);
      const world = await invoke<World>("palace_create_world",previous.current);
      updateWorld(world);
      awaitingSetup.add(world.id);
      setWelcomeWorld(world.id);
      rememberCompany(world.id);
      select(world.id);
      window.scrollTo(0, 0);
      resetForm();
    } catch (e) { setCreationError(errorMessage(e)); }
    finally { inFlight.current=false;setCreating(false); }
  }
  // First launch: a ready-made company, so the app opens in a 3D world with no setup.
  async function startWithStarter() {
    if (inFlight.current) return;
    inFlight.current = true;
    setCreating(true);
    try {
      const world = await invoke<World>("palace_create_world", {...starterCompany, id: crypto.randomUUID()});
      updateWorld(world);
      awaitingSetup.add(world.id);
      setWelcomeWorld(world.id);
      rememberCompany(world.id);
      select(world.id);
    } catch (e) { setCreationError(errorMessage(e)); }
    finally { inFlight.current = false; setCreating(false); }
  }
  function change(next:Partial<typeof draft>){
    setDraft(value=>({...value,...next}));
    setCreationError("");
  }

  const creationForm = <form className="company-create" aria-labelledby="create-title" onSubmit={create} noValidate>
          <header>
            <h2 id="create-title">Create a company</h2>
            <p>Name your workspace and choose which departments to start with.</p>
          </header>
          <fieldset disabled={creating}>
            <div className="create-identity">
              <Field label="Company name" error={touched||draft.name?errors.name:undefined}>
                <input ref={companyName} placeholder="e.g. Northwind Studio" required value={draft.name} onBlur={()=>setTouched(true)}
                  onChange={event=>change({name:event.target.value})} autoComplete="off"/>
              </Field>
              <Field label="Description" hint="Optional" error={errors.description}>
                <textarea rows={4} placeholder="What does your company do?" value={draft.description} onChange={event=>change({description:event.target.value})}/>
              </Field>
            </div>
            <fieldset className="create-structure">
              <legend>Starting structure</legend>
              {templates.map(option=>{
                const Icon=option.id==="product_studio"||option.id==="it_company"?Layers3:option.id==="operations"?BriefcaseBusiness:SquarePlus;
                return <label key={option.id} className="structure-option">
                  <Icon aria-hidden size={20}/>
                  <span><strong>{option.label}</strong>
                    <small id={"structure-"+option.id}>{option.departments.join(", ")||"Add your own departments later."}</small>
                  </span>
                  <input type="radio" name="structure" value={option.id} checked={draft.template===option.id}
                    aria-label={option.label} aria-describedby={"structure-"+option.id}
                    onChange={()=>change({template:option.id})}/>
                </label>;
              })}
              {errors.template&&<small role="alert">{errors.template}</small>}
            </fieldset>
          </fieldset>
          {creationError&&<p role="alert">{creationError}</p>}
          <div className="company-actions">
            {(dirty||origin||adding)&&<Button variant="ghost" disabled={creating} onClick={cancelCreation}>Cancel</Button>}
            <Button type="submit" variant="primary" pending={creating} disabled={!valid}>{creating?"Creating company…":"Create company"}</Button>
          </div>
        </form>;

  return <CompanyNavigationContext.Provider value={{current: selected, worlds, open, create: startCompany, showDirectory}}>
    <section className="page-wrap palace-page">
      <header className="company-masthead">
        <h1><Building2 aria-hidden size={21}/> AI Company</h1>
        {selected&&<CompanySwitcher showWorld/>}
      </header>
      {error && <p role="alert">{error}</p>}
      {selected?.id === welcomeWorld && <aside className="company-welcome" aria-label="First steps">
        <p>Your company is ready. Reception, at the building’s entrance, is where you connect your AI, add departments and hire. Rename it in Company settings, or add another company from the World map.</p>
        <Button variant="ghost" onClick={() => setWelcomeWorld(null)}>Dismiss setup tips</Button>
      </aside>}
      {selected ? <WorldDetails key={selected.id} world={selected} onChange={updateWorld}/> : <>
        {loading && <p role="status">Loading companies…</p>}
        {!loaded && !loading && <Button onClick={() => retry(n => n + 1)}>Retry loading worlds</Button>}
        {loaded && worlds.length>0 && <WorldDirectory key={String(archived)} worlds={worlds} archived={archived}
          setArchived={value=>navigate(()=>{resetForm();setArchived(value)})}
          disabled={creating || loading} open={open} create={startCompany} initialId={lastVisited}
          builder={adding && !archived ? creationForm : null}/>}
        {loaded && !archived && worlds.every(world => world.archived) && creationForm}

      </>}
    </section>
  </CompanyNavigationContext.Provider>;
}
