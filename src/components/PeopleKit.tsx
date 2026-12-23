import {useEffect,useMemo,useState,type ReactNode} from "react";
import {DoubleSide,Mesh,MeshStandardMaterial,type Group} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {employeeLook} from "./EmployeeCharacter";

// Rocketbox avatars (MIT), posed and baked in Blender: 0–7 employees, 8 the director.
export const employeeAvatars=8,directorAvatar=8;
export const avatarFor=(id:string)=>employeeLook(id).seed%employeeAvatars;

// shortcut: loaded avatars stay cached for the app's lifetime (~3 MB for all nine); add disposal if the set grows.
const cache=new Map<number,Promise<Group>>();
function load(index:number){
  let kit=cache.get(index);
  if(!kit){
    kit=new GLTFLoader().loadAsync(new URL("/palace/people/avatar-"+index+".glb",window.location.href).href).then(({scene})=>{
      scene.traverse(o=>{
        if(!(o instanceof Mesh))return;
        o.castShadow=true;o.receiveShadow=true;
        const m=o.material as MeshStandardMaterial;
        if(m.name.endsWith("_hair")){m.alphaTest=.5;m.transparent=false;m.side=DoubleSide;m.depthWrite=true}
      });
      return scene;
    });
    kit.catch(()=>cache.delete(index));
    cache.set(index,kit);
  }
  return kit;
}

// Faces +Z with the feet at the origin; shows the fallback until the scan arrives or if it fails.
export function Avatar({index,pose,fallback=null}:{index:number;pose:"seated"|"standing";fallback?:ReactNode}){
  const [kit,setKit]=useState<Group|null>(null);
  useEffect(()=>{
    let live=true;
    load(index).then(scene=>{if(live)setKit(scene)},()=>{});
    return ()=>{live=false};
  },[index]);
  const model=useMemo(()=>kit?.getObjectByName("Avatar"+index+"_"+pose)?.clone(true),[kit,index,pose]);
  return model?<primitive object={model}/>:<>{fallback}</>;
}
