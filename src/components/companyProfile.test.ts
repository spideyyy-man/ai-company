import {describe,expect,it} from "vitest";
import {changedFields, latestCompany, normalizeProfile, rebaseDraft, validateProfile} from "./companyProfile";

const base={id:"alpha",name:"Company",profile:"Studio",description:"Product design",
  created_at:"2026-12-13",archived:false,revision:2,accent:"#ABC123"};
const next={...base,revision:3,name:"Renamed",description:"New purpose"};

describe("company profile",()=>{
  it("passes only writable configuration through IPC",()=>{
    expect(normalizeProfile({...base,name:"  Name  "})).toEqual({
      name:"Name",profile:"Studio",description:"Product design",accent:"#abc123"});
    expect(changedFields({base,value:{...base,profile:" Studio ",accent:"#abc123"}})).toEqual([]);
  });
  it("validates by Unicode character like the Rust command",()=>{
    expect(validateProfile({...base,name:"😀".repeat(100),profile:"a".repeat(1000)})).toEqual({});
    for(const name of ["  ","😀".repeat(101),"a\tb"])expect(validateProfile({...base,name}).name).toBeTruthy();
    for(const accent of ["#xyzxyz","ffffff","#fff","#ff000000"])expect(validateProfile({...base,accent}).accent).toBeTruthy();
    expect(validateProfile({...base,description:"x\0",profile:"a".repeat(1001)})).toMatchObject({
      description:expect.any(String),profile:expect.any(String)});
  });
  it("keeps changed local fields and preserves concurrent edits to other fields",()=>{
    const draft={base,value:{...base,name:"My edit"}};
    const rebased=rebaseDraft(draft,next);
    expect(rebased.base.revision).toBe(3);
    expect(rebased.value).toMatchObject({name:"My edit",description:"New purpose"});
    expect(changedFields(rebased)).toEqual(["name"]);
    for(const invalid of [{...next,id:"beta"},{...next,archived:true},{...base,revision:1}])
      expect(()=>rebaseDraft(draft,invalid)).toThrow();
  });
  it("reconciles registry reads by company and revision including an archive race",()=>{
    const archived={...next,archived:true};
    expect(latestCompany(base,[base,{...next,id:"beta",revision:5}],[archived])).toEqual(archived);
    expect(()=>latestCompany(base,[],[])).toThrow();
    expect(()=>latestCompany(next,[base],[])).toThrow();
  });
});
