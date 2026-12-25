import {useEffect,useMemo,useState} from "react";
import {useThree} from "@react-three/fiber";
import {Mesh,RepeatWrapping,SRGBColorSpace,type Object3D,type Texture,TextureLoader} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";

// Photographed CC0 surfaces and plants from Poly Haven (see docs/campus/ASSET_SOURCES.md).
export type Finish="plaster"|"wood";
type Maps={map:Texture;normalMap:Texture;roughnessMap:Texture};
const sets=new Map<Finish,Promise<Maps|null>>();
/** The shared colour, relief and roughness photos of one finish, or null if they cannot load. */
export function loadFinish(kind:Finish){
 let set=sets.get(kind);
 if(!set){
  // Plaster has no colour photo of its own; the wood one fills the slot and is never shown.
  const part=(name:string)=>new TextureLoader().loadAsync("/palace/"+(kind==="plaster"&&name==="color"?"wood":kind)+"-"+name+".webp");
  set=Promise.all([part("color"),part("normal"),part("rough")]).then(([map,normalMap,roughnessMap])=>{
   map.colorSpace=SRGBColorSpace;
   return {map,normalMap,roughnessMap};
  }).catch(()=>{sets.delete(kind);return null});
  sets.set(kind,set);
 }
 return set;
}
/** Copies that repeat `across` × `up` times; they share the decoded images. */
export function tiled(maps:Maps,across:number,up:number):Maps{
 const copy=(texture:Texture)=>{
  const t=texture.clone();
  t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(across,up);t.anisotropy=8;t.needsUpdate=true;
  return t;
 };
 return {map:copy(maps.map),normalMap:copy(maps.normalMap),roughnessMap:copy(maps.roughnessMap)};
}
/** A photographed material; the plain colour shows until the photos arrive. Indoors, so the meadow's green bounce is held back. */
// Plaster is painted: the paint colour stays, the photo gives its relief and sheen.
export function Finished({kind,across,up,color}:{kind:Finish;across:number;up:number;color:string}){
 const [source,setSource]=useState<Maps|null>(null);
 useEffect(()=>{let active=true;loadFinish(kind).then(maps=>{if(active)setSource(maps)});return ()=>{active=false}},[kind]);
 const maps=useMemo(()=>{
  if(!source)return null;
  const {map,...relief}=tiled(source,across,up);
  if(kind!=="plaster")return {map,...relief};
  map.dispose();return relief;
 },[source,kind,across,up]);
 useEffect(()=>()=>{if(maps)for(const t of Object.values(maps))t.dispose()},[maps]);
 return maps?<meshStandardMaterial key="photo" color={color} envMapIntensity={.3} {...maps}/>:<meshStandardMaterial key="plain" color={color} envMapIntensity={.3} roughness={.8}/>;
}

const plants=new Map<string,Promise<Object3D|null>>();
/** A potted plant scan; nothing is drawn if the file is missing. */
export function Plant({kind,p,scale=1,turn=0}:{kind:"tall"|"bushy";p:[number,number,number];scale?:number;turn?:number}){
 const [model,setModel]=useState<Object3D|null>(null);
 const gl=useThree(state=>state.gl);
 useEffect(()=>{
  let active=true;
  let kit=plants.get(kind);
  if(!kit){
   kit=new GLTFLoader().loadAsync("/palace/plant-"+kind+".glb").then(({scene})=>{
    scene.traverse(node=>{if(node instanceof Mesh){node.castShadow=true;node.receiveShadow=true}});
    return scene as Object3D;
   }).catch(()=>{plants.delete(kind);return null});
   plants.set(kind,kit);
  }
  kit.then(scene=>{if(active&&scene){setModel(scene.clone());gl.shadowMap.needsUpdate=true}});
  return ()=>{active=false};
 },[kind,gl]);
 return model?<primitive object={model} position={p} scale={scale} rotation-y={turn}/>:null;
}
