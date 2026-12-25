import {useLayoutEffect, useMemo, useRef, useState} from "react";
import {Canvas, useThree} from "@react-three/fiber";
import {Color, InstancedMesh, NeutralToneMapping, Object3D, Vector3, type Mesh} from "three";
import type {Property} from "../scene/worldDirectory";
import type {World} from "./WorldDetails";
import {Valley,sunPosition} from "./Valley";
import {useCampusKit} from "./CampusAssets";

type Block = [number,number,number,number,number,number,string];
type Projection = {x:number; y:number; hitX:number; hitY:number; width:number};
interface AtlasProps {
  worlds: World[];
  plots: Map<string,Property>;
  selected: string;
  highlight: (id: string) => void;
  open: (id: string) => void;
  disabled: boolean;
  /** Adds a company; its building goes on the next free plot. */
  add?: () => void;
  nextPlot: number;
}

// A 42 x 44 m parcel. All architectural details in one finish are instanced.
function architecture({seed, floors, accent}: Property) {
  const stone: Block[] = [], metal: Block[] = [], glass: Block[] = [];
  const width = 20 + (seed % 3) * 1.5;
  const roof = floors * 3.9;
  const frame = ["#d7cfbc","#a7a79c","#e8e1cf"][seed % 3];
  const bronze = "#855d41";
  const dark = "#313b40";
  const warm = "#be915e";
  stone.push([0,.13,0,width+4,.26,17,"#c5c1af"]);
  for(let i=0;i<7;i++) stone.push([0,.18,8.98+i*.96,5,.16,.91,"#d9d5c5"]);
  for (const side of [-1,1]) {
    stone.push([side*8,.34,8.38,8,.58,.86,"#a8a296"]);
    stone.push([side*8,.64,8.38,8.05,.09,.95,"#e1d5c2"]);
  }
  for (let floor = 0; floor < floors; floor++) {
    const y = floor*3.9;
    stone.push([0,y+.38,0,width,.42,13.1,frame]);
    stone.push([0,y+3.88,0,width+.55,.3,13.5,frame]);
    // Bays are inset behind metal spandrel panels and projecting concrete slabs.
    for(let i=0;i<12;i++) {
      const x=(i-5.5)*width/12;
      const tint = ["#59818a","#6b9399","#7c9ca0","#647d81","#507379"][(seed+i*7+floor)%5];
      glass.push([x,y+2.15,0,width/12,3.17,12.1,tint]);
      metal.push([x-width/24,y+2.08,6.11,.11,3.36,.17,dark]);
    }
    for(const side of [-1,1]) {
      metal.push([0,y+3.41,side*6.1,width,.58,.23,dark]);
      for(let i=0;i<8;i++) metal.push([side*width/2,y+2,i*1.65-5.8,.22,3.5,.13,dark]);
    }
    metal.push([0,y+2.85,6.19,width,.1,.18,"#7c8a89"]);
  }
  // A projecting timber brise-soleil, parapet and a recessed roof plant enclosure.
  const side = seed % 2 ? -1 : 1;
  for(let i=0;i<14;i++) metal.push([side*(width/2-i*.43),roof/2+.12,6.58,.15,roof,.66,i%2?bronze:warm]);
  for(const x of [-1,1]) {
    stone.push([x*width/2,roof+.27,0,.24,.54,13.5,frame]);
    stone.push([0,roof+.27,x*6.65,width,.54,.24,frame]);
    metal.push([x*3.38,1.75,8.46,.17,3.3,.17,bronze]);
    metal.push([x*.95,1.8,6.21,.1,3,.15,bronze]);
  }
  stone.push([0,roof+.18,0,width-.32,.14,13,"#8b918e"]);
  metal.push([-side*4,roof+1,-2,6.3,1.5,4.2,"#686d6b"]);
  for(let i=0;i<9;i++) metal.push([-side*4,roof+1.8,-3.95+i*.48,6.5,.14,.36,"#a1a39b"]);
  stone.push([0,3.5,7.73,7.9,.31,3.5,"#d9c6a5"]);
  metal.push([0,3.49,9.52,7.9,.31,.12,accent]);
  for(let i=0;i<5;i++) {
    metal.push([side*5.35,roof+.36,-4.1+1.18*i,6.75,.12,1.04,"#4e6375"]);
    for(let j=0;j<3;j++) metal.push([side*5.35+1.7*(j-1),roof+.43,-4.1+1.18*i,.038,.022,1.04,"#a3b3b4"]);
  }
  return {stone,metal,glass};
}

function Blocks({blocks,roughness=.78,metalness=.02}:{blocks:Block[];roughness?:number;metalness?:number}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current!;
    const obj=new Object3D();
    blocks.forEach(([x,y,z,w,h,d,color],i)=>{
      obj.position.set(x,y,z);
      obj.scale.set(w,h,d);
      obj.updateMatrix();
      mesh.setMatrixAt(i,obj.matrix);
      mesh.setColorAt(i,new Color(color));
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[blocks]);
  return <instancedMesh ref={ref} args={[undefined,undefined,blocks.length]} castShadow receiveShadow>
    <boxGeometry/><meshStandardMaterial roughness={roughness} metalness={metalness}/>
  </instancedMesh>;
}

function Building({plot,active,enter,focus}:{plot:Property;active:boolean;enter:()=>void;focus:()=>void}) {
  const {stone,metal,glass}=useMemo(()=>architecture(plot),[plot]);
  return <group position={[plot.x,0,plot.z]} rotation-y={-.29}
    onPointerOver={e=>{e.stopPropagation();focus()}} onClick={e=>{e.stopPropagation();enter()}}>
    <Blocks blocks={stone}/><Blocks blocks={metal} metalness={.35} roughness={.42}/>
    <Blocks blocks={glass} roughness={.18} metalness={.28}/>
    <mesh position={[0,.28,12.4]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[4.94,.48]}/><meshStandardMaterial color={active?"#f8d5a5":plot.accent}/>
    </mesh>
  </group>;
}

function Grounds({sites}:{sites:Property[]}) {
  const kit=useCampusKit();
  const landscape = useMemo(()=>{
    const parts:Block[]=[];
    const trees = new Object3D();
    const streets = new Set(sites.map(site=>site.z));
    for(const z of streets) {
      parts.push([21,.015,z+19.5,360,.03,6.2,"#4a5251"]);
      for(const offset of [-1,1]) {
        parts.push([21,.08,z+19.5+offset*3.95,360,.16,1.62,"#bdb9a9"]);
        parts.push([21,.115,z+19.5+offset*3.14,360,.23,.15,"#c9c8bb"]);
      }
      for(let i=-22;i<=22;i++) parts.push([21+i*4,.041,z+19.5,1.8,.012,.12,"#cbc9b5"]);
    }
    const plant=(name:string,x:number,z:number,height:number,rotation:number)=>{
      const tree=kit?.getObjectByName(name)?.clone();
      if(!tree)return;
      tree.position.set(x,0,z);
      tree.rotation.y=rotation;
      tree.scale.setScalar(height);
      tree.traverse(node=>{if((node as Mesh).isMesh){node.castShadow=true;node.receiveShadow=true}});
      trees.add(tree);
    };
    for (const site of sites) {
      for(const side of [-1,1]) {
        for(let i=0;i<6;i++) {
          const offset=(site.seed%67+i*37+side*11);
          plant(i%3===0?"Pine":"Alder",site.x+side*(17.2+Math.sin(offset)*1.3),
            site.z-15+i*5.3+Math.cos(offset),.8+.33*Math.sin(offset*.5),offset);
          const t=offset*.8;
          plant(i%2?"Alder":"Pine",site.x+side*(.9+i*3.2+Math.cos(t)),site.z-15+2*Math.sin(t),1.25+.4*Math.sin(t*3),t);
        }
        for(let i=0;i<4;i++) {
          const angle=(site.seed%41+i)*1.7;
          const x=site.x+side*(7.7+1.9*i);
          plant("Alder",x,site.z+12+Math.cos(angle),.33+.18*Math.sin(angle),angle);
        }
      }
      // Align the rotated entry path with the footway.
      parts.push([site.x-4.26,.115,site.z+15.5,5.8,.23,2.45,"#d9d5c5"]);
    }
    return {parts,trees};
  },[kit,sites]);
  return <>
    <Blocks blocks={landscape.parts}/>
    <primitive object={landscape.trees}/>
  </>;
}

// The empty plot where the next company's building will stand.
function VacantPlot({x,z,add}:{x:number;z:number;add:()=>void}) {
  return <group position={[x,0,z]} rotation-y={-.29} onClick={e=>{e.stopPropagation();add()}}>
    <mesh position-y={.14}><boxGeometry args={[24,.28,17]}/><meshStandardMaterial color="#cbbf9c"/></mesh>
    <mesh position-y={4}><boxGeometry args={[20,7.4,12]}/><meshBasicMaterial color="#f4ead2" wireframe transparent opacity={.55}/></mesh>
    {[[9,1.6],[1.6,9]].map(([w,d])=><mesh key={w} position-y={.5}><boxGeometry args={[w,.4,d]}/><meshStandardMaterial color="#8e795c"/></mesh>)}
  </group>;
}

// One camera transform serves ray-casting, labels and resize: a view from above the meadow, backed off until every plot fits.
function Frame({sites,project}:{sites:Property[];project:(positions:Projection[])=>void}) {
  const {camera,size,invalidate}=useThree();
  useLayoutEffect(()=>{
    const xs=sites.map(s=>s.x), zs=sites.map(s=>s.z);
    const dx=Math.max(...xs)-Math.min(...xs), dz=Math.max(...zs)-Math.min(...zs);
    const cx=Math.min(...xs)+dx/2, cz=Math.min(...zs)+dz/2;
    const look=new Vector3(cx,4,cz+6), back=new Vector3(0,Math.sin(.3),Math.cos(.3));
    const fits=()=>sites.every(site=>[-1,1].every(side=>{
      const low=new Vector3(site.x+side*15,0,site.z+13).project(camera);
      const high=new Vector3(site.x+side*15,site.floors*3.9+9,site.z-8).project(camera);
      return Math.abs(low.x)<.9&&Math.abs(high.x)<.9&&low.y>-.88&&high.y<.45;
    }));
    camera.updateProjectionMatrix();
    for(let distance=70;distance<700;distance+=8) {
      camera.position.copy(look).addScaledVector(back,distance);
      // Aim above the plots, so they sit low in the picture and the mountains show behind them.
      camera.lookAt(look.x,look.y+distance*.12,look.z);
      camera.updateMatrixWorld();
      if(fits())break;
    }
    const screen=(point:Vector3)=>{
      point.project(camera);
      return {x:(point.x+1)*size.width/2,y:(1-point.y)*size.height/2};
    };
    project(sites.map(site=>{
      const {x,y}=screen(new Vector3(site.x,site.floors*3.9+3,site.z));
      const hit=screen(new Vector3(site.x,site.floors*3.9,site.z+3));
      const width=Math.min(184,2*x-10,2*(size.width-x)-10);
      return {x,y,hitX:hit.x,hitY:hit.y,width};
    }));
    invalidate();
  },[camera,sites,size,project,invalidate]);
  return null;
}

export default function WorldAtlas({worlds,plots,open,selected,highlight,disabled,add,nextPlot}:AtlasProps) {
  const sites=useMemo(()=>worlds.map(w=>plots.get(w.id)!),[worlds,plots]);
  // Same addressing as planProperties, so the building lands where the empty plot was.
  const vacant=useMemo(()=>add?{worldId:"",plot:nextPlot,x:nextPlot%2*42,z:Math.floor(nextPlot/2)*44,floors:2}:null,[!!add,nextPlot]);
  const framed=useMemo(()=>vacant?[...sites,vacant as Property]:sites,[sites,vacant]);
  const [positions,project]=useState<Projection[]>([]);
  const [lost,lose]=useState(false);
  const centre=sites[0].z;
  const middle=useMemo(()=>[21,centre+18] as const,[centre]);
  const target=useMemo(()=>{
    const object=new Object3D();
    object.position.set(21,0,centre+18);
    return object;
  },[centre]);
  if(lost) return <p role="status">Graphics paused. Choose a company from the list.</p>;
  return <div className="world-atlas" aria-label="Company properties" role="group">
    <Canvas frameloop="demand" dpr={[1,1.5]} shadows="percentage"
      camera={{fov:34,near:1,far:1500,position:[0,88,112]}} gl={{antialias:true,alpha:false,toneMapping:NeutralToneMapping}}
      onCreated={({gl})=>gl.domElement.addEventListener("webglcontextlost",()=>lose(true),{once:true})}>
      <Frame sites={framed} project={project}/>
      {vacant&&add&&<VacantPlot x={vacant.x} z={vacant.z} add={()=>{if(!disabled)add()}}/>}
      <color attach="background" args={["#d3d6c5"]}/>
      <hemisphereLight args={["#d9e7ff","#9e9986",.8]}/>
      <Valley wide centre={middle}/>
      <primitive object={target}/>
      <directionalLight color="#ffe0b9" intensity={2.35} position={[21+sunPosition[0]*2.2,sunPosition[1]*2.2,centre+18+sunPosition[2]*2.2]} target={target} castShadow
        shadow-mapSize={[1536,1536]} shadow-camera-left={-68} shadow-camera-right={68}
        shadow-camera-top={68} shadow-camera-bottom={-68} shadow-camera-far={210} shadow-normalBias={.045}/>
      <Grounds sites={sites}/>
      {sites.map(site=><Building key={site.worldId} plot={site} active={site.worldId===selected}
        enter={()=>{if(!disabled)open(site.worldId)}} focus={()=>highlight(site.worldId)}/>)}
    </Canvas>
    {worlds.map((world,i)=>{
      const pos=positions[i];
      if(!pos) return null;
      return <button key={world.id} className="atlas-flag" data-world-id={world.id} data-plot={sites[i].plot}
        data-hit-x={pos.hitX} data-hit-y={pos.hitY} data-selected={selected===world.id} disabled={disabled}
        aria-label={`Enter campus ${sites[i].plot+1}`} aria-description={world.name} title={world.name}
        style={{left:pos.x,top:pos.y,maxWidth:pos.width}}
        onMouseEnter={()=>highlight(world.id)} onFocus={()=>highlight(world.id)} onClick={()=>open(world.id)}>
        {world.name}
      </button>;
    })}
    {add&&positions[worlds.length]&&<button className="atlas-flag atlas-add" disabled={disabled} onClick={add}
      style={{left:positions[worlds.length].x,top:positions[worlds.length].y+40}}>+ Add company</button>}
  </div>;
}
