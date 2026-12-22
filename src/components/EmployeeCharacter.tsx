import {useMemo,useRef} from "react";
import {CanvasTexture,Group} from "three";
import {useFrame} from "@react-three/fiber";
import {Box} from "./OfficePrimitives";

type Vec=[number,number,number];
export function Oval({p,s,c}:{p:Vec;s:Vec;c:string}){
 return <mesh position={p} scale={s} castShadow><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={c} roughness={.76}/></mesh>
}
let blob:CanvasTexture|undefined;
function blobTexture(){
 if(blob)return blob;
 const canvas=document.createElement("canvas");canvas.width=canvas.height=64;
 const ctx=canvas.getContext("2d")!,g=ctx.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,"rgba(0,0,0,1)");g.addColorStop(.55,"rgba(0,0,0,.45)");g.addColorStop(1,"rgba(0,0,0,0)");
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 return blob=new CanvasTexture(canvas);
}
// Soft ground contact that moves with a figure; the sun's shadow map is only redrawn when the camera's route changes.
export function ContactShadow({size=.72,opacity=.42}:{size?:number;opacity?:number}){
 return <mesh rotation-x={-Math.PI/2} position-y={.006} renderOrder={1}><planeGeometry args={[size,size]}/><meshBasicMaterial map={blobTexture()} transparent opacity={opacity} depthWrite={false} toneMapped={false}/></mesh>
}
export function employeeLook(id:string){
 let seed=0;
 for(const char of id)seed=(seed*31+char.charCodeAt(0))>>>0;
 return {seed,skin:["#a76f50","#deb99c","#744a36","#c09170"][seed%4],
  jacket:["#38665f","#9b6245","#455f81","#796281","#897943"][(seed>>>3)%5],
  hair:["#292321","#5a4031","#392e28","#77675a"][(seed>>>6)%4],
  cut:(seed>>>10)%4,trousers:["#344456","#3e4843","#4c4244"][(seed>>>12)%3]}
}
export type Appearance=ReturnType<typeof employeeLook>;

// The origin is the waist. The same proportions, layering and face travel with the employee.
export function EmployeeUpperBody({look,seated,working=false}:{look:Appearance;seated:boolean;working?:boolean}){
 const head=useRef<Group>(null),arms=useRef<Group>(null);
 const reduced=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
 useFrame(({clock})=>{
  if(reduced.matches)return;
  const t=clock.elapsedTime+look.seed%23;
  if(head.current){head.current.rotation.y=Math.sin(t*.59)*.075;head.current.rotation.x=(seated?.075:0)+Math.sin(t*.82)*.023}
  if(arms.current)arms.current.rotation.x=seated&&working?Math.sin(t*7.9)*.075:0;
 });
 const {skin,hair,jacket,cut}=look;
 return <>
 <Oval p={[0,.20,0]} s={[.21,.25,.127]} c={jacket}/>
 <Oval p={[0,.30,.017]} s={[.234,.13,.127]} c={jacket}/>
 <Oval p={[0,.405,0]} s={[.069,.086,.065]} c={skin}/>
 <Box p={[0,.29,.129]} s={[.058,.18,.012]} c="#dfd6be"/>
 {[-1,1].map(side=><group key={side} position={[side*.049,.351,.134]} rotation-z={side*-.46}><Box p={[0,0,0]} s={[.040,.118,.016]} c={jacket}/></group>)}
 <Box p={[.111,.307,.121]} s={[.066,.043,.014]} c="#debb84"/>
 <group ref={head} position={[0,.54,0]}>
 <Oval p={[0,.016,-.006]} s={[.138,.158,.125]} c={skin}/>
 <Oval p={[0,-.059,.029]} s={[.106,.089,.093]} c={skin}/>
 {[-1,1].map(side=><group key={side}>
 <Oval p={[side*.137,-.001,-.009]} s={[.027,.046,.032]} c={skin}/>
 <Box p={[side*.05,.044,.112]} s={[.043,.011,.01]} c={hair}/>
 <Oval p={[side*.05,.023,.112]} s={[.013,.011,.009]} c="#312b28"/>
 </group>)}
 <Oval p={[0,-.003,.126]} s={[.022,.032,.027]} c={skin}/>
 <Oval p={[0,-.072,.12]} s={[.034,.006,.005]} c="#86574b"/>
 <Oval p={[0,.107,-.027]} s={[.144,.1,.13]} c={hair}/>
 {cut===0&&<Oval p={[-.069,.092,.068]} s={[.085,.062,.074]} c={hair}/>}
 {cut===1&&<Oval p={[0,.114,-.132]} s={[.089,.087,.078]} c={hair}/>}
 {cut===2&&[-1,0,1].map(k=><Oval key={k} p={[k*.066,.135,.034]} s={[.068,.077,.066]} c={hair}/>)}
 {cut===3&&[-1,1].map(k=><Oval key={k} p={[k*.107,.004,-.05]} s={[.047,.125,.075]} c={hair}/>)}
 </group>
 <group ref={arms} position-y={.295}>{[-1,1].map(side=><group key={side}>
 <Oval p={[side*.217,-.052,seated?.06:.015]} s={[.069,.137,.077]} c={jacket}/>
 <Oval p={[side*.224,seated?-.126:-.187,seated?.19:.043]} s={[.053,seated?.053:.105,seated?.139:.057]} c={jacket}/>
 <Oval p={[side*.219,seated?-.13:-.29,seated?.31:.064]} s={[.047,.047,.062]} c={skin}/>
 </group>)}</group>
 </>
}
