import { useEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { glideStep, glideReach, walkStep, locate, arrivalZ, groundHeight, campusRoute, canWalk, campusLandmarks, campusMapPosition, type DepartmentPlan } from "../scene/officeLayout";
import {canWalkGallery,floorElevation,galleryRoute,landing} from "../scene/officeLayout";

export type ViewMode = "walk" | "inspect" | "overview";
const movementKeys = new Set(["w","a","s","d","arrowup","arrowdown","arrowleft","arrowright","pageup","pagedown","shift"]);
const pitchLimit = Math.PI / 2 - .09;
const spawn = () => new Vector3(0, 1.62 + groundHeight(arrivalZ), arrivalZ);

export function OfficeWalk({rooms,end,destination,reset,mode,viewReset,mapMarker,onLocation,level}:{
  level:number;
  rooms:DepartmentPlan[]; end:number; destination:string; reset:number; mode:ViewMode; viewReset:number;
  mapMarker:RefObject<HTMLSpanElement|null>;
  onLocation:(place:ReturnType<typeof locate>)=>void;
}) {
  const {camera,gl}=useThree();
  const keys=useRef(new Set<string>());
  const pose=useRef({position:spawn(),yaw:0,pitch:-.12});
  const route=useRef<Vector3[]>([]);
  const heading=useRef(0);
  const glide=useRef(0);
  const wasNavigated=useRef(false);
  const scheduled=useRef("");
  const orbit=useRef<OrbitControls|null>(null);
  const elapsedSinceTelemetry=useRef(0);
  const locationKey=useRef("");
  const previousLevel=useRef(0);
  const layoutKey=rooms.map(r=>[r.id,r.side,r.z,r.width].join(":")).join("|");
  const elevation=floorElevation(level);

  useEffect(()=>{
    const canvas = gl.domElement;
    if(mode==="walk"){
      camera.position.copy(pose.current.position);
      camera.rotation.set(pose.current.pitch,pose.current.yaw,0,"YXZ");
      canvas.setAttribute("aria-label","Walk through the company office");
      return;
    }
    if(document.pointerLockElement===canvas)document.exitPointerLock();
    canvas.setAttribute("aria-label",mode==="inspect"?"Inspect the selected campus location":"Orbit the campus overview");
    const room = rooms.find(item=>item.id===destination);
    const controls=new OrbitControls(camera,canvas);
    controls.enableDamping=!window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.screenSpacePanning=false;
    controls.minPolarAngle=.14;
    controls.maxPolarAngle=mode==="overview"?1.2:1.37;
    controls.minDistance=mode==="overview"?20:9;
    controls.maxDistance=mode==="overview"?125:52;
    const focusZ=destination==="lake"?4:destination==="director"?7.6:destination==="review"?end+2.8:pose.current.position.z;
    if(mode==="inspect"){
      controls.target.set(room?.x??(destination==="lake"?18:pose.current.position.x),elevation+1.45,room?.z??focusZ);
      camera.position.copy(controls.target).add(new Vector3(9,8,13));
    }else{
      controls.target.set(0,elevation+1,(12+end)/2);
      camera.position.copy(controls.target).add(new Vector3(27,30,Math.max(29,(12-end)*.68)));
    }
    // Panning stays over the campus instead of drifting off into the valley.
    const keepNear=()=>{
      const target=controls.target;
      const x=Math.max(-30,Math.min(30,target.x)),z=Math.max(end-10,Math.min(45,target.z));
      if(x===target.x&&z===target.z)return;
      camera.position.x+=x-target.x;camera.position.z+=z-target.z;
      target.x=x;target.z=z;
    };
    controls.addEventListener("change",keepNear);
    controls.listenToKeyEvents(canvas);
    controls.update();
    orbit.current=controls;
    return ()=>{
      orbit.current=null;
      controls.dispose();
    };
  },[camera,destination,end,gl,mode,rooms,viewReset,elevation]);

  useEffect(()=>{
    if(mode!=="walk") return;
    const target=rooms.find(room=>room.id===destination);
    const navigation=[level,destination,reset,layoutKey,end].join(":");
    if(scheduled.current===navigation)return;
    scheduled.current=navigation;
    const position=pose.current.position;
    const landmarks=campusLandmarks(end);
    // A roster update can widen a room or remove a bridge while walking.
    // Recover from an invalidated position before computing the new route.
    const allowed=level?canWalkGallery:canWalk;
    if(previousLevel.current!==level||!allowed(position.x,position.z,rooms,end)){
      const start=level?landing:landmarks.lobby;
      position.set(start.x,elevation+1.62,start.z);
      pose.current.yaw=0;pose.current.pitch=0;
      route.current=[];keys.current.clear();
      previousLevel.current=level;
      locationKey.current="";
    }
    if(!destination&&!reset){
      if(!wasNavigated.current){position.copy(spawn());pose.current.yaw=0;pose.current.pitch=-.12;}
      return;
    }
    const room=target;
    const landmark=level?landing:destination==="lake"?landmarks.lake:destination==="review"?landmarks.review:
      destination==="director"?landmarks.director:destination==="lobby"?landmarks.lobby:landmarks.arrival;
    const goal=room?new Vector3(room.side*10.15,1.62,room.z):new Vector3(landmark.x,1.62,landmark.z);

    wasNavigated.current=true;
    heading.current=room?-room.side*Math.PI/2:destination==="lake"?-Math.PI/2:0;
    const waypoints=level?galleryRoute(position,goal,rooms):campusRoute(position,goal,rooms,end);
    route.current=waypoints.map(point=>new Vector3(point.x,0,point.z));
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      position.copy(goal);
      pose.current.yaw=heading.current;
      pose.current.pitch=0;
      route.current=[];
    }
    gl.shadowMap.needsUpdate=true;
  },[destination,end,gl,mode,reset,rooms,level,elevation,layoutKey]);

  useEffect(()=>{
    if(mode!=="walk") return;
    const canvas=gl.domElement;
    canvas.tabIndex=0;
    let pointer:{id:number;x:number;y:number}|null=null;
    const clear=()=>{keys.current.clear();pointer=null;glide.current=0;};
    // Scrolling walks straight ahead. Where the page itself scrolls, it keeps the wheel until the view is clicked.
    const wheel=(event:WheelEvent)=>{
      const page=document.scrollingElement;
      const pageScrolls=!!page&&page.scrollHeight>page.clientHeight+1&&getComputedStyle(document.body).overflowY!=="hidden";
      if(event.ctrlKey||!event.deltaY||(pageScrolls&&document.activeElement!==canvas&&document.pointerLockElement!==canvas))return;
      event.preventDefault();
      route.current=[];wasNavigated.current=true;
      // Scrolling back against a glide stops it first instead of fighting what is left.
      const push=-event.deltaY*(event.deltaMode?.5:.015);
      if(push*glide.current<0)glide.current=0;
      glide.current=Math.max(-glideReach,Math.min(glideReach,glide.current+push));
    };
    canvas.addEventListener("wheel",wheel,{passive:false});
    const unlock=()=>{ if(document.pointerLockElement!==canvas)clear(); };
    const down=(event:PointerEvent)=>{
      if(!event.isPrimary||event.button!==0||document.pointerLockElement===canvas)return;
      canvas.focus({preventScroll:true});
      pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
      canvas.setPointerCapture(event.pointerId);
    };
    const move=(event:PointerEvent)=>{
      const locked=document.pointerLockElement===canvas;
      if(!locked&&pointer?.id!==event.pointerId)return;
      const x=locked?event.movementX:event.clientX-pointer!.x;
      const y=locked?event.movementY:event.clientY-pointer!.y;
      if(pointer){pointer.x=event.clientX;pointer.y=event.clientY;}
      if(!x&&!y)return;
      route.current=[];
      wasNavigated.current=true;
      pose.current.yaw-=x*.0037;
      pose.current.pitch=Math.max(-pitchLimit,Math.min(pitchLimit,pose.current.pitch-y*.0034));
    };
    const up=(event:PointerEvent)=>{if(pointer?.id===event.pointerId)pointer=null;};
    const key=(event:KeyboardEvent)=>{
      const value=event.key.toLowerCase();
      if(event.altKey||event.ctrlKey||event.metaKey||!movementKeys.has(value))return;
      event.preventDefault();
      if(value!=="shift"){route.current=[];wasNavigated.current=true;}
      keys.current.add(value);
    };
    const release=(event:KeyboardEvent)=>keys.current.delete(event.key.toLowerCase());
    canvas.addEventListener("pointerdown",down);
    canvas.addEventListener("pointermove",move);
    canvas.addEventListener("pointerup",up);
    canvas.addEventListener("pointercancel",up);
    canvas.addEventListener("lostpointercapture",up);
    canvas.addEventListener("keydown",key);
    canvas.addEventListener("blur",clear);
    window.addEventListener("keyup",release);
    window.addEventListener("blur",clear);
    document.addEventListener("visibilitychange",clear);
    document.addEventListener("pointerlockchange",unlock);
    return ()=>{
      if(pointer&&canvas.hasPointerCapture(pointer.id))canvas.releasePointerCapture(pointer.id);
      clear();
      if(document.pointerLockElement===canvas)document.exitPointerLock();
      canvas.removeEventListener("wheel",wheel);
      canvas.removeEventListener("pointerdown",down);
      canvas.removeEventListener("pointermove",move);
      canvas.removeEventListener("pointerup",up);
      canvas.removeEventListener("pointercancel",up);
      canvas.removeEventListener("lostpointercapture",up);
      canvas.removeEventListener("keydown",key);
      canvas.removeEventListener("blur",clear);
      window.removeEventListener("keyup",release);
      window.removeEventListener("blur",clear);
      document.removeEventListener("visibilitychange",clear);
      document.removeEventListener("pointerlockchange",unlock);
    };
  },[gl,mode]);

  useFrame((state,elapsed)=>{
    const dt=Math.min(elapsed,.075);
    if(mode==="walk"){
      const walk=pose.current;
      const point=walk.position;
      const goal=route.current[0];
      if(goal){
        const dx=goal.x-point.x,dz=goal.z-point.z;
        const distance=Math.hypot(dx,dz),step=dt*11;
        const progress=distance>step?step/distance:1;
        point.x+=dx*progress;
        point.z+=dz*progress;
        const aim=distance>.65?Math.atan2(-dx,-dz):heading.current;
        walk.yaw+=Math.atan2(Math.sin(aim-walk.yaw),Math.cos(aim-walk.yaw))*(1-Math.exp(-dt*7));
        walk.pitch*=Math.exp(-dt*5);
        if(progress===1){
          route.current.shift();
          if(!route.current.length){walk.yaw=heading.current;walk.pitch=0;}
        }
      }else{
        const pressed=keys.current;
        walk.yaw+=(Number(pressed.has("arrowleft"))-Number(pressed.has("arrowright")))*dt*1.8;
        const tilt=Number(pressed.has("pageup"))-Number(pressed.has("pagedown"));
        walk.pitch=Math.max(-pitchLimit,Math.min(pitchLimit,walk.pitch+tilt*dt*1.3));
        const forward=Number(pressed.has("w")||pressed.has("arrowup"))-Number(pressed.has("s")||pressed.has("arrowdown"));
        const side=Number(pressed.has("d"))-Number(pressed.has("a"));
        const speed=pressed.has("shift")?4.9:3.2;
        const step=dt*speed/Math.max(1,Math.hypot(forward,side));
        const [ahead,rest]=glideStep(glide.current,window.matchMedia("(prefers-reduced-motion: reduce)").matches?1:dt);
        glide.current=rest;
        const dx=(side*Math.cos(walk.yaw)-forward*Math.sin(walk.yaw))*step-Math.sin(walk.yaw)*ahead;
        const dz=(-forward*Math.cos(walk.yaw)-side*Math.sin(walk.yaw))*step-Math.cos(walk.yaw)*ahead;
        const allowed=level?canWalkGallery:canWalk;
        const next=walkStep(point,dx,dz,(x,z)=>allowed(x,z,rooms,end));
        // A glide that has run into something ends there rather than pushing on.
        if(ahead&&next.x===point.x&&next.z===point.z)glide.current=0;
        point.x=next.x;point.z=next.z;
      }
      point.y=1.62+(level?elevation:groundHeight(point.z));
      camera.position.copy(point);
      camera.rotation.set(walk.pitch,walk.yaw,0,"YXZ");
    }else{
      orbit.current?.update(dt);
    }
    elapsedSinceTelemetry.current+=elapsed;
    if(elapsedSinceTelemetry.current>.12){
      const data=gl.domElement.dataset;
      data.triangles=String(state.gl.info.render.triangles);
      data.drawCalls=String(state.gl.info.render.calls);
      data.position=camera.position.toArray().map(value=>value.toFixed(2)).join(",");
      data.angles=[camera.rotation.x,camera.rotation.y].map(value=>value.toFixed(3)).join(",");
      data.cameraMode=mode;
      data.floor=String(level);
      data.textures=String(gl.info.memory.textures);
      data.geometries=String(gl.info.memory.geometries);
      const place=locate(pose.current.position.x,pose.current.position.z,rooms);
      data.zone=place.zone;
      data.headquarters=String(!!state.scene.getObjectByName("Headquarters"));
      const key=level+":"+place.zone+":"+place.roomId+":"+place.entrance;
      if(!route.current.length&&key!==locationKey.current){
        locationKey.current=key;
        onLocation(place);
      }
      data.campusAssets=String(!!state.scene.getObjectByName("Blender campus assets"));
      data.travelling=String(mode==="walk"&&route.current.length>0);
      const marker=mapMarker.current;
      if(marker){
        const walk=pose.current;
        const point=campusMapPosition(walk.position.x,walk.position.z,end);
        marker.hidden=false;
        marker.style.left=point.x+"%";
        marker.style.top=point.y+"%";
        marker.style.setProperty("--walking-heading",(-walk.yaw)+"rad");
      }
      elapsedSinceTelemetry.current=0;
    }
  });
  return null;
}
