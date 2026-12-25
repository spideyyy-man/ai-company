import {useEffect,useMemo,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {HalfFloatType,Mesh,ShaderMaterial,WebGLRenderTarget,type Material} from "three";
import {EffectComposer} from "three/addons/postprocessing/EffectComposer.js";
import {RenderPass} from "three/addons/postprocessing/RenderPass.js";
import {GTAOPass} from "three/addons/postprocessing/GTAOPass.js";
import {OutputPass} from "three/addons/postprocessing/OutputPass.js";

// Leaf cards, glass, water and the sky have no solid surface to shade against.
const unshaded=(material:Material)=>material.transparent||material.alphaTest>0||material instanceof ShaderMaterial;

/** Draws the view with contact shadows (ambient occlusion) and smooth edges, and drops the shadows on a slow GPU. */
export function Realism(){
  const {gl,scene,camera,size,viewport}=useThree();
  const parts=useMemo(()=>{
    const composer=new EffectComposer(gl,new WebGLRenderTarget(1,1,{type:HalfFloatType,samples:2}));
    const occlusion=new GTAOPass(scene,camera,1,1);
    occlusion.updateGtaoMaterial({radius:.55,distanceExponent:1.4,thickness:1,scale:1.35,samples:12});
    // Contact shadows are soft, so a quarter of the pixels is enough for them.
    const full=occlusion.setSize.bind(occlusion);
    occlusion.setSize=(width,height)=>full(Math.ceil(width/2),Math.ceil(height/2));
    const pass=occlusion as unknown as {_overrideVisibility():void;_visibilityCache:object[]};
    const builtIn=pass._overrideVisibility.bind(occlusion);
    pass._overrideVisibility=()=>{
      builtIn();
      scene.traverse(object=>{
        if(object instanceof Mesh&&object.visible&&(object.userData.unshaded||[object.material].flat().some(unshaded))){object.visible=false;pass._visibilityCache.push(object)}
      });
    };
    const passes=[new RenderPass(scene,camera),occlusion,new OutputPass()];
    passes.forEach(p=>composer.addPass(p));
    return {composer,occlusion,passes};
  },[gl,scene,camera]);
  useEffect(()=>{gl.info.autoReset=false;return ()=>{gl.info.autoReset=true;parts.passes.forEach(p=>p.dispose());parts.composer.dispose()}},[gl,parts]);
  useEffect(()=>{parts.composer.setPixelRatio(viewport.dpr);parts.composer.setSize(size.width,size.height)},[parts,size,viewport.dpr]);
  const pace=useRef({frames:0,time:0});
  useFrame((_,elapsed)=>{
    const p=pace.current;
    // shortcut: one-way switch; reopen the view to try the shadows again.
    // Loading and shader compiling are slow on any machine, so judge only after they are done.
    if(gl.domElement.dataset.campusAssets==="true"&&elapsed<.25&&++p.frames>150){
      p.time+=elapsed;
      if(p.frames===270){
        gl.domElement.dataset.frameMs=(p.time/120*1000).toFixed(1);
        if(p.time/120>.040)parts.occlusion.enabled=false;
      }
    }
    gl.domElement.dataset.occlusion=String(parts.occlusion.enabled);
    gl.info.reset();
    parts.composer.render(elapsed);
  },1);
  return null;
}

/** Sharper than one pixel per CSS pixel on high-density screens, without paying for 4x on them. */
export const viewDpr=()=>Math.min(1.5,Math.max(1,window.devicePixelRatio||1));
