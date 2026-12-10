import type {Work} from "./components/WorkDesk";
export function activity(id:string,status:string,board:Work[]){
 const jobs=board.filter(j=>(j.owner===id||j.contributor===id)&&!["accepted","cancelled"].includes(j.state));
 const run=jobs.find(j=>j.owner===id&&j.runs.some(r=>r.state==="running"));
 const job=run??jobs.find(j=>j.state==="held")??jobs.find(j=>j.state==="review")??jobs[0];
 return {working:!!run,label:run?"Generating a draft":job?.state==="held"?"On hold":job?.state==="review"?"Awaiting review":job?"Assigned":status==="active"?"Available":status,task:job?.title??""};
}
