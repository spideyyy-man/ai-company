import {useMemo,useEffect} from "react";
import {useThree} from "@react-three/fiber";
import {Color,InstancedMesh,Mesh,Object3D} from "three";

// The view from the lakeside rail. Keep the long axis tangent to the bank.
const placements = [
  [-.18,.92, .26,-.32,.91],
  [1.31,1.06,.07,.18,.76],
  [2.79,.79,-.13,-.43,.74],
  [4.23,.82,.11, .55,1.09],
  [5.94,1.19,.20,.06,.98],
  [7.62,.91,-.08,.33,.78],
  [8.93,.65,.23,-.15,.86],
];
export function bankX(z:number,end:number){
 const along=(z-(end+11)/2)/((42-end)/2);
 return 22.7+.70*Math.sin(z*.29)+.48*Math.sin(z*.61+.5)+8*(1-Math.sqrt(Math.max(0,1-along*along)));
}
export function createShoreline(source:Mesh,end:number){
  const group=new InstancedMesh(source.geometry,source.material,placements.length);
  const pose=new Object3D();
  placements.forEach(([z,s,offset,angle,h],i)=>{
   pose.position.set(bankX(z,end)+offset,-.092,z);
   pose.scale.set(s,s*h,.75*s+.13);
   pose.rotation.y=Math.PI*.5+angle+Math.PI*(i%2);
   pose.updateMatrix();
   group.setMatrixAt(i,pose.matrix);
   group.setColorAt(i,new Color().setScalar(.61+.12*(i%3)));
  });
  group.computeBoundingSphere();
  group.castShadow=group.receiveShadow=true;
  group.name="Granite shoreline";
  return group;
}
export function ShorelineKit({source,end}:{source:Mesh;end:number}){
 const gl=useThree(s=>s.gl);
 const stones=useMemo(()=>createShoreline(source,end),[source,end]);
 useEffect(()=>{gl.shadowMap.needsUpdate=true;return ()=>{stones.dispose();gl.shadowMap.needsUpdate=true}},[stones,gl]);
 return <primitive object={stones}/>;
}
