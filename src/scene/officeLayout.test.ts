import {expect,it} from "vitest";
import {glideStep,glideSpeed,walkStep,campusRoute,canWalkGallery,planHeadquarters,landing,planFloor,canWalk,campusProps,campusLandmarks,campusMapPosition} from "./officeLayout";
const deps=Array.from({length:7},(_,i)=>({id:String(i),name:"Department "+i}));
it("keeps every department reachable through its own doorway as the roster grows",()=>{
 const floor=planFloor(deps,new Map([["0",19]]));
 expect(floor.rooms.length).toBe(7);
 for(const r of floor.rooms){
  for(let d=0;d<13;d+=.1)expect(canWalk(d*r.side,r.z,floor.rooms,floor.end)).toBe(true);
  expect(canWalk(8.95*r.side,r.z+2,floor.rooms,floor.end)).toBe(false);
  expect(canWalk(11.5*r.side,r.z+2,floor.rooms,floor.end)).toBe(false);
 }
});
it("keeps reception and review accessible in an empty company",()=>{
 const floor=planFloor([],new Map());
 expect(canWalk(0,5.4,[],floor.end)).toBe(true);
 expect(canWalk(0,floor.end+2,[],floor.end)).toBe(true);
 expect(canWalk(0,floor.end-1,[],floor.end)).toBe(false);
});

it("keeps the guided route from the lake to a studio on walkable ground",async()=>{
 const {campusRoute}=await import("./officeLayout");
 const f=planFloor(deps,new Map());
 const room=f.rooms[3],start={x:18,z:4},target={x:room.side*10.15,z:room.z};
 let a=start;
 for(const b of campusRoute(a,target,f.rooms,f.end)){
  for(let j=0;j<=100;j++)expect(canWalk(a.x+(b.x-a.x)*j/100,a.z+(b.z-a.z)*j/100,f.rooms,f.end)).toBe(true);
  a=b;
 }
 expect(a).toEqual(target);
});

it("keeps the avenue and lakeside paths open while blocking benches, bollards and planters",()=>{
 const floor=planFloor(deps,new Map());
 for(const prop of campusProps(floor.end)){
  expect(canWalk(prop.x,prop.z,floor.rooms,floor.end)).toBe(false);
 }
 for(let z=floor.end+2;z<35;z+=.2)expect(canWalk(0,z,floor.rooms,floor.end)).toBe(true);
 for(let x=0;x<=19;x+=.1)expect(canWalk(x,4,floor.rooms,floor.end)).toBe(true);
 expect(canWalk(5.5,1.25,floor.rooms,floor.end)).toBe(false);
});
it("projects the route and landmarks consistently onto the campus map",()=>{
 const {end}=planFloor(deps,new Map());
 const landmarks=campusLandmarks(end);
 const map=(point:{x:number;z:number})=>campusMapPosition(point.x,point.z,end);
 expect(map(landmarks.arrival).x).toBe(50);
 expect(map(landmarks.director).x).toBeLessThan(50);
 expect(map(landmarks.lake).x).toBeGreaterThan(50);
 expect(map(landmarks.review).y).toBeLessThan(map(landmarks.lake).y);
 expect(map(landmarks.lake).y).toBeLessThan(map(landmarks.arrival).y);
 expect(campusMapPosition(1000,1000,end)).toEqual({x:94,y:94});
});
it("a wheel glide covers exactly the distance scrolled and then stops",()=>{
 let left=3,moved=0;
 for(let i=0;i<600&&left;i++){const [move,rest]=glideStep(left,1/60);expect(Math.abs(move)).toBeLessThan(.4);moved+=move;left=rest;}
 expect(left).toBe(0);expect(moved).toBeCloseTo(3);
});
it("a hard scroll never carries the walker faster than a run, even on a slow frame",()=>{
 for(const dt of [1/144,1/60,.075])expect(Math.abs(glideStep(8,dt)[0])).toBeLessThanOrEqual(glideSpeed*dt+1e-9);
});
it("no single move, however long, passes through a wall or leaves the grounds",()=>{
 const f=planFloor(deps,new Map([["0",9]]));
 const open=(x:number,z:number)=>canWalk(x,z,f.rooms,f.end);
 // Straight at the front wall beside the doors, from the boardwalk side.
 expect(walkStep({x:3,z:11.9},0,-10,open).z).toBeGreaterThan(10.5);
 let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<4000;i++){
  const from={x:random()*40-20,z:f.end+random()*(36-f.end)};
  if(!open(from.x,from.z))continue;
  const angle=random()*Math.PI*2,far=random()*30;
  const to=walkStep(from,Math.cos(angle)*far,Math.sin(angle)*far,open);
  expect(open(to.x,to.z)).toBe(true);
  // Every hop on the way was open too, so nothing solid lies between the two ends on either axis path.
  expect(Math.hypot(to.x-from.x,to.z-from.z)).toBeLessThanOrEqual(far+1e-6);
 }
});
it("guided travel finds a walkable route between every pair of places",()=>{
 for(const count of [0,1,2,5,7]){
  const f=planFloor(deps.slice(0,count),new Map([["0",11]]));
  const marks=campusLandmarks(f.end);
  const places=[marks.arrival,marks.lobby,marks.director,marks.review,marks.lake,...f.rooms.map(r=>({x:r.side*10.15,z:r.z}))];
  for(const from of places)for(const to of places){
   if(from===to)continue;
   const route=campusRoute(from,to,f.rooms,f.end);
   expect(route.length,count+" departments").toBeGreaterThan(0);
   let a=from;
   for(const b of route){
    for(let j=0;j<=60;j++)expect(canWalk(a.x+(b.x-a.x)*j/60,a.z+(b.z-a.z)*j/60,f.rooms,f.end)).toBe(true);
    a=b;
   }
   expect(a.x).toBeCloseTo(to.x);expect(a.z).toBeCloseTo(to.z);
  }
 }
});
it("upper floors keep the landing and every room doorway walkable",()=>{
 const plan=planHeadquarters(deps,new Map());
 for(const floor of plan.floors.slice(1)){
  expect(canWalkGallery(landing.x,landing.z,floor.rooms,floor.end)).toBe(true);
  for(const r of floor.rooms)for(let d=0;d<10.7;d+=.1)expect(canWalkGallery(d*r.side,r.z,floor.rooms,floor.end)).toBe(true);
 }
});
