import type {Work} from "./WorkDesk";

export function isEngineeringDepartment(name:string) {
  return /\b(?:engineering|back[ -]?end)\b/i.test(name);
}

type Assignment = Pick<Work, "owner"|"contributor"|"state"> & {
  stages?: {departmentId:string}[];
};

// Match the department desk, including incoming or completed cross-team stages.
export function departmentWork<T extends Assignment>(departmentId:string, members:{id:string}[], board:T[]) {
  const ids = new Set(members.map(p=>p.id));
  const related=board.filter(w=>ids.has(w.owner) || (w.contributor && ids.has(w.contributor))
    || w.stages?.some(stage=>stage.departmentId===departmentId));
  return {
    related,
    open:related.filter(w=>w.state!=="accepted"&&w.state!=="cancelled"),
  };
}
