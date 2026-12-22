import {countLabel} from "./countLabel";
import {useState} from "react";
import {floorName,roomAddress,type DepartmentPlan} from "../scene/officeLayout";
import {departmentWork} from "./departmentWork";
import type {Seat} from "./OfficeRoom";
import type {Work} from "./WorkDesk";
import "./Headquarters.css";

type Props={
 floors:{rooms:DepartmentPlan[]}[]; level:number; roster:Seat[]; board:Work[]; projectCount?:number;
 travel:(roomId:string)=>void; close:()=>void;
};

export function LobbyDirectory({floors,level,roster,board,projectCount,travel,close}:Props){
 const [query,search]=useState("");
 const filter=query.trim().toLowerCase();
 const active=board.filter(job=>job.state!=="accepted"&&job.state!=="cancelled");
 const rooms=floors.flatMap(({rooms},index)=>rooms.map(room=>({room,index,address:roomAddress(room,rooms)})));
 const visible=rooms.filter(({room})=>room.name.toLowerCase().includes(filter))
   .sort((a,b)=>Number(b.index===level)-Number(a.index===level));
 return <section className="hq-directory" aria-label="Lobby directory" onKeyDown={e=>{
   if(e.key==="Escape"){e.stopPropagation();close();}
 }}>
   <header><strong>{floorName(level)}</strong><button type="button" onClick={close}>Close directory</button></header>
   <p>{countLabel(roster.length,"employee")}{projectCount==null?"":" · "+countLabel(projectCount,"project")} · {countLabel(active.length,"open assignment")}</p>
   {rooms.length?<input type="search" aria-label="Find a department" placeholder="Find a department" value={query} onChange={e=>search(e.target.value)}/>:<p>No departments yet. Use Departments to create your first one.</p>}
   {!!rooms.length&&!visible.length&&<p role="status">No matching departments.</p>}
   <div>{visible.map(({room,index,address})=>{
     const members=roster.filter(person=>person.departmentId===room.id);
     const assignments=departmentWork(room.id,members,board).open;
     return <button type="button" key={room.id} onClick={()=>travel(room.id)}>
       <strong>Visit {room.name}</strong>
       <span>{floorName(index)} · {address} · {countLabel(members.length,"employee")} · {assignments.length} open</span>
     </button>;
   })}</div>
 </section>;
}
