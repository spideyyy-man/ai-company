import {useState} from "react";
import {activity} from "../officeActivity";
import type {Seat} from "./OfficeRoom";
import type {Work} from "./WorkDesk";
import {stationPage} from "./stationPage";
import {countLabel} from "./countLabel";

export function StationRoster({seats,board,onSelect}:{
  seats:Seat[]; board:Work[]; onSelect:(id:string)=>void;
}) {
  const [query,search] = useState("");
  const [requested,go] = useState(0);
  const {rows,total,page,pages} = stationPage(seats,query,requested);
  if (!seats.length) return null;
  return <section className="pw-inspector station-roster" aria-label="Department roster">
    <div className="pw-bar">
      <label>Search employee stations
        <input type="search" aria-label="Search employee stations" placeholder="Name or role"
          value={query} onChange={e=>{search(e.target.value);go(0)}}/>
      </label>
      <small role="status">{total ? (total===seats.length?"":total+" of ")+countLabel(seats.length,"employee") : "No matches in this department"}</small>
    </div>
    <div className="pw-directory" role="group" aria-label="Employee stations">
      {rows.map(e=><button className="pw-person" key={e.id} onClick={()=>onSelect(e.id)}>
        <strong>{e.name}</strong><span>{e.role}</span><small>{activity(e.id,e.status,board).label}</small>
      </button>)}
    </div>
    {pages>1&&<div className="pw-bar">
      <button disabled={!page} onClick={()=>go(page-1)}>Previous employees</button>
      <span aria-live="polite">Page {page+1} of {pages}</span>
      <button disabled={page===pages-1} onClick={()=>go(page+1)}>Next employees</button>
    </div>}
  </section>;
}
