import {CampusSky} from "./CampusDaylight";
import {PhotoSlab} from "./PhotoSlab";
import {Box,Print} from "./OfficePrimitives";
function Cypress({x,z,h}:{x:number;z:number;h:number}){
 return <group position={[x,0,z]}><mesh position-y={h*.22}><cylinderGeometry args={[.13,.22,h*.45,8]}/><meshStandardMaterial color="#735d47"/></mesh>
 <mesh castShadow position-y={h*.57} scale={[h*.19,h*.47,h*.17]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#406951" flatShading/></mesh>
 <mesh castShadow position={[.11,h*.77,0]} scale={[h*.11,h*.32,h*.12]}><icosahedronGeometry args={[1,1]}/><meshStandardMaterial color="#63825a" flatShading/></mesh></group>
}
export function CampusGardens({end,onLake}:{end:number;onLake:()=>void}){
 return <><CampusSky/>
 {[-1,1].map(k=><group key={k}>
 {[12.4,end+4].map((z,i)=><Cypress key={i} x={k*(i===0?8.6:6.1)} z={z} h={4.4+i*.5}/>)}
 <Box p={[k*5.5,.19,1.25]} s={[1.25,.39,3.6]} c="#c0b59c"/>
 <Box p={[k*5.5,.49,1.25]} s={[1.08,.24,3.36]} c="#718058"/>
 </group>)}

 <group position={[18.8,0,4]} onClick={e=>{e.stopPropagation();onLake()}}>
 <PhotoSlab kind="deck" p={[0,.01,0]} s={[3.7,.16,4]} c="#a28869"/>
 <Box p={[1.72,.78,0]} s={[.09,.08,4]} c="#7d654e"/>{[-1.83,0,1.83].map(z=><Box key={z} p={[1.72,.41,z]} s={[.08,.76,.08]} c="#7d654e"/>)}
 <Print lines={["Lakeside terrace"]} w={1.8} h={.34} y={1.1} z={1.57}/>
 </group>

 </>}

