import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { DoubleSide, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { campusProps } from "../scene/officeLayout";
import { forestMaterial, reforest } from "./forest";

const names = ["ValleyRidges", "Alder", "Pine", "Bench", "Bollard"] as const;
const canopyNames = ["OpenAlder"] as const;
// Photo-scanned "Island Tree 02" (Poly Haven, CC0), thinned in Blender; see docs/campus/ASSET_SOURCES.md.
const treeNames = ["Trunk", "Twigs", "Leaves"] as const;
const treeHeight = 1.85; // The scan is 3.4 m tall; campus broadleaf trees stand about 6 m.

function realTree(tree: Group, x: number, z: number, scale: number, angle: number) {
  const model = tree.clone(true);
  model.position.set(x, -.075, z);
  model.scale.setScalar(scale * treeHeight);
  model.rotation.y = angle;
  model.traverse(object => { if (object instanceof Mesh) object.castShadow = object.receiveShadow = true; });
  return model;
}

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

// Match the four existing tree pivots. Distant positions keep the campus kit.
const canopySites = [[-10.6,10.4,.86,-1.3],[10.6,10.4,.86,1.3],[21.3,11,.90,.45],[21.46,-5,1.20,3.2]] as const;

/** Where the kit pines stand, as [x, z, scale]; the photographed forest draws them when its pictures load. */
export function kitPineSites(end: number) {
  const sites: [number, number, number][] = [];
  for (const [side, offsets] of [[-1, [12.5, 4.6, -6, -14, -23]], [1, [11, 7.5, -5, -16, -25]]] as const) {
    for (const [index, z] of offsets.entries()) {
      if (!(index % 2)) continue;
      const x = side < 0 ? -(21.1 + (index % 3) * 2.35) : 46.6 + index * .65;
      sites.push([x, z, .90 + (index % 3) * .15]);
    }
  }
  for (const side of [-1, 1]) sites.push([side * 6.9, end + 5.7, .97]);
  return sites;
}

export function CampusAssets({ kit, end, cardPines = false }: { kit: Group; end: number; cardPines?: boolean }) {
  const { gl, invalidate } = useThree();
  const enabled = new URLSearchParams(window.location.search).get("canopy") !== "0";
  const tree = useCampusKit("island-tree", treeNames, enabled);
  const alder = useCampusKit("canopy", canopyNames, enabled)?.getObjectByName("OpenAlder");
  useEffect(() => {
    // Leaf and twig cards are cut-outs: alpha testing keeps them sorted correctly and casting real shadows.
    tree?.traverse(object => {
      if (!(object instanceof Mesh) || object.name === "Trunk") return;
      const material = object.material as MeshStandardMaterial;
      material.transparent = false; material.alphaTest = .45; material.side = DoubleSide; material.needsUpdate = true;
      // Back-lit cards read too dark against the bright photo sky.
      if (object.name === "Leaves") material.color.setRGB(1.3, 1.3, 1.22);
    });
  }, [tree]);
  const canopy = useMemo(() => {
    if (tree || !(alder instanceof Mesh)) return null;
    const grove = new InstancedMesh(alder.geometry, alder.material, 4);
    const pose = new Object3D();
    canopySites.forEach(([x,z,s,angle], i) => {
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
  }, [alder, tree]);
  useEffect(() => {
    gl.domElement.dataset.canopy = String(Boolean(canopy || tree));
    return () => {
      delete gl.domElement.dataset.canopy;
      canopy?.dispose();
    };
  }, [gl, canopy, tree]);
  const woods = useMemo(forestMaterial, []);
  useEffect(() => () => woods.dispose(), [woods]);
  const world = useMemo(() => {
    const group = new Group();
    group.name = "Blender campus assets";
    const ridges = copyPart(kit, "ValleyRidges", 0, -.09, end * .34, 1, -.54, false);
    ridges.scale.z = Math.max(1, (55 - end) / 86);
    reforest(ridges, woods);
    group.add(ridges);
    for (const [side, offsets] of [[-1, [12.5, 4.6, -6, -14, -23]], [1, [11, 7.5, -5, -16, -25]]] as const) {
      for (const [index, z] of offsets.entries()) {
        if ((canopy || tree) && side === 1 && (index === 0 || index === 2)) continue;
        const x = side < 0 ? -(21.1 + (index % 3) * 2.35) : index % 2 === 0 ? 21.3 + index * .08 : 46.6 + index * .65;
        const scale = .90 + (index % 3) * .15;
        if (index % 2 && cardPines) continue;
        group.add(tree && !(index % 2) ? realTree(tree, x, z, scale, index * 1.6) : copyPart(kit, index % 2 ? "Pine" : "Alder", x, -.075, z, scale, index * 1.6));
      }
    }
    for (const side of [-1, 1]) {
      if (!canopy && !tree) group.add(copyPart(kit, "Alder", side * 10.6, -.075, 10.4, .86, side * 1.3));
      if (!cardPines) group.add(copyPart(kit, "Pine", side * 6.9, -.075, end + 5.7, .97, side * 2.1));
    }
    if (tree) for (const [x, z, scale, angle] of canopySites) group.add(realTree(tree, x, z, scale, angle));
    for (const prop of campusProps(end)) {
      group.add(copyPart(kit, prop.kind, prop.x, 0, prop.z, 1, prop.angle));
    }
    return group;
  }, [kit, end, canopy, tree, cardPines, woods]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, world]);
  return <><primitive object={world}/>{canopy && <primitive object={canopy}/>}</>;
}
