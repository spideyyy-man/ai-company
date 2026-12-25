import {useMemo,useEffect} from "react";
import {BoxGeometry,Color,DoubleSide,InstancedMesh,Matrix4,MeshStandardMaterial} from "three";
import {photoMaterial} from "./photoDetail";
import {PhotoSlab} from "./PhotoSlab";
import { CampusAssets, useCampusKit } from "./CampusAssets";
import {CampusSurface} from "./CampusSurface";
import {Box} from "./OfficePrimitives";
import {campusProps,type DepartmentPlan} from "../scene/officeLayout";
function Roof({room}:{room:DepartmentPlan}){
 const tint=/testing|qa/i.test(room.name)?"#82504a":/backend/i.test(room.name)?"#376065":/research/i.test(room.name)?"#a67946":"#587562";
 return <group position={[room.x,0,room.z]}>
 <Box p={[0,3.47,0]} s={[6.85,.22,room.width+.65]} c={tint}/>
 {[-1,1].map(k=><Box key={k} p={[k*3.36,2.86,0]} s={[.09,.48,room.width+.57]} c={tint}/>)}
 {/backend/i.test(room.name)?<group position={[room.side*1.4,3.64,0]}>{[-2,-1,0,1,2].map(k=><Box key={k} p={[0,.23,k*.85]} s={[1.55,.46,.49]} c="#44565c" metal={.56}/>)}</group>:
 /qa|testing/i.test(room.name)?<group position={[0,3.48,0]}><mesh position-y={.4}><sphereGeometry args={[1.32,20,12,0,Math.PI*2,0,Math.PI/2]}/><meshStandardMaterial color="#bcc5b9" metalness={.42} roughness={.45}/></mesh><Box p={[0,.17,0]} s={[3,.35,3]} c="#655c54"/></group>:
 <group position-y={3.68}>{[-1,1].map(k=><group key={k} rotation-z={k*.18} position-x={k*1.4}><Box p={[0,0,0]} s={[2.85,.13,room.width+.35]} c={tint}/></group>)}</group>}
 <Box p={[-room.side*4.22,.013,0]} s={[2.24,.055,2.55]} c="#cabfa7"/>
 <Box p={[-room.side*6.12,-.025,0]} s={[5.6,.08,2.2]} c="#c6b299"/>
 </group>
}
function BridgeBoards(){
 const deck=useMemo(()=>{
   const geometry=new BoxGeometry(6.93,.042,.328);
   const material=photoMaterial("deck",{color:"#ffffff",roughness:.82});
   const mesh=new InstancedMesh(geometry,material,60);
   const transform=new Matrix4();
   for(let index=0;index<mesh.count;index++){
     mesh.setMatrixAt(index,transform.makeTranslation(0,.075,-10.05+index*.34));
     mesh.setColorAt(index,new Color("#a48a6b").multiplyScalar(.90+((index*37)%17)*.012));
   }
   mesh.receiveShadow=true;
   mesh.computeBoundingSphere();
   return mesh;
 },[]);
 useEffect(()=>()=>{deck.dispose();deck.geometry.dispose();(deck.material as MeshStandardMaterial).map?.dispose();(deck.material as MeshStandardMaterial).dispose();},[deck]);
 return <primitive object={deck}/>;
}

// The built parts of the campus; the land itself is the photographed valley (Valley.tsx).
export function CampusLandscape({rooms,end}:{rooms:DepartmentPlan[];end:number}){
 const kit=useCampusKit();
 const length=12-end;
 return <>
 {kit?<CampusAssets kit={kit} end={end}/>:campusProps(end).map(prop=><Box key={prop.x+","+prop.z} p={[prop.x,prop.kind==="Bench"?.24:.49,prop.z]} s={[prop.halfX*2,prop.kind==="Bench"?.48:.98,prop.halfZ*2]} c="#776a53"/>)}
 <CampusSurface kind={2} x={0} y={.02} z={(12+end)/2} w={5} h={length} color="#d4c1a3"/>
 <group position={[0,2.37,22]} rotation-x={-Math.atan(.24)}><PhotoSlab kind="deck" p={[0,0,0]} s={[7,.13,20.57]} c="#a88b70"/>
 <BridgeBoards/>
 {[-1,1].map(k=><group key={k}><Box p={[k*3.56,.83,0]} s={[.11,.11,20.57]} c="#79644d"/>{Array.from({length:9},(_,i)=><Box key={i} p={[k*3.56,.4,i*2.5-10]} s={[.12,.85,.12]} c="#716653"/>)}</group>)}</group>
 <PhotoSlab kind="deck" p={[0,4.74,34]} s={[9,.13,4.3]} c="#a88b70"/>
 {[-1,1].map(k=><PhotoSlab kind="paving" key={k} p={[k*18,-.025,(end+4)/2]} s={[2.2,.07,5-end]} c="#b8ab91"/>)}
 {[4,end+3].map(z=><PhotoSlab kind="paving" key={z} p={[0,-.015,z]} s={[37,.065,2.15]} c="#b8ab91"/>)}
 {rooms.map(r=><Roof room={r} key={r.id}/>)}
 <group position={[0,0,end-3.7]}>
   <mesh position-y={.19} receiveShadow><cylinderGeometry args={[4.65,4.8,.38,36]}/><meshStandardMaterial color="#8f8c80" roughness={.88}/></mesh>
   <mesh position-y={1.92}><cylinderGeometry args={[3.82,3.82,3.16,36,1,true]}/><meshPhysicalMaterial color="#45696b" metalness={.56} roughness={.27} transparent opacity={.69} side={DoubleSide}/></mesh>
   <mesh position-y={3.56} castShadow><cylinderGeometry args={[4.28,4.28,.23,36]}/><meshStandardMaterial color="#343e3d" metalness={.42} roughness={.57}/></mesh>
   <mesh position-y={3.65} castShadow><sphereGeometry args={[3.92,40,16,0,Math.PI*2,0,Math.PI/2]}/><meshStandardMaterial color="#65817a" metalness={.48} roughness={.44}/></mesh>
   {Array.from({length:18},(_,i)=>{
     const angle=i*Math.PI/9;
     return <Box key={i} p={[Math.cos(angle)*3.82,1.94,Math.sin(angle)*3.82]} s={[.09,3.38,.09]} c="#625849" metal={.55}/>;
   })}
   <pointLight position={[0,2.62,1.2]} intensity={22} distance={8} color="#ffcc88"/>
 </group>

 </>
}
