import {useEffect,useMemo} from "react";
import {CanvasTexture,SRGBColorSpace} from "three";
type Vec=[number,number,number];
export function Box({p,s,c,metal=0,glow=false}:{p:Vec;s:Vec;c:string;metal?:number;glow?:boolean}){
 return <mesh position={p} castShadow={!glow} receiveShadow><boxGeometry args={s}/>{glow?<meshBasicMaterial color={c}/>:<meshStandardMaterial color={c} metalness={metal} roughness={metal?.37:.76}/>}</mesh>
}
export function Print({lines,w,h,x=0,y,z,bg="#172c32",ink="#fff1d2"}:{lines:string[];w:number;h:number;x?:number;y:number;z:number;bg?:string;ink?:string}){
 const value=lines.join("\n");
 const tex=useMemo(()=>{const cv=document.createElement("canvas");cv.width=768;cv.height=Math.max(96,Math.round(768*h/w));const g=cv.getContext("2d")!;g.fillStyle=bg;g.fillRect(0,0,cv.width,cv.height);const rows=value.split("\n");const step=cv.height/(rows.length+.35);g.textBaseline="middle";rows.forEach((line,i)=>{g.fillStyle=i? "#d5e4dd":ink;g.font=(i?"400 ":"600 ")+Math.min(step*.72,72)+"px Segoe UI";g.fillText(line,24,step*(i+.65),720)});const map=new CanvasTexture(cv);map.colorSpace=SRGBColorSpace;return map},[value,bg,ink,w,h]);useEffect(()=>()=>tex.dispose(),[tex]);
 return <mesh position={[x,y,z]}><planeGeometry args={[w,h]}/><meshBasicMaterial map={tex} toneMapped={false}/></mesh>
}
