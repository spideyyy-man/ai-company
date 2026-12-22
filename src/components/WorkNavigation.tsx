import {useState} from "react";
import {ArrowLeft,ArrowUpRight,History,UserRound} from "lucide-react";
import {Button} from "./CompanyControls";
import {ExecutionHistory} from "./ExecutionHistory";
import {backLabel,employeeAssignments,rememberOrigin,type Destination} from "./assignmentLinks";
import type {Employee} from "./Workforce";
import type {Work} from "./WorkDesk";
import "./WorkNavigation.css";

export interface CrossLinks {
  work:(id:string,runId?:string)=>void;
  employee:(id:string,runId?:string)=>void;
  run:(id:string)=>void;
  attempts:(workId?:string,employeeId?:string)=>void;
}

export function useWorkNavigation(enter:(route:Destination)=>void){
  const [current,setCurrent]=useState<Destination|null>(null);
  const [path,setPath]=useState<Destination[]>([]);
  const back=path.at(-1);
  function open(route:Destination){
    setCurrent(route);
    enter(route);
  }
  function reset(){
    setCurrent(null);setPath([]);
  }
  function linksFor(origin:Destination):CrossLinks{
    function visit(to:Destination,runId?:string){
      const source=origin.kind==="runs"&&runId?{...origin,runId}:origin;
      setPath(prev=>rememberOrigin(prev,source));
      open(to);
    }
    return {
      work:(workId,runId)=>visit({kind:"work",workId},runId),
      employee:(employeeId,runId)=>visit({kind:"employee",employeeId,fromHall:false},runId),
      run:runId=>visit({kind:"runs",runId}),
      attempts:(workId,employeeId)=>visit({kind:"runs",workId,employeeId}),
    };
  }
  const backButton=back&&<Button variant="ghost" onClick={()=>{
    setPath(prev=>prev.slice(0,-1));open(back);
  }}><ArrowLeft aria-hidden size={15}/>{backLabel(back)}</Button>;
  return {current,linksFor,reset,backButton,keepsWork:path.some(route=>route.kind==="work")};
}

type Context={worldId:string;board:Work[];employees:Employee[];links:CrossLinks};
export function AssignmentRuns({work,worldId,board,employees,links}:Context&{work:Work}){
  const participants=new Set([work.owner,work.contributor,...(work.stages??[]).map(stage=>stage.owner)]);
  return <section className="linked-work" aria-label="Assignment runs">
    <div className="pw-actions">
      {employees.filter(person=>participants.has(person.id)).map(person=>
        <Button key={person.id} aria-label={"Open employee: "+person.name} onClick={()=>links.employee(person.id)}>
          <UserRound size={15} aria-hidden/>{person.name}
        </Button>)}
      <Button onClick={()=>links.attempts(work.id)}><History size={15} aria-hidden/>All runs for this assignment</Button>
    </div>
    <ExecutionHistory compact {...{worldId,board,employees}} workId={work.id} onRun={links.run}/>
  </section>;
}

export function EmployeeWork({worldId,board,employees,employee,links}:Context&{employee:Employee}){
  const assignments=employeeAssignments(board,employee.id);
  return <section className="linked-work" aria-label="Employee runs">
    <details>
      <summary>Assigned work</summary>
      {assignments.length?<ul>{assignments.map(({work,role})=>
        <li key={work.id}>
          <Button aria-label={"Open assignment: "+work.title} onClick={()=>links.work(work.id)}>
            {work.title}<ArrowUpRight size={15} aria-hidden/>
          </Button>
          <small>{role} · {work.state}</small>
        </li>)}</ul>:<p>No assignments for this employee.</p>}
    </details>
    <div className="pw-heading"><strong>Employee runs</strong>
      <Button onClick={()=>links.attempts(undefined,employee.id)}>All runs for this employee</Button>
    </div>
    <ExecutionHistory key={employee.id} compact {...{worldId,employees,board}} employeeId={employee.id} onRun={links.run}/>
  </section>;
}
