import {useEffect,useMemo} from "react";
import {useLoader,useFrame,useThree} from "@react-three/fiber";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {CanvasTexture,RepeatWrapping,SRGBColorSpace,Mesh,MeshStandardMaterial} from "three";
import {Box,Print} from "./OfficePrimitives";
import type {DepartmentPlan} from "../scene/officeLayout";
function Ficus({x,z}:{x:number;z:number}){
 const {scene}=useLoader(GLTFLoader,"/palace/ficus.glb");
 const obj=useMemo(()=>{const colors:Record<string,string>={"Stoneware":"#987452","Soil":"#3c3126","Bark":"#705236","Young leaves":"#6e9148","Glossy leaves":"#385e37","Leaf shade":"#2e5137"};const copy=scene.clone(true);copy.traverse(n=>{if(n instanceof Mesh){n.castShadow=true;n.receiveShadow=true;for(const m of Array.isArray(n.material)?n.material:[n.material])if(m instanceof MeshStandardMaterial && colors[m.name])m.color.set(colors[m.name])}});return copy},[scene]);return <primitive object={obj} position={[x,0,z]}/>
}
export function Ambience({sound,end}:{sound:AudioContext;end:number}){
 const camera=useThree(s=>s.camera);const source=useMemo(()=>sound.createOscillator(),[sound]);
 useEffect(()=>{const gain=sound.createGain(),pan=sound.createPanner();gain.gain.value=.024;source.frequency.value=84;pan.positionX.value=1;pan.positionZ.value=end;pan.positionY.value=2;pan.refDistance=3;pan.rolloffFactor=.55;source.connect(gain).connect(pan).connect(sound.destination);source.start();return()=>{source.stop();source.disconnect();gain.disconnect();pan.disconnect()}},[source,sound,end]);
 useFrame(()=>{const l=sound.listener;if(l.positionX){l.positionX.value=camera.position.x;l.positionY.value=camera.position.y;l.positionZ.value=camera.position.z;l.forwardX.value=-Math.sin(camera.rotation.y);l.forwardZ.value=-Math.cos(camera.rotation.y)}});return null
}
export function AtriumDetails({rooms,end,enter}:{rooms:DepartmentPlan[];end:number;enter:(s:string)=>void}){
 const mat=useMemo(()=>{const cv=document.createElement("canvas");cv.width=cv.height=256;const ctx=cv.getContext("2d")!;ctx.fillStyle="#a59c88";ctx.fillRect(0,0,256,256);
 let seed=291;for(let i=0;i<4600;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed%256,y=(seed>>>9)%256;ctx.fillStyle=i%2?"#ece4d031":"#554e4031";ctx.fillRect(x,y,2,1)}ctx.strokeStyle="#746e60";ctx.strokeRect(.5,.5,255,255);const t=new CanvasTexture(cv);t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(12,(7.6-end)/1.5);return t},[end]);useEffect(()=>()=>mat.dispose(),[mat]);
 return <><mesh rotation-x={-Math.PI/2} position={[0,-.007,(7.6+end)/2]} receiveShadow><planeGeometry args={[18.9,7.6-end]}/><meshStandardMaterial map={mat} roughness={.53}/></mesh>
 {[-1,1].map(k=><group key={k}><Ficus x={k*2.55} z={2.25}/><Ficus x={k*2.55} z={end+1.1}/>
 <Box p={[k*4.4,.42,4.9]} s={[1.7,.2,.66]} c="#876751"/><Box p={[k*4.4,.71,5.17]} s={[1.7,.52,.14]} c="#46645f"/>
 <Box p={[k*4.4,1.67,7.48]} s={[2.6,1.45,.06]} c="#b08455"/>
 </group>)}
 {rooms.map(r=><group key={r.id} position={[r.side*2.68,2.45,r.z+1.1]} onClick={e=>{e.stopPropagation();enter(r.id)}}>
 <Box p={[0,0,0]} s={[1.28,.32,.06]} c="#263b3d"/><Print lines={[r.name]} w={1.23} h={.27} y={0} z={.035}/>
 </group>)}
 <group position={[0,2.91,.6]}><Box p={[0,0,0]} s={[2.95,.46,.08]} c="#304544"/><Print lines={["DEPARTMENTS   ↑","Delivery & review   ·   far end"]} w={2.87} h={.41} y={0} z={.05}/></group>
 </>}

