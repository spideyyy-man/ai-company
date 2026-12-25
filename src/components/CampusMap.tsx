import { useId, useRef, useState, type RefObject } from "react";
import { campusLandmarks, campusMapPosition, floorName, landing, type DepartmentPlan } from "../scene/officeLayout";

type Props = {
  rooms:DepartmentPlan[];
  end:number;
  level:number;
  dept:string;
  spot:string;
  marker:RefObject<HTMLSpanElement|null>;
  travel:(id:string)=>void;
  visit:(id:string)=>void;
};

export function CampusMap({rooms,end,dept,spot,marker,travel,visit,level}:Props){
  const [open,setOpen]=useState(false);
  const toggle=useRef<HTMLButtonElement>(null);
  const id=useId();
  const landmarks=level?{lobby:{...landing,label:"Lift to lobby"}}:campusLandmarks(end);

  function close(){
    setOpen(false);
    toggle.current?.focus();
  }

  function place(x:number,z:number){
    const point=campusMapPosition(x,z,end);
    return {left:point.x+"%",top:point.y+"%"};
  }

  return <div className="campus-atlas" onKeyDown={event=>{
    if(open&&event.key==="Escape"){event.stopPropagation();close();}
  }}>
    <button ref={toggle} type="button" aria-controls={id} aria-expanded={open} onClick={()=>setOpen(!open)}>Campus map</button>
    {open&&<section id={id} aria-label="Campus map">
      <div className="campus-map" role="group" aria-label="Campus destinations">
        {level===0&&<span className="map-lake" aria-hidden="true">Meadow</span>}
        <strong className="hq-map-floor">{floorName(level)}</strong>
        {rooms.map(room=><button type="button" className={dept===room.id?"selected":""} aria-pressed={dept===room.id} title={room.name}
          key={room.id} style={place(room.x,room.z)} onClick={()=>{travel(room.id);close();}}>{room.name}</button>)}
        {Object.entries(landmarks).map(([key,point])=>{
          const selected=!dept&&(spot===key||(!spot&&key==="arrival"));
          return <button type="button" className={selected?"selected":""} aria-pressed={selected}
            key={key} data-landmark={key} style={place(point.x,point.z)} onClick={()=>{if(key==="arrival")travel("");else visit(key);close();}}>{point.label}</button>;
        })}
        <span ref={marker} className="campus-map-position" hidden role="img" aria-label="Your walking position"/>
      </div>
    </section>}
  </div>;
}
