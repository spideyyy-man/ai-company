import { connectivity } from "./connectIpc";
import { errorMessage } from "./api";
import { commandsAllowed } from "./autoWork";
import type { Execution, PermissionMode, RunRequest } from "./connectivityTypes";

export interface ExecutionDraft {
  employeeId: string; workId: string; accountId: string; workingDirectory: string;
  prompt: string; permissionMode: PermissionMode;
}
export interface ExecutionIdentity { employee: string; work: string; account: string; runtime: string }
export interface ExecutionSession {
  draft: ExecutionDraft; pending: boolean; result: Execution | null; error: string;
  identity: ExecutionIdentity | null; revision: number;
}
const empty: ExecutionSession = {
  draft:{employeeId:"",workId:"",accountId:"",workingDirectory:"",prompt:"",permissionMode:"read_only"},
  pending:false,result:null,error:"",identity:null,revision:0,
};

// App-session state only: survives navigation, never writes prompts or credentials to browser storage.
// It does not supervise a process or recover a run after the app exits.
export function createExecutionSessions(run: (request: RunRequest) => Promise<Execution>) {
  const worlds = new Map<string,ExecutionSession>();
  const listeners = new Set<()=>void>();
  const get = (worldId:string) => worlds.get(worldId) ?? empty;
  function publish(worldId:string,next:ExecutionSession) {
    worlds.set(worldId,next); listeners.forEach(listener=>listener());
  }
  return {
    get,
    subscribe(listener:()=>void) {listeners.add(listener);return ()=>{listeners.delete(listener);};},
    update(worldId:string,patch:Partial<ExecutionDraft>) {
      const current=get(worldId);
      if(!current.pending) publish(worldId,{...current,draft:{...current.draft,...patch}});
    },
    async start(worldId:string,identity:ExecutionIdentity,workRevision?:number) {
      const current=get(worldId);
      if(current.pending) return;
      const draft={...current.draft,workingDirectory:current.draft.workingDirectory.trim(),prompt:current.draft.prompt.trim()};
      if(!draft.employeeId||!draft.workId||!draft.accountId||!draft.workingDirectory||!draft.prompt) {
        publish(worldId,{...current,error:"Select an employee, ready work and approved account, then enter a directory and task instructions."});
        return;
      }
      publish(worldId,{...current,draft,pending:true,result:null,error:"",identity,revision:current.revision+1});
      try {
        const result=await run({worldId,...draft,workRevision});
        publish(worldId,{...get(worldId),pending:false,result,revision:get(worldId).revision+1});
      } catch(error) {
        publish(worldId,{...get(worldId),pending:false,error:errorMessage(error),revision:get(worldId).revision+1});
      }
    },
  };
}
export const executionSessions=createExecutionSessions(request=>connectivity("connectivity_run_cli",{...request,allowCommands:commandsAllowed(request.worldId)}));
