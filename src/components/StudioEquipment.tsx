import {Box,Print} from "./OfficePrimitives";
import type {Work} from "./WorkDesk";
export function StudioEquipment({kind,width,jobs,names}:{kind:string;width:number;jobs:Work[];names:Map<string,string>}){
 const side=width/2-.82;
 const job=jobs.find(j=>j.state==="review")??jobs[0];
 const deliverable=job?.deliveries[0];
 const lines=job?[job.title,job.criteria.slice(0,64),deliverable?.content.split("\n").find(s=>s.trim())??job.state]:["No brief assigned"];
 return <>
 {kind==="SYSTEMS"?<group position={[-side,0,-2.56]}>
 <Box p={[0,.91,0]} s={[.89,1.82,.68]} c="#2c363c" metal={.6}/>
 {Array.from({length:8},(_,i)=><group key={i} position-y={.21+i*.19}><Box p={[0,0,.36]} s={[.77,.14,.035]} c="#52616a" metal={.7}/><Box p={[0,0,.383]} s={[.54,.046,.01]} c="#232e34"/></group>)}
 <Print lines={["Systems",job?.state??"No active brief"]} w={.75} h={.23} y={1.98} z={.35}/>
 </group>:kind==="RESEARCH"?<group position={[-side,.025,-2.27]}>
 <Box p={[0,.74,0]} s={[1.15,.08,.7]} c="#977552"/><Box p={[0,.36,0]} s={[.13,.72,.24]} c="#626d6a"/><Box p={[0,1,.05]} s={[.63,.38,.06]} c="#63564a"/>
 <Print lines={["Research brief",...lines]} w={.61} h={.35} y={1} z={.087}/></group>:kind==="QUALITY"?<group position={[-side,0,-2.42]}>
 <Box p={[0,.8,0]} s={[1.12,1.6,.49]} c="#4b4754"/>
 <Print lines={["Review queue",...jobs.filter(j=>j.state==="review").map(j=>j.title).slice(0,3),jobs.filter(j=>j.state==="review").length+" pending"]} w={.99} h={.62} y={1.15} z={.254}/></group>:kind==="DESIGN"?<group position={[-side,0,-2.38]}><Box p={[0,.84,0]} s={[1.15,.075,.74]} c="#ab8862"/><Box p={[0,.42,0]} s={[.27,.84,.43]} c="#485e58"/><Box p={[0,1.09,-.1]} s={[.86,.46,.075]} c="#374c47"/><Print lines={["Design brief",...lines]} w={.82} h={.4} y={1.09} z={-.052}/></group>:null}
 {job&&<group position={[side-.12,1.53,-2.98]}><Print lines={["Ownership",names.get(job.owner)??"Previous employee",...(job.contributor?["With "+(names.get(job.contributor)??"previous employee")]:[]),job.state]} w={1.47} h={.69} y={0} z={0}/></group>}
 </>
}

