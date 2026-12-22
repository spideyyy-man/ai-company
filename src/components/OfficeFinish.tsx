import {useEffect,useMemo,useState} from "react";
import {CanvasTexture,MirroredRepeatWrapping,RepeatWrapping,SRGBColorSpace,Texture,TextureLoader} from "three";
import {Box} from "./OfficePrimitives";

// Share the decoded image and GPU source. Each room needs its own UV transform.
let carpetSource: Promise<Texture | null> | undefined;
function loadCarpet(){
 return carpetSource ??= new TextureLoader().loadAsync("/palace/heather-carpet.webp")
  .catch(() => { carpetSource=undefined; return null; });
}

function useCarpet(width:number){
 const [source,setSource]=useState<Texture | null>(null);
 useEffect(()=>{
  let active=true;
  loadCarpet().then(image=>{if(active)setSource(image)});
  return ()=>{active=false};
 },[]);
 const carpet=useMemo(()=>{
  if(!source)return null;
  const map=source.clone();
  map.colorSpace=SRGBColorSpace;
  map.wrapS=map.wrapT=MirroredRepeatWrapping;
  // 60 cm of weave along both axes, even for non-integer room widths.
  map.repeat.set((width-.08)/.6,6.16/.6);
  map.anisotropy=4;
  return map;
 },[source,width]);
 useEffect(()=>()=>carpet?.dispose(),[carpet]);
 return carpet;
}

export function RoomFinish({width,accent}:{width:number;accent:string}){
 const carpet=useCarpet(width);
 const texture=useMemo(()=>{const c=document.createElement("canvas");c.width=256;c.height=128;const g=c.getContext("2d")!;g.fillStyle="#878780";g.fillRect(0,0,256,128);for(let i=0;i<128;i++){g.fillStyle=i%3?"#54595655":"#a9aaa488";g.fillRect(0,i,256,.7)}for(let i=0;i<256;i+=2){g.fillStyle="#76797480";g.fillRect(i,0,.6,128)}g.strokeStyle="#696d67";g.strokeRect(0,0,255,127);const t=new CanvasTexture(c);t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(width,6);t.colorSpace=SRGBColorSpace;return t},[width]);useEffect(()=>()=>texture.dispose(),[texture]);
 return <><mesh receiveShadow rotation-x={-Math.PI/2} position-y={.009}><planeGeometry args={[width-.08,6.16]}/><meshStandardMaterial map={carpet ?? texture} roughness={.94}/></mesh>
 {[-1,1].map(k=><group key={k}>
 <Box p={[k*(width/2-.05),.23,0]} s={[.1,.46,6.3]} c={accent}/>
 <mesh position={[k*(width/2-.04),1.70,0]}><boxGeometry args={[.025,2.46,6.17]}/><meshStandardMaterial color="#a9cfc9" transparent opacity={.095} depthWrite={false} roughness={.17}/></mesh>
 {[-2.6,-.6,1.4,2.98].map(z=><Box key={z} p={[k*(width/2-.05),1.7,z]} s={[.07,2.93,.055]} c="#575d59" metal={.55}/>)}
 <Box p={[k*(width/2-.05),2.98,0]} s={[.1,.19,6.24]} c="#716657"/>
 <group position={[k*(width/2-.54),0,-3.01]}>{Array.from({length:6},(_,i)=><Box key={i} p={[(i-2.5)*.135,1.68,0]} s={[.062,3.2,.1]} c={i%2?"#986f50":"#af8867"}/>)}</group>
 </group>)}
 <group position-y={3.15}>{[-.9,.9].map(x=><group key={x} position-x={x}><Box p={[0,0,0]} s={[.035,.26,.035]} c="#424b49"/><Box p={[0,-.143,0]} s={[1.36,.09,.24]} c="#515b58"/><Box p={[0,-.193,0]} s={[1.27,.027,.19]} c="#fff0ce" glow/></group>)}</group></>
}
export function DeskTools({accent}:{accent:string}){
 return <><mesh position={[.47,.74,-.43]}><cylinderGeometry args={[.068,.089,.027,20]}/><meshStandardMaterial color="#a98d68" metalness={.6} roughness={.4}/></mesh>
 <Box p={[.47,.87,-.43]} s={[.019,.27,.019]} c="#b19873" metal={.6}/><mesh position={[.47,1.012,-.43]}><coneGeometry args={[.10,.13,24]}/><meshStandardMaterial color={accent} roughness={.36}/></mesh>
 <Box p={[-.45,.738,-.22]} s={[.18,.027,.22]} c="#d5c3a8"/><Box p={[-.45,.756,-.22]} s={[.18,.009,.22]} c={accent}/>
 {Array.from({length:3},(_,row)=><Box key={row} p={[0,.745,-.258+row*.037]} s={[.39,.005,.014]} c="#919492"/>)}</>
}
export function CityWindow({end}:{end:number}){
 const skyline=useMemo(()=>{const c=document.createElement("canvas");c.width=1200;c.height=400;const g=c.getContext("2d")!;
 const sky=g.createLinearGradient(0,0,0,400);sky.addColorStop(0,"#7a9eae");sky.addColorStop(.56,"#decaaf");sky.addColorStop(1,"#a3aca4");g.fillStyle=sky;g.fillRect(0,0,1200,400);
 for(let layer=0;layer<3;layer++){for(let i=-1;i<42;i++){const w=23+((i+11)*7)%31,h=40+30*layer+Math.abs(Math.sin(i*7.4+layer))*95,x=i*32+layer*13;
 g.fillStyle=["#9ca5a0","#879396","#657a82"][layer];g.fillRect(x,400-h,w,h);g.fillStyle=layer===2?"#b1b7a7":"#b9bdb1";for(let j=5;j<w-3;j+=8){for(let y=407-h;y<400;y+=12){if((j+y)%3>1)g.fillRect(x+j,y,3,4)}}}}
 const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;return t},[]);useEffect(()=>()=>skyline.dispose(),[skyline]);
 return <>{[end-.06,7.58].map((z,i)=><mesh key={z} position={[0,2.04,z]} rotation-y={i?Math.PI:0}><planeGeometry args={[18.9,2.52]}/><meshBasicMaterial map={skyline}/></mesh>)}</>
}
