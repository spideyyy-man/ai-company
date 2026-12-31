import {expect,test} from "vitest";
import {departmentHead,mentionedDepartment,pickAssignee,quickContract} from "./assignWork";

const p=(id:string,name:string,role:string,departmentId:string,status="active",capacity=1)=>({id,name,role,departmentId,status,capacity});
const team=[p("a","Asha","Engineer","fe"),p("b","Ben","Frontend Lead","fe"),p("c","Cara","Engineer","be"),p("d","Dev","Engineer","fe","probation")];

test("the head is the titled lead, else the first active member",()=>{
  expect(departmentHead(team,"fe")?.id).toBe("b");
  expect(departmentHead(team,"be")?.id).toBe("c");
  expect(departmentHead(team,"none")).toBeUndefined();
  expect(departmentHead(team,"fe",[["fe","a"]])?.id).toBe("a");
  expect(departmentHead(team,"fe",[["fe","c"]])?.id).toBe("b");
});

test("assignees are active, free, mentioned first, then least loaded",()=>{
  const busy=[{state:"ready",owner:"a",contributor:null}];
  expect(pickAssignee("fix the login",team,busy,"fe")?.id).toBe("b");
  expect(pickAssignee("ask cara to fix it",team,[])?.id).toBe("c");
  expect(pickAssignee("anything",team,[{state:"ready",owner:"b",contributor:null},...busy],"fe")).toBeUndefined();
});

test("a single mentioned department is recognised",()=>{
  const depts=[{id:"fe",name:"Frontend"},{id:"be",name:"Backend"}];
  expect(mentionedDepartment("Frontend: new header",depts)).toBe("fe");
  expect(mentionedDepartment("frontend and backend",depts)).toBeUndefined();
});

test("an instruction becomes a complete contract",()=>{
  const c=quickContract("  Redesign the pricing page. Keep it short.  ");
  expect(c.title).toBe("Redesign the pricing page");
  expect(c.criteria).toContain("Redesign the pricing page");
  expect(c.details.brief).toBe("Redesign the pricing page. Keep it short.");
  expect(quickContract("x","Loads in 1s").criteria).toBe("Loads in 1s");
  expect(quickContract("Create index.html: one page. Nothing else.").title).toBe("Create index.html: one page");
});

test("names match whole words only and long text is cut by characters",()=>{
  expect(mentionedDepartment("Redesign the pricing page",[{id:"d",name:"Design"}])).toBeUndefined();
  expect(pickAssignee("list the benefits",[p("x","Zed","Writer","o"),p("y","Ben","Writer","o")],[])?.name).toBe("Ben");
  expect(pickAssignee("ask Zed about benefits",[p("y","Ben","Writer","o"),p("x","Zed","Writer","o")],[])?.name).toBe("Zed");
  const long=quickContract("😀".repeat(300));
  expect(Array.from(long.title)).toHaveLength(200);
  expect(long.title).toBe("😀".repeat(200));
});
