import {Valley} from "./Valley";
import {PhotoSlab} from "./PhotoSlab";
import {Box,Print} from "./OfficePrimitives";
export function CampusGardens({onLake}:{end:number;onLake:()=>void}){
 return <><Valley/>
 {[-1,1].map(k=><group key={k}>
 <Box p={[k*5.5,.19,1.25]} s={[1.25,.39,3.6]} c="#c0b59c"/>
 <Box p={[k*5.5,.49,1.25]} s={[1.08,.24,3.36]} c="#718058"/>
 </group>)}

 <group position={[18.8,0,4]} onClick={e=>{e.stopPropagation();onLake()}}>
 <PhotoSlab kind="deck" p={[0,.01,0]} s={[3.7,.16,4]} c="#a28869"/>
 <Box p={[1.72,.78,0]} s={[.09,.08,4]} c="#7d654e"/>{[-1.83,0,1.83].map(z=><Box key={z} p={[1.72,.41,z]} s={[.08,.76,.08]} c="#7d654e"/>)}
 <Print lines={["Valley terrace"]} w={1.8} h={.34} y={1.1} z={1.57}/>
 </group>

 </>}
