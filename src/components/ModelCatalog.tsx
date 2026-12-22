import { useState } from "react";
import type { CatalogModel } from "../connectivityTypes";
import { EmptyState } from "./ConnectivityFeedback";

export function ModelCatalog({models,onToggle}:{models:CatalogModel[];onToggle:(id:string,enabled:boolean)=>void}) {
  const [query,setQuery]=useState("");
  const visible=models.filter(m=>(m.display_name+" "+m.model_id).toLowerCase().includes(query.trim().toLowerCase()));
  if(!models.length)return <EmptyState>Validate the account to discover models.</EmptyState>;
  return <><label>Find a model<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or identifier"/></label>
    <small>{models.filter(m=>m.enabled).length} of {models.length} models enabled</small>
    <div className="model-catalog">{visible.map(m=><label key={m.model_id}>
      <input type="checkbox" checked={m.enabled} onChange={e=>onToggle(m.model_id,e.target.checked)}/>
      <span>{m.display_name}<code className="connect-account-id">{m.model_id}</code></span></label>)}</div>
    {!visible.length&&<EmptyState>No models match this search.</EmptyState>}</>;
}
