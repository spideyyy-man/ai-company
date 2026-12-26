export interface DepartmentPlan {id:string;name:string;x:number;z:number;side:number;width:number}
export const arrivalZ=32;
// Metres, +Z toward the bridge. Matches tools/build_headquarters.py.
export const headquarters={version:1, entrance:10.5, rear:3.31, halfWidth:7.76, opening:1.3} as const;
export type Place = "property"|"lobby"|"gallery"|"department";
export function locate(x:number,z:number,rooms:DepartmentPlan[]):{zone:Place;roomId?:string;entrance?:boolean} {
 const side=Math.abs(x);
 if(z<=headquarters.entrance && z>=headquarters.rear && side<headquarters.halfWidth) return {zone:"lobby"};
 if(z<headquarters.rear) {
  const room=rooms.find(r=>x*r.side>=9&&side<=15.35&&Math.abs(z-r.z)<=r.width/2);
  if(room)return {zone:"department",roomId:room.id};
  if(side<9)return {zone:"gallery"};
 }
 return {zone:"property",entrance:z>headquarters.entrance&&z<=17&&side<=headquarters.halfWidth};
}

export function roomAddress(room:DepartmentPlan,rooms:DepartmentPlan[]) {
 const bay=rooms.filter(r=>r.side===room.side && r.z>room.z).length+1;
 return (room.side<0?"West":"East")+" "+String(bay).padStart(2,"0");
}

export function campusLandmarks(end:number){
 return {
  arrival:{x:0,z:arrivalZ,label:"Overlook"},
  lobby:{x:0,z:7.3,label:"Lobby"},
  director:{x:-5,z:7.6,label:"Director"},
  review:{x:0,z:end+2.8,label:"Observatory"},
  lake:{x:18,z:4,label:"Terrace"},
 };
}

export function campusMapPosition(x:number,z:number,end:number){
 const clamp=(value:number)=>Math.min(1,Math.max(0,value));
 return {
  x:6+88*clamp((x+24)/48),
  y:6+88*clamp((z-end)/(35-end)),
 };
}
/** How far a scroll can queue up (metres) and how fast it may carry the walker (metres a second). */
export const glideReach=8,glideSpeed=9;
/** One frame of a wheel glide: how far to move now and what is left, easing out and never faster than a run. */
export const glideStep=(left:number,dt:number):[number,number]=>{
 const eased=Math.abs(left)<.02?left:left*(1-Math.exp(-dt*6));
 const move=Math.max(-glideSpeed*dt,Math.min(glideSpeed*dt,eased));
 return [move,left-move];
};
/** Moves in short hops so a long frame cannot jump a wall, sliding along whichever axis stays open. */
export function walkStep(from:{x:number;z:number},dx:number,dz:number,open:(x:number,z:number)=>boolean){
 const hops=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.15));
 let {x,z}=from;
 for(let i=0;i<hops;i++){
  const beforeX=x,beforeZ=z;
  if(dx&&open(x+dx/hops,z))x+=dx/hops;
  if(dz&&open(x,z+dz/hops))z+=dz/hops;
  if(x===beforeX&&z===beforeZ)break;
 }
 return {x,z};
}
export const groundHeight=(z:number)=>Math.max(0,Math.min(4.8,(z-12)*.24));
export const floorName=(index:number)=>index===0?"Ground floor":"Floor "+index;
export const floorElevation=(index:number)=>index===0?0:5.6+(index-1)*4.2;
export const landing={x:0,z:2.35};
// The ground concourse has one pair of suites. Each upper gallery adds two pairs.
// Layout is derived from company-scoped IDs; no separate business records are stored.
export function planHeadquarters(departments:{id:string;name:string}[],counts:Map<string,number>){
 const ordered=[...departments].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const floors=[planFloor(ordered.slice(0,2),counts)];
 for(let i=2;i<ordered.length;i+=4)floors.push(planFloor(ordered.slice(i,i+4),counts));
 const levels=new Map<string,number>();
 floors.forEach((floor,index)=>floor.rooms.forEach(room=>levels.set(room.id,index)));
 return {version:2 as const,floors,levels};
}
// Upper-storey bounds follow the glazed gallery, bridges and threshold openings.
export function canWalkGallery(x:number,z:number,rooms:DepartmentPlan[],end:number){
 if(z>2.77||z<end+6.93||Math.abs(x)>14.55)return false;
 if(Math.abs(x)<2.81)return true;
 const room=rooms.find(r=>x*r.side>0&&Math.abs(z-r.z)<r.width/2-.26);
 if(!room)return false;
 const along=Math.abs(z-room.z);
 if(Math.abs(x)<8.7)return along<1.04;
 if(Math.abs(x)<9.35)return along<.94;
 return along<.7||Math.abs(x)<10.75;
}

export function galleryRoute(from:{x:number;z:number},to:{x:number;z:number},rooms:DepartmentPlan[]){
 const join=(p:{x:number;z:number})=>{
   const room=rooms.find(r=>p.x*r.side>=2.81&&Math.abs(p.z-r.z)<=r.width/2);
   return room?[{x:p.x,z:room.z},{x:0,z:room.z}]:[{x:0,z:p.z}];
 };
 return [...join(from),...join(to).reverse(),to].filter((p,i,a)=>{
   const prev=i?a[i-1]:from;
   return Math.hypot(prev.x-p.x,prev.z-p.z)>.001;
 });
}
export function planFloor(departments:{id:string;name:string}[],counts:Map<string,number>){
 const rooms:DepartmentPlan[]=[];
 // Persisted IDs, never display names or the database's incidental row order.
 departments=[...departments].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 let front=3;
 for(let i=0;i<departments.length;i+=2){
  const pair=departments.slice(i,i+2);
  const width=Math.max(8,...pair.map(d=>Math.ceil((counts.get(d.id)??0)/2)*2.3+3));
  for(const [index,d] of pair.entries()){
   const side=index===0?-1:1;
   rooms.push({...d,side,x:side*12,z:front-width/2,width});
  }
  front-=width+5;
 }
 return {rooms,end:front-9};
}
// Each room is supported at its outer wall and paired to the gallery truss.
export function pierZ(room:DepartmentPlan){return room.z-2.25}
export function campusProps(end:number) {
 return [-1,1].flatMap(side=>[
  {kind:"Bench" as const,x:side*5,z:11.29,angle:0,halfX:.9,halfZ:.37},
  {kind:"Bench" as const,x:side*4.15,z:end+4.8,angle:-side*Math.PI/2,halfX:.37,halfZ:.90},
  ...[11.48,2.25,end+6.4].map(z=>({kind:"Bollard" as const,x:side*3.15,z,angle:0,halfX:.15,halfZ:.15})),
 ]);
}

export function canWalk(x:number,z:number,rooms:DepartmentPlan[],end:number){
 const lateral=Math.abs(x);
 if(z<end+1||z>35||lateral>20)return false;
 if(z>12)return lateral<3.45;
 // Clearance includes a 22 cm visitor radius and the actual wall/furniture thickness.
 if(z>10.5&&lateral>7.23)return false;
 if(z>4.64&&z<=10.5&&lateral>7.42)return false;
 if(z>10.5&&z<11.42&&Math.abs(lateral-3.18)<.32)return false;
 if(Math.abs(z-headquarters.entrance)<.34&&lateral>headquarters.opening)return false;
 if(Math.abs(z-headquarters.rear)<.37&&lateral>2.33&&lateral<8.26)return false;
 if(Math.abs(lateral-4.9)<2.24&&Math.abs(z-5.35)<.73)return false;
 if(Math.abs(lateral-5)<1.12&&Math.abs(z-11.29)<.59)return false;
 if(Math.abs(lateral-4.15)<.59&&Math.abs(z-end-4.8)<1.12)return false;
 if(Math.abs(lateral-3.15)<.37&&(Math.abs(z-11.48)<.37||Math.abs(z-2.25)<.37||Math.abs(z-end-6.4)<.37))return false;
 if(Math.abs(lateral-5.5)<.85&&Math.abs(z-1.25)<1.98)return false;
 for(const r of rooms){
  if(x*r.side<=0||Math.abs(z-r.z)>r.width/2+.25)continue;
  if(Math.abs(lateral-3.15)<.36&&Math.abs(z-pierZ(r))<.36)return false;
  const along=Math.abs(z-r.z);
  if(lateral>=14.56&&lateral<=15.42)return false;
  if(lateral>=8.7&&lateral<9.35)return along<.94;
  if(lateral>=9.35&&lateral<=15.35)return along<.7||(lateral<10.75&&along<r.width/2-.26);
 }
 return true;
}

type Position={x:number;z:number};
// Use the very same collision model for guided travel and keyboard movement.
// Every route joins the centre line, which always crosses the sliding doors.
export function campusRoute(from:Position,to:Position,rooms:DepartmentPlan[],end:number){
 function clear(a:Position,b:Position){
   const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.12);
   for(let i=1;i<=steps;i++){
     if(!canWalk(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps,rooms,end))return false;
   }
   return true;
 }
 function toAvenue(p:Position):Position[]|undefined {
   const {x,z}=p;
   if(Math.abs(x)>15.42){
     const cross=Math.abs(z-4)<Math.abs(z-end-3)?4:end+3;
     return [{x,z:cross},{x:0,z:cross}];
   }
   const inside=rooms.find(r=>x*r.side>=8.7&&Math.abs(z-r.z)<=r.width/2+.25);
   if(inside)return [{x,z:inside.z},{x:0,z:inside.z}];
   // Interrupted routes may start behind a counter, beside a planter or near
   // a bench. Try the nearest open cross aisle rather than cutting through it.
   const lanes=[z,z+.78,z-.78,11.96,7.3,4,1.35,-1.35,end+3,end+7.1];
   lanes.sort((a,b)=>Math.abs(z-a)-Math.abs(z-b));
   for(const lane of lanes){
     const turn={x,z:lane},exit={x:0,z:lane};
     if(clear(p,turn)&&clear(turn,exit))return [turn,exit];
   }
 }
 const start=toAvenue(from),finish=toAvenue(to);
 if(!start||!finish)return [];
 return [...start,...finish.reverse(),to].filter((p,i,points)=>{
   const prev=i?points[i-1]:from;
   return Math.hypot(p.x-prev.x,p.z-prev.z)>.001;
 });
}
