import {expect,it} from "vitest";
import {canWalk,campusLandmarks,campusRoute,locate,planFloor,roomAddress} from "./officeLayout";
import {canWalkGallery,floorElevation,galleryRoute,landing,planHeadquarters} from "./officeLayout";

const departments=Array.from({length:7},(_,i)=>({id:"department-"+i,name:"Team "+i}));
const counts=new Map([[departments[2].id,9]]);
const {rooms,end}=planFloor(departments,counts);

it("keeps small companies on the ground and maps larger companies by department id",()=>{
 for(const n of [0,1,2,3,6,7,47]){
   const data=Array.from({length:n},(_,i)=>({id:"d"+i,name:"Team "+i}));
   const plan=planHeadquarters(data,new Map());
   expect(plan.floors.length).toBe(1+Math.max(0,Math.ceil((n-2)/4)));
   expect(plan.levels.size).toBe(n);
   expect(plan.levels).toEqual(planHeadquarters([...data].reverse(),new Map([["d1",53]])).levels);
   for(const [i,floor] of plan.floors.entries()){
     expect(floor.rooms.length).toBeLessThanOrEqual(i?4:2);
     for(const room of floor.rooms)expect(plan.levels.get(room.id)).toBe(i);
   }
 }
});

it("connects upper landings to every suite without crossing glass or leaving the floor",()=>{
 const {floors}=planHeadquarters(departments,counts);
 for(let i=1;i<floors.length;i++){
   const {rooms,end}=floors[i];
   expect(floorElevation(i)-floorElevation(i-1)).toBeGreaterThan(4);
   expect(canWalkGallery(0,3,rooms,end)).toBe(false);
   expect(canWalkGallery(3.5,2.35,rooms,end)).toBe(false);
   expect(canWalkGallery(0,end+6.5,rooms,end)).toBe(false);
   const stops=[landing,...rooms.flatMap(r=>[{x:r.side*10.15,z:r.z},{x:r.side*5,z:r.z+.72},{x:r.side*10,z:r.z+r.width/2-.45}])];
   for(const from of stops)for(const to of stops){
     let start=from;
     for(const point of galleryRoute(start,to,rooms)){
       const n=Math.ceil(Math.hypot(point.x-start.x,point.z-start.z)/.09);
       for(let s=0;s<=n;s++){
         if(!canWalkGallery(start.x+(point.x-start.x)*s/n,start.z+(point.z-start.z)*s/n,rooms,end))throw Error("Route crossed glass");
       }
       start=point;
     }
     expect(start).toEqual(to);
   }
 }
});

it("keeps room addresses and coordinates stable across query ordering and renames",()=>{
 const reversed=[...departments].reverse().map(d=>({...d,name:d.name+"!"}));
 const other=planFloor(reversed,counts).rooms;
 expect(other.map(r=>[r.id,r.x,r.z,roomAddress(r,other)])).toEqual(rooms.map(r=>[r.id,r.x,r.z,roomAddress(r,rooms)]));
 expect(new Set(rooms.map(r=>roomAddress(r,rooms))).size).toBe(7);
});

it("keeps a real doorway open and blocks facade, counters, glass and room walls",()=>{
 expect(locate(0,12,rooms).zone).toBe("property");
 expect(locate(0,7.3,rooms).zone).toBe("lobby");
 expect(locate(0,-1,rooms).zone).toBe("gallery");
 for(let z=10;z<=11;z+=.05)expect(canWalk(1.15,z,rooms,end)).toBe(true);
 for(const side of [-1,1])for(const [x,z] of [[2.1,10.5],[7.7,8],[4.9,5.3],[3.7,3.3],[3.18,11.1]]){
   expect(canWalk(side*x,z,rooms,end)).toBe(false);
 }
 for(const r of rooms) {
   expect(locate(10.15*r.side,r.z,rooms)).toEqual({zone:"department",roomId:r.id});
   expect(canWalk(15.12*r.side,r.z,rooms,end)).toBe(false);
   expect(canWalk(10*r.side,r.z+r.width/2,rooms,end)).toBe(false);
 }
});

type Point={x:number;z:number};
function validTrip(from:Point,to:Point){
 let a=from;
 for(const b of campusRoute(a,to,rooms,end)){
   const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.08);
   for(let i=1;i<=steps;i++) {
     const x=a.x+(b.x-a.x)*i/steps,z=a.z+(b.z-a.z)*i/steps;
     if(!canWalk(x,z,rooms,end))throw new Error(JSON.stringify({from,to,a,b,blocked:{x,z}}));
   }
   a=b;
 }
 if(Math.hypot(to.x-a.x,to.z-a.z)>.01)throw new Error("No route: "+JSON.stringify({from,to}));
}

it("uses open doors and aisles in both directions, including after interruptions",()=>{
 const places=[...Object.values(campusLandmarks(end)),...rooms.map(r=>({x:r.side*10.15,z:r.z}))];
 for(const a of places)for(const b of places){
   validTrip(a,b);
   let start:Point=a;
   for(const p of campusRoute(a,b,rooms,end)){
     validTrip({x:(start.x+p.x)/2,z:(start.z+p.z)/2},campusLandmarks(end).director);
     start=p;
   }
 }
});

it("finds a way back from walkable positions alongside pillars, benches and glass",()=>{
 const {lobby}=campusLandmarks(end);
 for(let z=end+1.1;z<13;z+=.41)for(let x=.17;x<16;x+=.38){
   if(canWalk(x,z,rooms,end))validTrip({x,z},lobby);
 }
});
