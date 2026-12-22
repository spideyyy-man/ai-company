import type {RunMetadata,Execution} from "../connectivityTypes";

type Times=Pick<Execution,"started_at"|"finished_at"|"status">;
export const activeRun=(run:Times)=>run.status==="running"||run.status==="queued";
export function duration(run:Times,now:number){
  const start=run.started_at;
  const finish=run.status==="running"?Math.floor(now/1000):run.finished_at;
  if(run.status==="queued"||start==null||finish==null||!Number.isSafeInteger(start)||!Number.isSafeInteger(finish)||finish<start)return null;
  return finish-start;
}
export function secondsLabel(value:number|null){
  if(value===null)return "Unavailable";
  if(value<60)return value+" s";
  const h=Math.floor(value/3600);
  return (h?h+" h ":"")+Math.floor(value%3600/60)+" m "+value%60+" s";
}
export const timeLabel=(time:number|null)=>time==null||!Number.isFinite(new Date(time*1000).getTime())?"Unavailable":new Date(time*1000).toLocaleString();
export const nextCursor=(row:Pick<RunMetadata,"started_at"|"id">)=>({startedAt:row.started_at,id:row.id});
export const outputLimit=(text:string)=>text.endsWith("[stdout truncated at 512 KiB]");
export const incompleteArtifact=(adapter:string,content:string)=>adapter.startsWith("cli-run:")&&outputLimit(content);
