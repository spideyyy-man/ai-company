import {expect, it} from "vitest";
import {stationGeometry} from "./StationKit";

it("keeps the merged station inside the old footprint and clear of the live screen", () => {
  const desk = stationGeometry("#344f65");
  try {
    desk.computeBoundingBox();
    const {min,max} = desk.boundingBox!;
    expect(min.x).toBeCloseTo(-.635);
    expect(max.x).toBeCloseTo(.635);
    expect(min.y).toBeGreaterThanOrEqual(.009);
    expect(max.y).toBeCloseTo(1.265);
    expect(min.z).toBeCloseTo(-.64);
    expect(max.z).toBeCloseTo(.04);
    const {position,normal,color} = desk.attributes;
    expect(desk.groups).toHaveLength(0);
    expect(position.count / 3).toBeLessThan(1700);
    expect(normal.count).toBe(position.count);
    expect(color.count).toBe(position.count);
    for (let i=0; i<position.count; i++) {
      if (position.getY(i)>.865 && Math.abs(position.getX(i))<.35 && position.getZ(i)>=-.46) {
        throw new Error("A furniture vertex intersects the live task panel");
      }
    }
  } finally {
    desk.dispose();
  }
});
