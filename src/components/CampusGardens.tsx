import {MeshStandardMaterial} from "three";
import {photoMaterial} from "./photoDetail";
import {CampusSky} from "./CampusDaylight";
import {PhotoSlab} from "./PhotoSlab";
import {Box,Print} from "./OfficePrimitives";
// Italian cypress: a narrow column of overlapping foliage lobes, with photo grain for needles.
const cypressFoliage=photoMaterial("grass",{color:"#2c4531",roughness:.95});
const cypressBark=new MeshStandardMaterial({color:"#5b4636",roughness:1});
const lobes=[[0,.34,.15,.26],[.02,.46,.15,.26],[-.02,.58,.13,.24],[.01,.70,.10,.20],[0,.82,.065,.14]] as const;
function Cypress({x,z,h}:{x:number;z:number;h:number}){
 return <group position={[x,0,z]}><mesh position-y={h*.12} material={cypressBark}><cylinderGeometry args={[.09,.16,h*.24,8]}/></mesh>
 {lobes.map(([dx,y,r,len],i)=><mesh key={i} castShadow receiveShadow material={cypressFoliage} position={[dx*h,y*h,(i%2?.03:-.03)*h]} rotation-y={i*1.3} scale={[r*h,len*h,r*h*.92]}><sphereGeometry args={[1,14,10]}/></mesh>)}</group>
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

