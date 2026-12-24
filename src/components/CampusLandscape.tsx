import {useMemo,useEffect,useState} from "react";
import {BoxGeometry,BufferGeometry,Float32BufferAttribute,Color,DoubleSide,InstancedMesh,Matrix4,MeshStandardMaterial} from "three";
import {photoMaterial} from "./photoDetail";
import {PhotoSlab} from "./PhotoSlab";
import { CampusAssets, kitPineSites, useCampusKit } from "./CampusAssets";
import {CampusSurface} from "./CampusSurface";
import {Box} from "./OfficePrimitives";
import {campusProps,type DepartmentPlan} from "../scene/officeLayout";
import {Group,Mesh,MeshBasicMaterial,Object3D,PlaneGeometry,SRGBColorSpace,Texture,TextureLoader} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {useThree} from "@react-three/fiber";
import {ShorelineKit,bankX} from "./ShorelineKit";
import {grassSites,grassTufts,slopeSites,type TreeSite} from "./forest";
const shoreNames=["ShorelineGranite"];
// "Rock Moss Set 01" (Poly Haven, CC0), simplified in Blender; see docs/campus/ASSET_SOURCES.md.
const rockNames=["Rock1","Rock2","Rock3","Rock4","Rock5","Rock6"];
// Distant trees are two crossed cut-out pictures rendered in Blender from the scanned trees:
// "Island Tree 02" and "Fir Sapling" (Poly Haven, CC0). Frame = picture height / tree height.
const cardFiles={broadleaf:"/palace/forest-broadleaf.webp",fir:"/palace/forest-fir.webp"},cardFrame={broadleaf:4.29/3.41,fir:1.33/1.30};
type Cards={broadleaf:Texture;fir:Texture};
function useForestCards(){
 const [cards,setCards]=useState<Cards|null>(null);
 useEffect(()=>{
   let live=true;const loader=new TextureLoader();
   Promise.all([loader.loadAsync(cardFiles.broadleaf),loader.loadAsync(cardFiles.fir)]).then(([broadleaf,fir])=>{
     for(const texture of [broadleaf,fir])texture.colorSpace=SRGBColorSpace;
     if(live)setCards({broadleaf,fir});else{broadleaf.dispose();fir.dispose()}
   },()=>{/* Faceted trees stay if the pictures are unavailable. */});
   return ()=>{live=false};
 },[]);
 useEffect(()=>()=>{cards?.broadleaf.dispose();cards?.fir.dispose()},[cards]);
 return cards;
}
function ForestCards({cards,trees,tint="#d9dccf"}:{cards:Cards;trees:TreeSite[];tint?:string}){
 const meshes=useMemo(()=>(["broadleaf","fir"] as const).map(kind=>{
   const plane=new PlaneGeometry(1,1).translate(0,.5,0);
   const geometry=mergeGeometries([plane,plane.clone().rotateY(Math.PI/2)])!;plane.dispose();
   const material=new MeshBasicMaterial({map:cards[kind],alphaTest:.5,side:DoubleSide,color:tint});
   const mine=trees.filter(tree=>tree[3]===(kind==="fir"));
   const mesh=new InstancedMesh(geometry,material,mine.length),pose=new Object3D();
   mine.forEach(([x,z,h,,y=-.09],i)=>{
     pose.position.set(x,y,z);pose.rotation.set(0,(x*3.1+z*1.7)%6.28,0);
     // Faceted pines were drawn taller than their trunk height; the fir picture is slender, so widen it a little.
     pose.scale.set(h*cardFrame[kind]*(kind==="fir"?1.25:1.1),h*cardFrame[kind]*(kind==="fir"?1.1:1),h*cardFrame[kind]*(kind==="fir"?1.25:1.1));
     pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
   });
   mesh.computeBoundingSphere();
   return mesh;
 }),[cards,trees,tint]);
 useEffect(()=>()=>meshes.forEach(mesh=>{mesh.geometry.dispose();(mesh.material as MeshBasicMaterial).dispose();mesh.dispose()}),[meshes]);
 return <>{meshes.map((mesh,i)=><primitive key={i} object={mesh}/>)}</>;
}
function ShoreRocks({kit,stones}:{kit:Group;stones:Point[]}){
 const meshes=useMemo(()=>rockNames.map((name,k)=>{
   const source=kit.getObjectByName(name) as Mesh;
   const geometry=source.geometry.clone();geometry.computeBoundingBox();
   const box=geometry.boundingBox!,size=Math.max(box.max.x-box.min.x,box.max.z-box.min.z);
   // Centre each rock on its base so a stone's radius maps to its footprint.
   geometry.translate(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
   const mine=stones.filter((_,i)=>i%rockNames.length===k);
   // Cool the mossy brown scan towards the grey granite of the terrace clusters.
   (source.material as MeshStandardMaterial).color.setRGB(.74,.86,1.02);
   const mesh=new InstancedMesh(geometry,source.material,mine.length),pose=new Object3D();
   mine.forEach(([x,z,r],i)=>{
     pose.position.set(x,-.16,z);pose.rotation.set(0,(x*7.1+z*3.7)%6.28,0);pose.scale.setScalar(2.1*r/size);
     pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
   });
   mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();
   return mesh;
 }),[kit,stones]);
 useEffect(()=>()=>meshes.forEach(mesh=>{mesh.geometry.dispose();mesh.dispose()}),[meshes]);
 return <>{meshes.map((mesh,i)=><primitive key={i} object={mesh}/>)}</>;
}
type Point=[number,number,number];
function terrain(end:number, rooms:DepartmentPlan[], useAuthoredRidges:boolean,stoneKit:boolean,scanRocks:boolean,treeCards:boolean){
 const positions:number[]=[],colors:number[]=[],stones:Point[]=[],trees:[number,number,number,boolean][]=[];
 let seed=4912;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function triangle(a:Point,b:Point,c:Point,tint:string,light=1){
  positions.push(...a,...b,...c);const color=new Color(tint).multiplyScalar(light);
  for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b)
 }
 // An irregular ring mesh serves both as a tree crown and as a weathered shore rock.
 function crown(x:number,y:number,z:number,r:number,h:number,tint:string,pointed=false,stone=false){
  const sides=7,phase=random()*6.28;
  const rings:Point[][]=[];
  const profile=pointed?[.15,.98,.58,.69,.30,.39,.02]:[.18,.84,1,.81,.22];
  const leanX=(random()-.5)*r*.43,leanZ=(random()-.5)*r*.43;
  for(let row=0;row<profile.length;row++){
   const t=row/(profile.length-1),ring:Point[]=[];
   for(let i=0;i<sides;i++){
    const angle=phase+i*2*Math.PI/sides+row*.10;
    const radius=profile[row]*r*(.84+random()*.28);
    ring.push([x+Math.cos(angle)*radius+t*leanX,y+h*(t+Math.sin(angle*3)*.024),z+Math.sin(angle)*radius+t*leanZ]);
   }
   rings.push(ring);
  }
  for(let j=1;j<rings.length;j++)for(let i=0;i<sides;i++){
   const next=(i+1)%sides,low=rings[j-1],hi=rings[j];
   const shade=.84+j*.027;
   triangle(low[i],hi[i],low[next],tint,shade);triangle(hi[i],hi[next],low[next],tint,shade);
  }
  // Prevent a view into the dark underside of distant and fallback stones.
  if(stone){
   const top=rings[rings.length-1];
   for(let i=1;i<sides-1;i++)triangle(top[0],top[i+1],top[i],tint,.96);
  }
 }
 function trunk(x:number,z:number,h:number,r:number){
  for(let i=0;i<5;i++){
   const a=i*2*Math.PI/5,b=(i+1)*2*Math.PI/5;
   triangle([x+r*Math.cos(a),-.09,z+r*Math.sin(a)],[x,h,z],[x+r*Math.cos(b),-.09,z+r*Math.sin(b)],"#74634d");
  }
 }
 // Continuous irregular ridgelines, with alpine snow only above the tree line.
 for(let layer=0;!useAuthoredRidges&&layer<3;layer++){
  const ridge:Point[]=[],shoulder:Point[]=[];
  for(let i=0;i<=76;i++){
   const a=i/76*2*Math.PI,r=66+layer*28+8*Math.sin(a*7+layer);
   const h=7+layer*4+Math.pow(.5+.5*Math.cos(a*9+layer*4),2)*12+random()*3;
   ridge.push([Math.sin(a)*r,h,end*.47+Math.cos(a)*r]);
   shoulder.push([Math.sin(a)*(r-9),h*.62,end*.47+Math.cos(a)*(r-9)]);
  }
  ridge[76]=ridge[0];shoulder[76]=shoulder[0];
  for(let i=0;i<76;i++){
   const a=ridge[i],b=ridge[i+1],c=shoulder[i],d=shoulder[i+1];
   const foot=(p:Point):Point=>[p[0]*.68,-2,end*.47+(p[2]-end*.47)*.68];
   triangle(a,c,b,a[1]>22?"#dfddd1":"#83938a");triangle(b,c,d,"#809189");
   triangle(c,foot(c),d,"#687f74");triangle(d,foot(c),foot(d),"#627d6d")
  }
 }
 // Grove spacing leaves glimpses through the canopy; young trees gather near mature ones.
 for(let grove=0;grove<118;grove++){
  const gx=(random()-.5)*146,gz=end-34+random()*(102-end),pine=random()<.52;
  const green=pine?["#38594a","#446652","#56735c"]:["#65794d","#778751","#647e60"];
  const tint=green[Math.floor(random()*green.length)];
  for(let i=0;i<4;i++){
   const x=gx+(random()-.5)*7,z=gz+(random()-.5)*7;
   if(Math.abs(x)<22&&z>end-12&&z<40)continue;
   if(x>19&&x<44&&z>end-20&&z<32)continue;
   if(useAuthoredRidges&&((Math.abs(x)<34&&z>-29&&z<22)||Math.hypot(x,z-end*.34)>63))continue;
   const h=(i===0?4.5:2.1)+random()*3.3,mark=positions.length;
   trunk(x,z,h*.68,h*.048);
   if(pine)crown(x,h*.14,z,h*.24,h*.86,tint,true);
   else {
    crown(x,h*.36,z,h*.34,h*.65,tint);
    crown(x+h*.18,h*.30,z-h*.10,h*.22,h*.43,tint);
   }
   // Photographed tree cards replace the faceted trees; the crowns are still built so the seeded layout stays the same.
   if(treeCards){positions.length=colors.length=mark;trees.push([x,z,h,pine])}
  }
 }
 // Clumps stay outside all paved paths. Keep a single draw call for the meadow.
 for(let patch=0;patch<86;patch++){
  const side=patch%2?1:-1;
  const edge=patch%4===0;
  const centerX=side*(edge?19.8+random()*1.5:3.05+random()*2.4);
  const centerZ=edge ? end+5+random()*(18-end) : end+5+random()*(15-end);
  if(Math.abs(centerZ-4)<1.65||Math.abs(centerZ-end-3)<1.65)continue;
  if(!edge&&rooms.some(room=>Math.abs(room.z-centerZ)<1.75))continue;
  const shade=patch%3?["#758155","#7c8056","#596848"]:["#9a9468","#81875d","#64734b"];
  for(let blade=0;blade<36;blade++){
   const x=centerX+(random()-.5)*1.68,z=centerZ+(random()-.5)*1.65;
   if(Math.abs(x)<2.65||z>=3)continue;
   const height=.12+random()*.37,angle=random()*Math.PI*2;
   const width=.027+random()*.025;
   const dx=Math.cos(angle)*width,dz=Math.sin(angle)*width;
   triangle([x-dx,-.069,z-dz],[x+dx*.68,height,z+dz*.72],[x+dx,-.069,z+dz],shade[blade%3]);
  }
 }
 // The shallows share the water shader's shoreline contour.
 for(let z=end-17;z<27;z+=.35+random()*.72){
  const along=(z-(end+11)/2)/((42-end)/2);
  if(Math.abs(along)>=.98)continue;
  const bank=bankX(z,end);
  // Fade the scale of the coarse stones next to the detailed terrace clusters.
  const distance=Math.max(0,-.89-z,z-9.6);
  const r=(.20+random()*.62)*(stoneKit ? .48+.52*Math.min(1,distance/2.5) : 1);
  const mark=positions.length;
  const x=bank-.2+random()*.65,h=r*(.54+random()*.31);
  crown(x,-.12,z,r,h,random()<.5?"#afa995":"#8f9280",false,true);
  if(stoneKit&&distance===0)positions.length=colors.length=mark;
  // Photo-scanned rocks replace the faceted stones; the same seeded positions keep the shoreline layout.
  else if(scanRocks){positions.length=colors.length=mark;stones.push([x,z,r])}
  if(random()<.33)for(let i=0;i<8;i++){
   const rx=bank-.48+random()*.48,rz=z+random()*.45,h=.2+random()*.52;
   triangle([rx-.03,-.06,rz],[rx+.08,h,rz+.06],[rx+.04,-.06,rz],"#808a58");
  }
 }
 const geometry=new BufferGeometry();geometry.setAttribute("position",new Float32BufferAttribute(positions,3));geometry.setAttribute("color",new Float32BufferAttribute(colors,3));geometry.computeVertexNormals();geometry.userData.stones=stones;geometry.userData.trees=trees;return geometry
}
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

export function CampusLandscape({rooms,end}:{rooms:DepartmentPlan[];end:number}){
 const kit=useCampusKit();
 const shore=useCampusKit("shoreline",shoreNames)?.getObjectByName(shoreNames[0]);
 const gl=useThree(state=>state.gl);
 useEffect(()=>{gl.domElement.dataset.shoreline=String(shore instanceof Mesh)},[gl,shore]);
 const rocks=useCampusKit("shore-rocks",rockNames);
 const cards=useForestCards();
 const land=useMemo(()=>terrain(end,rooms,Boolean(kit),shore instanceof Mesh,Boolean(rocks),Boolean(cards)),[end,rooms,kit,shore,rocks,cards]);useEffect(()=>()=>land.dispose(),[land]);
 const landMaterial=useMemo(()=>photoMaterial("grass",{vertexColors:true,side:DoubleSide,roughness:1}),[]);useEffect(()=>()=>landMaterial.dispose(),[landMaterial]);
 // Kit pine heights: the Blender kit pine stands about 5.4 m at scale 1.
 const forest=useMemo(()=>[...land.userData.trees,...(kit?kitPineSites(end).map(([x,z,s])=>[x,z,5.4*s,true]):[])],[land,kit,end]);
 const grass=useMemo(()=>grassTufts(grassSites(end,z=>bankX(z,end))),[end]);
 useEffect(()=>()=>{grass.geometry.dispose();(grass.material as MeshStandardMaterial).dispose();grass.dispose()},[grass]);
 const slopes=useMemo(()=>{
   const source=kit?.getObjectByName("ValleyRidges");
   if(!source)return [];
   // Placed exactly as CampusAssets places the ridges.
   const ridges=source.clone(true);
   ridges.position.set(0,-.09,end*.34);ridges.rotation.y=-.54;ridges.scale.set(1,1,Math.max(1,(55-end)/86));
   return slopeSites(ridges);
 },[kit,end]);
 const length=12-end;
 return <>
 {shore instanceof Mesh&&<ShorelineKit source={shore} end={end}/>}
 {rocks&&<ShoreRocks kit={rocks} stones={land.userData.stones as Point[]}/>}
 {cards&&<ForestCards cards={cards} trees={forest}/>}
 {cards&&slopes.length>0&&<ForestCards cards={cards} trees={slopes} tint="#9aa592"/>}
 {kit?<CampusAssets kit={kit} end={end} cardPines={Boolean(cards)}/>:campusProps(end).map(prop=><Box key={prop.x+","+prop.z} p={[prop.x,prop.kind==="Bench"?.24:.49,prop.z]} s={[prop.halfX*2,prop.kind==="Bench"?.48:.98,prop.halfZ*2]} c="#776a53"/>)}
 <mesh geometry={land} material={landMaterial}/>
 <primitive object={grass}/>
 <CampusSurface kind={0} x={0} y={-.08} z={(12+end)/2} w={160} h={200+length} color="#748a5a"/>
 <CampusSurface kind={1} x={34} y={-.025} z={(end+11)/2} w={29} h={42-end} color="#548e89"/>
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
