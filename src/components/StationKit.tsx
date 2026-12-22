import {useEffect, useMemo} from "react";
import {BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, MeshStandardMaterial} from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";

type Vec = [number, number, number];

// Room-local metres. The display faces the seated employee (+Z), so the
// monitor back and its mount are the dominant surfaces from the aisle.
export function stationGeometry(accent: string) {
  const parts: BufferGeometry[] = [];
  function add(shape: BufferGeometry, pos: Vec, tint: string, tilt = 0) {
    const geo = shape.index ? shape.toNonIndexed() : shape;
    if (geo !== shape) shape.dispose();
    geo.rotateZ(tilt).translate(...pos);
    const color = new Color(tint);
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    geo.setAttribute("color", new Float32BufferAttribute(rgb, 3));
    parts.push(geo);
  }
  function block(pos: Vec, size: Vec, tint: string, radius = 0, tilt = 0) {
    add(radius ? new RoundedBoxGeometry(...size, 1, radius) : new BoxGeometry(...size), pos, tint, tilt);
  }
  const steel = "#515d61", trim = "#cc9f62", frame = "#253039";
  // A thin oak top, inset apron and two splayed graphite trestles.
  block([0,.692,-.30], [1.27,.051,.68], "#be906a", .012);
  block([0,.657,-.30], [1.22,.02,.63], "#795237");
  block([0,.616,-.51], [1.01,.066,.077], steel);
  for (const side of [-1,1]) {
    for (const z of [-.55,-.06]) {
      block([side*.5,.35,z], [.047,.64,.055], steel, 0, side*.135);
      block([side*.541,.05,z], [.05,.032,.058], trim);
    }
    block([side*.541,.024,-.305],[.056,.026,.56],frame);
  }
  // Monitor, inset aluminium back, vent slots, pivot plate and swivel foot.
  block([0,1.05,-.50],[.75,.43,.06],frame,.018);
  block([0,1.05,-.534],[.721,.399,.017],"#809094",.008);
  block([0,1.035,-.548],[.363,.219,.025],steel,.011);
  for (let i = -6; i <= 6; i++) {
    block([i*.023,1.175,-.544],[.013,.025,.004],frame);
  }
  block([0,1.034,-.568],[.117,.12,.022],trim,.008);
  block([0,.885,-.579],[.069,.31,.028],frame,.009);
  block([0,.727,-.509],[.291,.019,.21],steel,.009);
  block([0,.737,-.49],[.234,.003,.008],trim);
  // Task lamp, notebook, desk mat and peripherals fit the existing reach.
  add(new CylinderGeometry(.069,.083,.022,16),[.498,.729,-.45],trim);
  add(new CylinderGeometry(.009,.009,.269,8),[.498,.867,-.45],trim);
  add(new CylinderGeometry(.042,.092,.095,20),[.498,1.005,-.45],accent);
  add(new CylinderGeometry(.092,.092,.008,20),[.498,.957,-.45],"#ffdf9b");
  block([-.47,.733,-.214],[.18,.03,.236],"#e6d3b4");
  block([-.47,.753,-.214],[.186,.01,.241],accent);
  block([-.52,.76,-.214],[.011,.005,.24],trim);
  block([.06,.720,-.211],[.762,.005,.283],"#51473e");
  block([0,.732,-.22],[.45,.019,.14],frame,.008);
  for (let row = 0; row < 4; row++) {
    block([0,.745,-.269+row*.032],[.414,.007,.023],row === 3 ? "#b9b6ab" : "#888f8f");
  }
  block([.32,.74,-.19],[.066,.034,.107],"#cad0cb",.016);
  const result = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  return result;
}

export function useStationKit(accent: string) {
  const kit = useMemo(() => ({
    geometry: stationGeometry(accent),
    material: new MeshStandardMaterial({vertexColors:true, roughness:.56, metalness:.16}),
  }), [accent]);
  useEffect(() => () => {
    kit.geometry.dispose();
    kit.material.dispose();
  }, [kit]);
  return kit;
}
