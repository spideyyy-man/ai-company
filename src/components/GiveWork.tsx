import {useRef,useState} from "react";
import {ipc as invoke} from "../connectIpc";
import {autoRuns} from "../autoWork";
import {proposePlan,type TeamTask} from "../teamPlan";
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
  const [plan,setPlan]=useState<{project:string;goal:string;tasks:(TeamTask&{key:string})[]}>(),[planning,setPlanning]=useState("");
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
  const team=people.filter(e=>e.status==="active"&&(kind!=="dept"||e.departmentId===id));
  const lead=kind==="dept"&&head?.status==="active"?head:team[0];
  async function planTeam(){
    report("");
    if(!text.trim()){report("Write what needs doing.");return}
    if(!projectId&&!newProject.trim()){report("Name the project this work belongs to.");return}
    setPlanning(lead.name+" is planning who does what…");
    try{
      const target=projectId??created.current??(created.current=await invoke<string>("company_create_project",{worldId,name:newProject.trim()}));
      const tasks=await proposePlan(worldId,target,lead,team,text+(doneWhen.trim()?"\nDone when: "+doneWhen.trim():""));
      setPlan({project:target,goal:text.trim(),tasks:tasks.map(t=>({...t,key:crypto.randomUUID()}))});
    }catch(e){report(e instanceof Error?e.message:String(e))}
    finally{setPlanning("")}
  }
  const change=(key:string,patch:Partial<TeamTask>)=>setPlan(p=>p&&{...p,tasks:p.tasks.map(t=>t.key===key?{...t,...patch}:t)});
  function approve(){
    if(!plan)return;
    const {project:target,goal,tasks}=plan;
    void run(async()=>{
      for(const [i,task] of tasks.entries()){
        const who=people.find(p=>p.id===task.employeeId)!;
        const contract=quickContract(task.title);
        contract.details.brief=Array.from(task.brief.trim()+"\n\nThis is step "+(i+1)+" of "+tasks.length+" of a team job: "+goal+"\nTeammates' earlier files are in the project folder; build on them.").slice(0,3000).join("");
        await invoke("palace_delegate",{worldId,id:task.key,contract:{project:target,owner:who.id,contributor:null,...contract}});
        // A later failure keeps only the tasks not yet handed out.
        setPlan(p=>p&&{...p,tasks:p.tasks.filter(t=>t.key!==task.key)});
        void autoRuns.start(worldId,{id:task.key,title:contract.title,project:target},who);
      }
    },"Plan approved. The team starts one after another.",()=>{setPlan(undefined);write("");setDone("");if(!projectId)onProject?.()});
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
    {autoStart&&kind!=="emp"&&team.length>1&&!plan&&<button type="button" disabled={busy||!!planning} onClick={()=>void planTeam()}>Plan it as a team ({lead.name} proposes, you approve)</button>}
    {planning&&<p role="status">{planning}</p>}
    {problem&&<p role="alert">{problem}</p>}
    {plan&&<section className="team-plan" aria-label="Proposed plan"><h5>Proposed plan · nothing starts until you approve</h5>
      <ol>{plan.tasks.map(task=><li key={task.key}>
        <label>Who<select value={task.employeeId} onChange={e=>change(task.key,{employeeId:e.target.value})}>{team.map(p=><option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</select></label>
        <label>Task<input maxLength={200} value={task.title} onChange={e=>change(task.key,{title:e.target.value})}/></label>
        <details><summary>Instructions</summary><textarea aria-label={"Instructions for "+task.title} rows={4} maxLength={2000} value={task.brief} onChange={e=>change(task.key,{brief:e.target.value})}/></details>
        <button type="button" onClick={()=>setPlan(p=>p&&{...p,tasks:p.tasks.filter(t=>t.key!==task.key)})}>Remove this task</button>
      </li>)}</ol>
      <button type="button" className="primary-btn" disabled={busy||!plan.tasks.length||plan.tasks.some(t=>!t.title.trim()||!t.brief.trim())} onClick={approve}>Approve and start {plan.tasks.length} {plan.tasks.length===1?"task":"tasks"}</button>
      <button type="button" onClick={()=>setPlan(undefined)}>Discard plan</button>
    </section>}
    {projectId&&<details><summary>Talk to {speaker} first</summary>
      <Conversation key={recipient+projectId} worldId={worldId} project={projectId} department={kind==="dept"?id!:person?.departmentId??""} speaker={speaker} edit={value=>write(value)}/>
    </details>}
  </section>;
}
