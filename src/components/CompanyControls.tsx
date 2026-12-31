import {cloneElement,createContext,useContext,useId,useLayoutEffect,useRef,useState,type ButtonHTMLAttributes,type ReactElement,type ReactNode} from "react";
import {LoaderCircle} from "lucide-react";
import {ipc} from "../connectIpc";
import {autoRuns} from "../autoWork";

interface ControlProps {
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}

export function Field({label,hint,error,children}:{
  label:string;hint?:ReactNode;error?:string;children:ReactElement<ControlProps>;
}){
  const uid=useId();
  const id=children.props.id || uid;
  const described=[children.props["aria-describedby"],hint && uid+"-hint",error && uid+"-error"].filter(Boolean).join(" ");
  return <div className="company-field">
    <label htmlFor={id}>{label}</label>
    {cloneElement(children,{id,"aria-invalid":error?true:children.props["aria-invalid"],"aria-describedby":described || undefined})}
    {hint && <small id={uid+"-hint"}>{hint}</small>}
    {error && <small id={uid+"-error"} role="alert">{error}</small>}
  </div>;
}

export function Button({variant="secondary",pending=false,className="",type="button",disabled,children,...rest}:
  ButtonHTMLAttributes<HTMLButtonElement> & {variant?:"primary"|"secondary"|"danger"|"ghost";pending?:boolean}){
  return <button {...rest} type={type} disabled={disabled||pending} aria-busy={pending||undefined}
    className={`company-button ${variant}-btn ${className}`}>
    {pending&&<LoaderCircle size={15} className="company-spinner" aria-hidden/>}{children}
  </button>;
}

type Protection={dirty:boolean;busy:boolean};
// Closing the window never asks the page, so the app is told when that would lose something.
const report=(guards:Set<Protection>)=>void ipc("set_unsaved",{unsaved:Array.from(guards).some(g=>g.dirty)}).catch(()=>{});
const GuardContext=createContext<Set<Protection>|null>(null);
const NavigateContext=createContext<(action:()=>void)=>void>(action=>action());
/** Asks first when the action would throw away unsaved work anywhere in the company. */
export const useNavigate=()=>useContext(NavigateContext);
export function useCompanyGuard(dirty:boolean,busy:boolean){
  const guards=useContext(GuardContext);
  useLayoutEffect(()=>{
    if(!guards || (!dirty&&!busy))return;
    const status={dirty,busy};
    guards.add(status);report(guards);
    return ()=>{guards.delete(status);report(guards)};
  },[guards,dirty,busy]);
}

export function CompanyGuard({children}:{children:(navigate:(action:()=>void)=>void)=>ReactNode}){
  const [guards]=useState(()=>new Set<Protection>());
  const [notice,setNotice]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const pending=useRef<(()=>void)|null>(null);
  const busy=()=>Array.from(guards).some(item=>item.busy);
  useLayoutEffect(()=>{
    report(guards);
    const protect=(event:BeforeUnloadEvent)=>{
      // Finished work is handed in by this page, so a reload would leave it lying.
      if(guards.size||autoRuns.list().some(r=>r.state==="queued"||r.state==="working")){event.preventDefault();event.returnValue=true}
    };
    window.addEventListener("beforeunload",protect);
    return ()=>window.removeEventListener("beforeunload",protect);
  },[guards]);
  function navigate(action:()=>void){
    if(!guards.size){action();return}
    const saving=busy();
    pending.current=saving?null:action;
    setNotice(saving);
    dialog.current?.showModal();
  }
  function finish(discard=false){
    const action=pending.current;
    pending.current=null;
    dialog.current?.close();
    if(discard && !busy())action?.();
  }
  return <GuardContext.Provider value={guards}>
    <NavigateContext.Provider value={navigate}>{children(navigate)}</NavigateContext.Provider>
    <dialog className="company-confirm" ref={dialog} aria-labelledby="guard-title" aria-describedby="guard-copy"
      onCancel={()=>{pending.current=null}}>
      <h2 id="guard-title">{notice?"Save in progress":"Discard unsaved changes?"}</h2>
      <p id="guard-copy">{notice?"Wait for the current save to finish before leaving.":"Leaving now will discard your changes."}</p>
      <div className="company-actions">
        <Button onClick={()=>finish()}>{notice?"Stay here":"Keep editing"}</Button>
        {!notice&&<Button variant="danger" onClick={()=>finish(true)}>Discard changes</Button>}
      </div>
    </dialog>
  </GuardContext.Provider>;
}
