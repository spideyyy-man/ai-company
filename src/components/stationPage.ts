type Station = {name:string; role:string};
const pageSize = 12;

export function stationPage<T extends Station>(seats:T[], query:string, requested:number) {
  const term = query.trim().toLowerCase();
  const matches = term ? seats.filter(s => (s.name+" "+s.role).toLowerCase().includes(term)) : seats;
  const pages = Math.ceil(matches.length/pageSize);
  const page = Math.max(0, Math.min(requested, pages-1));
  const start = page * pageSize;
  return {rows:matches.slice(start,start+pageSize),total:matches.length,page,pages};
}
