import assert from 'node:assert/strict';
import {visit} from './desktopFixture.mjs';

const a = crypto.randomUUID(), b = crypto.randomUUID();
let project;
const call = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});
await visit(async page => {
  for (const [id,name] of [[a,'Shared Alpha'],[b,'Shared Beta']])
    await call(page,'palace_create_world',{id,name,description:'Isolated fixture',template:'operations'});
  project = await call(page,'company_create_project',{worldId:a,name:'Shared site'});
  await call(page,'palace_assign_project',{id:b,project,attach:true});
  for (const id of [a,b]) {
    const links = await call(page,'palace_world_projects',{id,available:false});
    assert.ok(links.some(link => link.id === project || link.projectId === project), 'project visible to each company');
  }
});
await new Promise(resolve => setTimeout(resolve,2000));
await visit(async page => {
  for (const id of [a,b]) {
    const links = await call(page,'palace_world_projects',{id,available:false});
    assert.ok(links.some(link => link.id === project || link.projectId === project), 'project link survives restart');
  }
  await call(page,'palace_assign_project',{id:a,project,attach:false});
  const links = await call(page,'palace_world_projects',{id:b,available:false});
  assert.ok(links.some(link => link.id === project || link.projectId === project), 'unlink preserves other company');
});
console.log('PASS shared project, restart and independent unlink');
