import type {Work} from "./WorkDesk";

export type Destination =
  | {kind:"work";workId?:string}
  | {kind:"runs";runId?:string;workId?:string;employeeId?:string}
  | {kind:"employee";employeeId:string;fromHall:boolean};

export function backLabel(route:Destination) {
  if(route.kind==="employee")return "Back to employee";
  if(route.kind==="work")return route.workId?"Back to assignment":"Back to work desk";
  return route.runId?"Back to run":"Back to runs";
}

// Bound the path even if someone repeatedly follows a cycle of related records.
export function rememberOrigin(history:Destination[],origin:Destination){
  return [...history.slice(-19),origin];
}

export function employeeAssignments(board:Work[],employeeId:string){
  if(!employeeId)return [];
  return board.flatMap(work=>{
    const role=work.owner===employeeId?"Owner":work.contributor===employeeId?"Contributor":
      work.stages?.some(stage=>stage.owner===employeeId)?"Stage owner":null;
    return role?[{work,role}]:[];
  });
}
