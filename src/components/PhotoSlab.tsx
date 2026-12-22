import {useEffect,useMemo} from "react";
import {photoMaterial,type PhotoKind} from "./photoDetail";

type Vec=[number,number,number];
/** A box like OfficePrimitives' Box, with a photographed top surface (paving or deck). */
export function PhotoSlab({p,s,c,kind}:{p:Vec;s:Vec;c:string;kind:PhotoKind}){
 const material=useMemo(()=>photoMaterial(kind,{color:c,roughness:kind==="deck"?.82:.9}),[kind,c]);
 useEffect(()=>()=>material.dispose(),[material]);
 return <mesh position={p} material={material} castShadow receiveShadow><boxGeometry args={s}/></mesh>;
}
