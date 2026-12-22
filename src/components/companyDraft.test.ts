import {describe,expect,it} from "vitest";
import {checkDraft,initialCompany,requestFor,templates} from "./companyDraft";

describe("company creation",()=>{
  it("preserves the three backend templates and detects structure-only edits",()=>{
    expect(templates.map(t=>[t.id,t.departments.length])).toEqual([["it_company",6],["product_studio",4],["operations",3],["blank",0]]);
    expect(checkDraft(initialCompany).dirty).toBe(false);
    expect(checkDraft({...initialCompany,template:"blank"}).dirty).toBe(true);
    expect(checkDraft({...initialCompany,name:"A",template:"invalid"}).valid).toBe(false);
  });
  it("enforces registry validation and preserves line breaks in descriptions",()=>{
    const draft={...initialCompany,name:"  A  ",description:" one\ntwo "};
    expect(checkDraft(draft).data).toMatchObject({name:"A",description:"one\ntwo"});
    for(const name of [" ","A\u0000B","N".repeat(101)])expect(checkDraft({...draft,name}).valid).toBe(false);
    for(const description of ["A\0","a".repeat(1001)])expect(checkDraft({...draft,description}).valid).toBe(false);
    expect(checkDraft({...draft,name:"a".repeat(100),description:"b".repeat(1000)}).valid).toBe(true);
  });
  it("prevents duplicate creates on retry and never reuses a changed request",()=>{
    const draft={...initialCompany,name:"Studio"};
    const first=requestFor(draft);
    expect(requestFor({...draft},first)).toBe(first);
    for(const change of [{name:"Other"},{template:"operations"},{description:"Updated"}])
      expect(requestFor({...draft,...change},first).id).not.toEqual(first.id);
  });
});
