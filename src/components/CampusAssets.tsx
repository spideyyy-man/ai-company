import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import { DoubleSide, Group, Mesh, MeshStandardMaterial, Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { campusProps } from "../scene/officeLayout";

const names = ["Alder", "Bench", "Bollard"] as const;
// Photo-scanned "Island Tree 02" (Poly Haven, CC0), thinned in Blender; see docs/campus/ASSET_SOURCES.md.
const treeNames = ["Trunk", "Twigs", "Leaves"] as const;
// A bench built from the scanned "Modular Street Seating" kit (Poly Haven, CC0) by tools/build_bench.py.
const benchNames = ["Bench"] as const;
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

// Trees stand beside the buildings and paths, as [x, z, scale, angle].
const treeSites = [[-10.6,10.4,.86,-1.3],[10.6,10.4,.86,1.3],[21.3,11,.90,.45],[21.46,-5,1.20,3.2],[-21.1,12.5,.9,0],[-25.8,-6,1.2,3.2],[-23.45,-23,1.05,6.4],[21.62,-25,1.05,6.4]] as const;

export function CampusAssets({ kit, end }: { kit: Group; end: number }) {
  const { gl, invalidate } = useThree();
  const enabled = new URLSearchParams(window.location.search).get("canopy") !== "0";
  const tree = useCampusKit("island-tree", treeNames, enabled);
  const bench = useCampusKit("bench", benchNames);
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
  useEffect(() => {
    gl.domElement.dataset.canopy = String(Boolean(tree));
    return () => { delete gl.domElement.dataset.canopy; };
  }, [gl, tree]);
  const world = useMemo(() => {
    const group = new Group();
    group.name = "Blender campus assets";
    // The faceted kit alder stands in until (or unless) the scanned tree loads.
    for (const [x, z, scale, angle] of treeSites) group.add(tree ? realTree(tree, x, z, scale, angle) : copyPart(kit, "Alder", x, -.075, z, scale, angle));
    // The drawn kit bench stays if the scanned one is missing.
    for (const prop of campusProps(end)) group.add(copyPart(prop.kind === "Bench" && bench ? bench : kit, prop.kind, prop.x, 0, prop.z, 1, prop.angle));
    return group;
  }, [kit, end, tree, bench]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, world]);
  return <primitive object={world}/>;
}
