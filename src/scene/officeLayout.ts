export interface DepartmentPlan {id:string;name:string;x:number;z:number;side:number;width:number}
export function planFloor(departments:{id:string;name:string}[],counts:Map<string,number>){
  const rooms:DepartmentPlan[]=[];
  let front=1;
  for(let i=0;i<departments.length;i+=2){
    const pair=departments.slice(i,i+2);
    const width=Math.max(7,...pair.map(d=>Math.ceil((counts.get(d.id)??0)/2)*2.3+3));
    for(const [index,d] of pair.entries()){
      const side=index===0?-1:1;
      rooms.push({...d,side,x:side*6.25,z:front-width/2,width});
    }
    front-=width;
  }
  return {rooms,end:front-5};
}
export function canWalk(x:number,z:number,rooms:DepartmentPlan[],end:number){
  if(z>end+.3&&z<6.8&&Math.abs(x)<2.98)return true;
  for(const r of rooms){
    const lateral=x*r.side,along=Math.abs(z-r.z);
    if(lateral<2.9||lateral>9.15||along>r.width/2-.26)continue;
    if(lateral<3.55)return along<.94;
    // Leave an aisle at the door and keep visitors clear of the occupied desk rows.
    return lateral<4.85||along<.66;
  }
  return false;
}
