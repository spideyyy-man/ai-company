import {useRef,useState} from "react";
import {ipc as invoke} from "../connectIpc";
import {autoRuns} from "../autoWork";
import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";
import {Conversation} from "./DirectorBrief";
import {departmentHead,mentionedDepartment,pickAssignee,quickContract} from "./assignWork";

export type Run=(task:()=>Promise<unknown>,message:string,done?:()=>void)=>Promise<void>;
type Props={worldId:string;employees:Employee[];departments:{id:string;name:string}[];projects:{id:string;name:string}[];board:Work[];busy:boolean;run:Run;to?:string;onProject?:()=>void;heads?:[string,string][];autoStart?:boolean};

// One instruction, one recipient: the director routes company-wide, a head routes inside the team, or name the person.
export function GiveWork({worldId,employees,departments,projects,board,busy,run,to="director",onProject,heads=[],autoStart=true}:Props){
  const [recipient,choose]=useState(to),[text,write]=useState(""),[doneWhen,setDone]=useState(""),[project,setProject]=useState(projects[0]?.id??""),[newProject,nameProject]=useState("");
  const [problem,report]=useState("");
  const request=useRef(crypto.randomUUID()),created=useRef<string|undefined>(undefined);
  const people=employees.filter(e=>e.status!=="retired");
  const deptName=(id:string)=>departments.find(d=>d.id===id)?.name??"their department";
  const [kind,id]=recipient.split(":") as ["director"|"dept"|"emp",string?];
  const person=kind==="emp"?people.find(e=>e.id===id):undefined;
  const head=kind==="dept"&&id?departmentHead(people,id,heads):undefined;
  const speaker=kind==="director"?"Director":kind==="dept"?(head?head.name+", head of "+deptName(id!):deptName(id!)+" head"):person?.name??"Employee";
  const projectId=projects.some(p=>p.id===project)?project:projects[0]?.id;

  function owner(){
    if(person)return person.status==="active"?{who:person}:{error:person.name+" is on probation. Start them working first."};
    const dept=kind==="dept"?id:mentionedDepartment(text,departments);
    const who=pickAssignee(text,people,board,dept);
    if(!who)return {error:dept?"No one in "+deptName(dept)+" is working with a free slot. Review finished work to free one, or hire someone.":"No employee has a free slot. Review finished work to free one, or hire someone."};
    return {who,by:kind==="dept"?(head?head.name+" (head of "+deptName(id!)+")":"The "+deptName(id!)+" team"):"The director"};
  }
  function give(){
    report("");
    if(!text.trim()){report("Write what needs doing.");return}
    if(!projectId&&!newProject.trim()){report("Name the project this work belongs to.");return}
    const choice=owner();
    if("error" in choice){report(choice.error!);return}
    const {who,by}=choice as {who:Employee;by?:string};
    const contract=quickContract(text,doneWhen);let started:{id:string;title:string;project:string}|undefined;
    void run(async()=>{
      // A failed handoff after creating the project retries with the same project.
      const target=projectId??created.current??(created.current=await invoke<string>("company_create_project",{worldId,name:newProject.trim()}));
      await invoke("palace_delegate",{worldId,id:request.current,contract:{project:target,owner:who.id,contributor:null,...contract}});
      started={id:request.current,title:contract.title,project:target};
    },(by&&who.id===head?.id?by+" took it on.":(by?by+" gave it to ":"Given to ")+who.name+" in "+deptName(who.departmentId)+".")+" "+who.name+" is starting now.",()=>{
      if(started&&autoStart)void autoRuns.start(worldId,started,who);
      request.current=crypto.randomUUID();write("");setDone("");if(!projectId)onProject?.()});
  }
  function startWorking(e:Employee){
    void run(()=>invoke("palace_transition_employee",{worldId,id:e.id,revision:e.revision,status:"active",reason:"Started working from Give work."}),e.name+" is now working.");
  }

  return <section className="give-work" aria-label="Give work">
    <h4>Give work</h4>
    <label>To<select value={recipient} onChange={e=>{choose(e.target.value);report("")}}>
      <option value="director">The director · picks the best person</option>
      <optgroup label="Department heads">{departments.map(d=>{const h=departmentHead(people,d.id,heads);
        return <option key={d.id} value={"dept:"+d.id}>{h?h.name+" · head of "+d.name:d.name+" · no one hired yet"}</option>})}</optgroup>
      <optgroup label="Employees">{people.map(e=><option key={e.id} value={"emp:"+e.id}>{e.name} · {e.role}{e.status==="active"?"":" · "+e.status}</option>)}</optgroup>
    </select></label>
    {person&&person.status!=="active"&&<p role="status">{person.name} is {person.status}. <button type="button" disabled={busy} onClick={()=>startWorking(person)}>Start {person.name} working</button></p>}
    <label>What needs doing<textarea rows={3} maxLength={3000} value={text} onChange={e=>write(e.target.value)} placeholder="Redesign the pricing page so plans are easier to compare."/></label>
    {projects.length?<label>Project<select value={projectId} onChange={e=>setProject(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      :<label>New project name<input maxLength={120} value={newProject} onChange={e=>nameProject(e.target.value)} placeholder="Website"/></label>}
    <details><summary>Done when (optional)</summary><label>Finished when (one check per line)<textarea rows={2} maxLength={1500} value={doneWhen} onChange={e=>setDone(e.target.value)}/></label></details>
    <button type="button" className="primary-btn" disabled={busy} onClick={give}>Give work to {kind==="emp"?speaker:kind==="dept"?(head?.name??deptName(id!)):"the director"}</button>
    {problem&&<p role="alert">{problem}</p>}
    {projectId&&<details><summary>Talk to {speaker} first</summary>
      <Conversation key={recipient+projectId} worldId={worldId} project={projectId} department={kind==="dept"?id!:person?.departmentId??""} speaker={speaker} edit={value=>write(value)}/>
    </details>}
  </section>;
}
