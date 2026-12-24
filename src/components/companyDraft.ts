/** Companies whose Reception should open the first time you arrive. */
export const awaitingSetup = new Set<string>();

export const templates = [
  {id: "it_company", label: "IT company", departments: ["Project Management", "Frontend Development", "Backend Engineering", "Bug Fixes", "Quality Assurance", "DevOps"]},
  {id: "product_studio", label: "Product studio", departments: ["UI Design", "UX Research", "Backend Engineering", "Testing & QA"]},
  {id: "operations", label: "Business operations", departments: ["Operations", "Customer Support", "Finance"]},
  {id: "blank", label: "Empty company", departments: []},
];

export const starterCompany={name:"My Company",description:"Your first AI company. Rename it in Company settings.",template:"it_company"};
export const initialCompany={name:"",description:"",template:templates[0].id};
export type CompanyDraft=typeof initialCompany;
export function checkDraft({name,description,template}:CompanyDraft){
  const data={name:name.trim(),description:description.trim(),template};
  const errors={
    name:!data.name?"Enter a company name.":/\p{Cc}/u.test(data.name)?"Remove control characters from the name.":
      [...data.name].length>100?"Use up to 100 characters.":undefined,
    description:data.description.includes("\0")?"Remove null characters from the description.":
      [...data.description].length>1000?"Use up to 1,000 characters.":undefined,
    template:templates.some(t=>t.id===template)?undefined:"Choose a starting structure."
  };
  return {data,errors,valid:!Object.values(errors).some(Boolean),
    dirty:!!(name||description||template!==initialCompany.template)};
}

// Identical retries keep the request ID used for the original registry transaction.
export function requestFor(data:CompanyDraft,previous?:CompanyDraft&{id:string}){
  if(previous && previous.name===data.name && previous.description===data.description && previous.template===data.template)return previous;
  return {...data,id:crypto.randomUUID()};
}
