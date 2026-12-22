import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { Group, InstancedMesh, Mesh, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { campusProps } from "../scene/officeLayout";

const names = ["ValleyRidges", "Alder", "Pine", "Bench", "Bollard"] as const;
const canopyNames = ["OpenAlder"] as const;

function disposeKit(scene: Group) {
  const geometries = new Set<Mesh["geometry"]>();
  const materials = new Set<Exclude<Mesh["material"], unknown[]>>();
  scene.traverse(object => {
    if (!(object instanceof Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function useCampusKit(asset="campus-kit",expected:readonly string[]=names,enabled=true) {
  const [scene, setScene] = useState<Group | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    let loaded: Group | undefined;
    new GLTFLoader().load(
      new URL("/palace/"+asset+".glb", window.location.href).href,
      ({ scene: incoming }) => {
        if (!mounted || !expected.every(name => incoming.getObjectByName(name))) {
          disposeKit(incoming);
          return;
        }
        loaded = incoming;
        setScene(incoming);
      },
      undefined,
      () => { /* Procedural landscape remains usable if the local kit is unavailable. */ },
    );
    return () => {
      mounted = false;
      if (loaded) disposeKit(loaded);
    };
  }, [asset,expected,enabled]);
  return scene;
}

function copyPart(kit: Group, name: string, x: number, y: number, z: number, scale: number, angle: number, shadows = true): Object3D {
  const model = kit.getObjectByName(name)!.clone(true);
  model.position.set(x, y, z);
  model.scale.setScalar(scale);
  model.rotation.y = angle;
  model.traverse(object => {
    if (object instanceof Mesh) {
      object.castShadow = shadows;
      object.receiveShadow = shadows;
    }
  });
  return model;
}

export function CampusAssets({ kit, end }: { kit: Group; end: number }) {
  const { gl, invalidate } = useThree();
  const enabled = new URLSearchParams(window.location.search).get("canopy") !== "0";
  const alder = useCampusKit("canopy", canopyNames, enabled)?.getObjectByName("OpenAlder");
  const canopy = useMemo(() => {
    if (!(alder instanceof Mesh)) return null;
    const grove = new InstancedMesh(alder.geometry, alder.material, 4);
    const pose = new Object3D();
    // Match the four existing tree pivots. Distant positions keep the campus kit.
    const sites = [[-10.6,10.4,.86,-1.3],[10.6,10.4,.86,1.3],
                   [21.3,11,.90,.45],[21.46,-5,1.20,3.2]];
    sites.forEach(([x,z,s,angle], i) => {
      pose.position.set(x, -.075, z);
      pose.rotation.y = angle;
      pose.scale.setScalar(s);
      pose.updateMatrix();
      grove.setMatrixAt(i, pose.matrix);
    });
    grove.name = "Open alder grove";
    grove.castShadow = grove.receiveShadow = true;
    grove.computeBoundingSphere();
    return grove;
  }, [alder]);
  useEffect(() => {
    gl.domElement.dataset.canopy = String(Boolean(canopy));
    return () => {
      delete gl.domElement.dataset.canopy;
      canopy?.dispose();
    };
  }, [gl, canopy]);
  const world = useMemo(() => {
    const group = new Group();
    group.name = "Blender campus assets";
    const ridges = copyPart(kit, "ValleyRidges", 0, -.09, end * .34, 1, -.54, false);
    ridges.scale.z = Math.max(1, (55 - end) / 86);
    group.add(ridges);
    for (const [side, offsets] of [[-1, [12.5, 4.6, -6, -14, -23]], [1, [11, 7.5, -5, -16, -25]]] as const) {
      for (const [index, z] of offsets.entries()) {
        if (canopy && side === 1 && (index === 0 || index === 2)) continue;
        const x = side < 0 ? -(21.1 + (index % 3) * 2.35) : index % 2 === 0 ? 21.3 + index * .08 : 46.6 + index * .65;
        group.add(copyPart(kit, index % 2 ? "Pine" : "Alder", x, -.075, z, .90 + (index % 3) * .15, index * 1.6));
      }
    }
    for (const side of [-1, 1]) {
      if (!canopy) group.add(copyPart(kit, "Alder", side * 10.6, -.075, 10.4, .86, side * 1.3));
      group.add(copyPart(kit, "Pine", side * 6.9, -.075, end + 5.7, .97, side * 2.1));
    }
    for (const prop of campusProps(end)) {
      group.add(copyPart(kit, prop.kind, prop.x, 0, prop.z, 1, prop.angle));
    }
    return group;
  }, [kit, end, canopy]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, world]);
  return <><primitive object={world}/>{canopy && <primitive object={canopy}/>}</>;
}
