import assert from 'node:assert/strict';
import {visit} from './desktopFixture.mjs';

const company = crypto.randomUUID();
const call = (page, command, args) => page.evaluate(({command,args}) => window.__TAURI_INTERNALS__.invoke(command,args), {command,args});
await visit(async page => {
  await call(page,'palace_create_world',{id:company,name:'Configuration fixture',description:'Isolated test',template:'operations'});
  const project = await call(page,'company_create_project',{worldId:company,name:'Fixture project'});
  const folder = process.cwd();
  await call(page,'palace_set_project_folder',{worldId:company,project,folder});
  const links = await call(page,'palace_world_projects',{id:company,available:false});
  assert.ok(links.some(link => (link.id === project || link.projectId === project) && link.folder?.toLowerCase().endsWith(folder.toLowerCase())), 'connected folder is returned');
  const initial = await call(page,'get_instructions',{worldId:company,departmentId:''});
  await call(page,'save_instructions',{worldId:company,departmentId:'',value:{...initial,instructions:'Fixture instructions',skillText:'Fixture skill'}});
  const saved = await call(page,'get_instructions',{worldId:company,departmentId:''});
  assert.equal(saved.instructions,'Fixture instructions');
  assert.equal(saved.skillText,'Fixture skill');
  assert.deepEqual(await call(page,'director_history',{worldId:company,project,department:''}),[]);
});
console.log('PASS isolated project folder, instructions and empty director history');
