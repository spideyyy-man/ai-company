import {useEffect,useMemo,useState} from "react";
import {CanvasTexture,SRGBColorSpace} from "three";
import {Box} from "./OfficePrimitives";
import type {Work} from "./WorkDesk";

function fit(ctx:CanvasRenderingContext2D,value:string,width:number) {
  if(ctx.measureText(value).width<=width)return value;
  const letters=Array.from(value).slice(0,96);
  while(letters.length && ctx.measureText(letters.join("")+"…").width>width)letters.pop();
  return letters.join("")+"…";
}

// A physical wall display. The same scoped brief collection drives both the
// summary and the individual status rows. All operations stay in WorkDesk.
export function EngineeringBoard({name,count,open,enter}:{
  name:string;count:number;open:Work[];enter?:()=>void;
}) {
  const [focused,setFocused]=useState(false);
  const label=JSON.stringify(open.slice(0,3).map(w=>[w.title,w.state]));
  const total=open.length;
  const screen=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=1024;canvas.height=448;
    const ctx=canvas.getContext("2d")!;
    const background=ctx.createLinearGradient(0,0,900,420);
    background.addColorStop(0,"#19323c");
    background.addColorStop(1,"#0f2025");
    ctx.fillStyle=background;
    ctx.fillRect(0,0,1024,448);
    ctx.fillStyle="#fff4dc";
    ctx.font="600 52px Segoe UI";
    ctx.fillText(fit(ctx,name,934),40,70);
    ctx.fillStyle="#aecbcf";
    ctx.font="34px Segoe UI";
    ctx.fillText(count+" employee"+(count===1?"":"s")+"    /    "+total+" open assignment"+(total===1?"":"s"),40,122);
    const rows=JSON.parse(label) as string[][];
    rows.forEach(([title,state],i)=>{
      const y=154+65*i;
      ctx.fillStyle="#d6ede82a";
      ctx.fillRect(40,y,944,2);
      ctx.font="600 36px Segoe UI";
      ctx.fillStyle="#edf8f5";
      ctx.fillText(fit(ctx,title,700),40,y+45);
      ctx.fillStyle="#f8cb8b";
      ctx.fillText(fit(ctx,state,208),756,y+45);
    });
    if(!total){
      ctx.font="38px Segoe UI";
      ctx.fillText("No open assignments",40,245);
    }
    if(enter) {
      ctx.fillStyle=focused?"#f9d3a2":"#275052";
      ctx.fillRect(0,369,1024,79);
      ctx.fillStyle=focused?"#122933":"#fff6dd";
      ctx.font="600 37px Segoe UI";
      ctx.fillText("Open department desk   ↗",40,420);
      if(total>3)ctx.fillText("+"+(total-3)+" more",745,420);
    }
    const tex=new CanvasTexture(canvas);
    tex.colorSpace=SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  },[name,count,total,label,focused,!!enter]);
  useEffect(()=>()=>screen.dispose(),[screen]);
  return <group position={[0,1.85,-2.97]}
    onPointerOver={e=>{e.stopPropagation();setFocused(true)}} onPointerOut={()=>setFocused(false)}
    onClick={e=>{if(enter){e.stopPropagation();enter()}}}>
    <Box p={[0,0,0]} s={[3.98,1.8,.14]} c="#172326" metal={.36}/>
    <Box p={[0,-.9,.047]} s={[3.9,.018,.049]} c={focused?"#f6c381":"#bea07f"} metal={.53}/>
    <mesh position-z={.071}><planeGeometry args={[3.86,1.69]}/><meshBasicMaterial map={screen} toneMapped={false}/></mesh>
    <Box p={[0,-1.22,.012]} s={[.08,.62,.07]} c="#555b58" metal={.42}/>
    <Box p={[0,-1.5,.043]} s={[2.8,.135,.16]} c="#373e41" metal={.32}/>
  </group>;
}
