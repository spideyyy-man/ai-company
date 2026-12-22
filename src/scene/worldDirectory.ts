import type { World } from "../components/WorldDetails";

export const plotsPerDistrict = 4;
export type Property = {
  version: 1;
  worldId: string;
  plot: number;
  x: number;
  z: number;
  floors: number;
  accent: string;
  seed: number;
};

// The registry is append-only. Give archived properties their original address
// on restoration, independent of display order, active filters or company name.
export function planProperties(worlds: readonly World[]): Map<string, Property> {
  const sorted = [...worlds].sort((a,b) => {
    const aKey = (a.created_at ?? "") + "/" + a.id;
    const bKey = (b.created_at ?? "") + "/" + b.id;
    return aKey < bKey ? -1 : aKey > bKey ? 1 : 0;
  });
  return new Map(sorted.map((world, plot) => {
    let seed = 2166136261;
    for (const char of world.id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
    const accent = /^#[0-9a-f]{6}$/i.test(world.accent) ? world.accent : "#8e795c";
    return [world.id, {
      version: 1, worldId: world.id, plot, x: plot % 2 * 42, z: Math.floor(plot / 2) * 44,
      floors: 2 + seed % 2, accent, seed,
    }];
  }));
}

export function directoryPages(worlds: readonly World[], plots: Map<string, Property>, archived: boolean, search: string) {
  const matches = worlds.filter(w => w.archived === archived &&
    [w.name, w.description, w.profile].some(field => field?.toLowerCase().includes(search.trim().toLowerCase())));
  const pages = new Map<number, World[]>();
  for (const world of matches) {
    const district = Math.floor(plots.get(world.id)!.plot / plotsPerDistrict);
    if (!pages.has(district)) pages.set(district, []);
    pages.get(district)!.push(world);
  }
  return [...pages.entries()].sort(([a],[b]) => a-b).map(([,rows]) =>
    rows.sort((a,b) => plots.get(a.id)!.plot - plots.get(b.id)!.plot));
}

type Snapshot = {
  roster: {departments: {archived: boolean}[]; employees: {status: string}[]};
  board: {state: string}[];
};

export function propertySummary(snapshot: Snapshot, projects: unknown[]) {
  return {
    departments: snapshot.roster.departments.filter(d => !d.archived).length,
    employees: snapshot.roster.employees.filter(e => e.status !== "retired").length,
    projects: projects.length,
    assignments: snapshot.board.filter(w => w.state !== "cancelled" && w.state !== "accepted").length,
  };
}
