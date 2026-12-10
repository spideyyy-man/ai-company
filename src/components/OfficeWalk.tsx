import {useEffect,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {Vector3} from "three";
import {canWalk,type DepartmentPlan} from "../scene/officeLayout";
export function OfficeWalk({rooms,end,destination,reset}:{rooms:DepartmentPlan[];end:number;destination:string;reset:number}){
 const {camera,gl}=useThree();const keys=useRef(new Set<string>()),yaw=useRef(0),pitch=useRef(0),route=useRef<Vector3[]>([]),heading=useRef(0);
 const savedYaw=useRef(0);const saved=useRef(new Vector3(0,1.62,5.4)),previous=useRef("");
 useEffect(()=>{
 gl.shadowMap.needsUpdate=true;const room=rooms.find(r=>r.id===destination);
 if(!previous.current&&destination){saved.current.copy(camera.position);savedYaw.current=yaw.current}
 const dest=room?new Vector3(room.side*4.29,1.62,room.z):destination==="review"?new Vector3(0,1.62,end+2.8):destination==="director"?new Vector3(0,1.62,4.85):saved.current.clone();
 heading.current=room?-room.side*Math.PI/2:destination==="director"?Math.PI:savedYaw.current;
 const path:Vector3[]=[];const from=rooms.find(r=>r.side*camera.position.x>=2.95&&Math.abs(camera.position.z-r.z)<r.width/2);if(from)path.push(new Vector3(camera.position.x,1.62,from.z),new Vector3(0,1.62,from.z));
 const to=rooms.find(r=>r.side*dest.x>=2.95&&Math.abs(dest.z-r.z)<r.width/2);path.push(new Vector3(0,1.62,to?.z??dest.z));if(to)path.push(new Vector3(dest.x,1.62,to.z));path.push(dest);route.current=path;previous.current=destination;
 if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){camera.position.copy(dest);yaw.current=heading.current;pitch.current=0;route.current=[]}
 },[rooms,end,destination,reset,camera]);
 useEffect(()=>{const el=gl.domElement;el.tabIndex=0;el.setAttribute("aria-label","Walk through the company office");let drag=false;
 const down=(e:PointerEvent)=>{el.focus({preventScroll:true});drag=true;el.setPointerCapture(e.pointerId)};
 const move=(e:PointerEvent)=>{if(!drag||!(e.buttons&1)||(!e.movementX&&!e.movementY))return;route.current=[];yaw.current-=e.movementX*.004;pitch.current=Math.max(-.85,Math.min(.85,pitch.current-e.movementY*.003))};
 const up=()=>{drag=false};const clear=()=>{keys.current.clear();drag=false};
 const key=(e:KeyboardEvent)=>{const k=e.key.toLowerCase();if(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright"].includes(k)){e.preventDefault();route.current=[];keys.current.add(k)}};
 const release=(e:KeyboardEvent)=>keys.current.delete(e.key.toLowerCase());
 el.addEventListener("pointerdown",down);el.addEventListener("pointermove",move);el.addEventListener("pointerup",up);el.addEventListener("pointercancel",up);el.addEventListener("keydown",key);el.addEventListener("blur",clear);window.addEventListener("keyup",release);window.addEventListener("blur",clear);
 return()=>{el.removeEventListener("pointerdown",down);el.removeEventListener("pointermove",move);el.removeEventListener("pointerup",up);el.removeEventListener("pointercancel",up);el.removeEventListener("keydown",key);el.removeEventListener("blur",clear);window.removeEventListener("keyup",release);window.removeEventListener("blur",clear)}
 },[gl]);
 useFrame((state,elapsed)=>{const dt=Math.min(elapsed,.20),p=camera.position,goal=route.current[0];
 if(goal){const dx=goal.x-p.x,dz=goal.z-p.z,dist=Math.hypot(dx,dz),step=dt*8;
 if(dist<=step){p.copy(goal);route.current.shift()}else{p.x+=dx/dist*step;p.z+=dz/dist*step}
 const aim=dist>.65?Math.atan2(-dx,-dz):heading.current;yaw.current+=Math.atan2(Math.sin(aim-yaw.current),Math.cos(aim-yaw.current))*Math.min(1,dt*6);
 if(!route.current.length){yaw.current=heading.current;pitch.current=0}
 }else{const k=keys.current;const turn=Number(k.has("arrowleft"))-Number(k.has("arrowright"));yaw.current+=turn*dt*1.7;
 const forward=Number(k.has("w")||k.has("arrowup"))-Number(k.has("s")||k.has("arrowdown")),side=Number(k.has("d"))-Number(k.has("a")),step=dt*3/Math.max(1,Math.hypot(forward,side));
 const x=p.x+(side*Math.cos(yaw.current)-forward*Math.sin(yaw.current))*step,z=p.z+(-forward*Math.cos(yaw.current)-side*Math.sin(yaw.current))*step;
 if(canWalk(x,p.z,rooms,end))p.x=x;if(canWalk(p.x,z,rooms,end))p.z=z}
 camera.rotation.set(pitch.current,yaw.current,0,"YXZ");
 gl.domElement.dataset.triangles=String(state.gl.info.render.triangles);gl.domElement.dataset.position=p.toArray().map(v=>v.toFixed(2)).join(",");gl.domElement.dataset.travelling=String(!!route.current.length);
 });
 return null
}
