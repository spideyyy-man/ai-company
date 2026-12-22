import {describe,expect,it} from "vitest";
import {duration,secondsLabel,nextCursor,outputLimit,incompleteArtifact} from "./runHistory";

describe("Run timing and navigation",()=>{
  const run={started_at:1000,status:"running",finished_at:null};
  it("ticks only while running, with no negative elapsed time",()=>{
    expect(duration(run,1009999)).toBe(9);
    expect(duration(run,1010000)).toBe(10);
    expect(duration(run,990000)).toBeNull();
    expect(duration({...run,status:"queued"},1010000)).toBeNull();
  });
  it("does not substitute the current time for missing or invalid completion evidence",()=>{
    for(const status of ["succeeded","failed","timed_out","cancelled","interrupted"]){
      expect(duration({...run,status},2000000)).toBeNull();
      expect(duration({...run,status,finished_at:900},2000000)).toBeNull();
      expect(duration({...run,status,finished_at:1009},2000000)).toBe(9);
      expect(duration({...run,status,finished_at:1000},2000000)).toBe(0);
    }
  });
  it("retains second precision for long runs",()=>{
    expect(secondsLabel(9)).toBe("9 s");
    expect(secondsLabel(3739)).toBe("1 h 2 m 19 s");
    expect(secondsLabel(null)).toBe("Unavailable");
  });
  it("retains ID on same-second cursor boundaries and recognizes the backend truncation marker",()=>{
    expect(nextCursor({id:"a",started_at:4})).toEqual({id:"a",startedAt:4});
    expect(outputLimit("ok")).toBe(false);
    expect(outputLimit("out\n[stdout truncated at 512 KiB]")).toBe(true);
  });
  it("flags captured CLI output as incomplete without labelling unrelated artifacts",()=>{
    const truncated="partial\n[stdout truncated at 512 KiB]";
    expect(incompleteArtifact("cli-run:123",truncated)).toBe(true);
    expect(incompleteArtifact("cli-run:123","complete")).toBe(false);
    expect(incompleteArtifact("snapshot",truncated)).toBe(false);
  });
});
