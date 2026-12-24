import {visit} from './desktopFixture.mjs'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
import assert from 'node:assert/strict'
const mode=process.argv[2]
if(!['before','after'].includes(mode)) throw Error('Use before or after')
const dir=path.resolve('docs/page-review',mode)
fs.mkdirSync(dir,{recursive:true})
async function snap(p,name){
  await p.waitForTimeout(450)
  const session=await p.context().newCDPSession(p)
  try{
    const size=await p.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth,document.documentElement.scrollHeight])
    const {data}=await session.send('Page.captureScreenshot',{format:'png'})
    fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(data,'base64'))
    console.log(name,size)
    if(mode==='after') assert.ok(size[1]<=size[0]+1,name+' overflows horizontally')
  }finally{await session.detach()}
}
const dims=async(p,width)=>p.setViewportSize({width,height:width<500?844:810})
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first()
await visit(async p=>{
  await dims(p,1280)
  await p.locator('.company-create').waitFor()
  if(mode==='after'){
    const template=p.getByRole('radio',{name:/Business operations/})
    await template.check({timeout:8000})
    assert.ok(await template.isChecked())
  }
  await snap(p,'creation')
  await dims(p,390)
  await snap(p,'creation-small')
  const call=(cmd,args)=>p.evaluate(({cmd,args})=>window.__TAURI_INTERNALS__.invoke(cmd,args),{cmd,args})
  const worldId=randomUUID(),id=randomUUID()
  await call('palace_create_world',{id:worldId,name:'Bluebird',description:'Product design and engineering',template:'operations'})
  const {departments}=await call('palace_roster',{worldId})
  const {revision}=await call('palace_save_employee',{worldId,id,revision:0,profile:{
    name:'Mira Alcott',role:'Review lead',mission:'Review product changes',instructions:'Verify all release notes',capacity:4,departmentId:departments[0].id
  }})
  await call('palace_transition_employee',{worldId,id,revision,status:'active',reason:'Onboarding complete.'})
  const project=await call('company_create_project',{worldId,name:'Bluebird Studio'})
  await call('palace_delegate',{worldId,id:randomUUID(),contract:{
    title:'Review release notes',criteria:'List missing changes',owner:id,project,contributor:null
  }})
})
await visit(async p=>{
  await dims(p,1280)
  await button(p,'Bluebird').waitFor()
  await snap(p,'directory')
  await button(p,'Bluebird').press('Enter')
  await button(p,'People').waitFor()
  if(mode==='after')assert.equal(await button(p,'Edit company').isVisible(),false)
  await snap(p,'overview')
  for(const width of [1280,390]){
    await dims(p,width)
    const capture=async name=>{await p.evaluate(()=>scrollTo(0,0));await snap(p,name+(width===390?'-small':''))}
    for(const name of ['People','Departments','Work','Runs','AI connections']){
      await button(p,name).click({timeout:8000})
      if(name==='AI connections'){ await p.getByText(/^Advanced: API keys/).click(); await p.getByText('Loading account directory.',{exact:true}).waitFor({state:'hidden'}) }
      await capture(name.toLowerCase().replace(' ','-'))
      if(name==='People'){
        await p.locator('.pw-person').first().click({timeout:8000})
        await capture('employee')
      }
      if(name==='Work'){
        await button(p,'Open assignment: Review release notes').click({timeout:8000})
        await capture('assignment')
      }
    }
    await button(p,'Company settings').click({timeout:8000})
    if(mode==='after') await button(p,'Edit company').waitFor({timeout:8000})
    await snap(p,width===390?'settings-small':'settings')
    if(mode==='after') await button(p,'Back to workspace').click({timeout:8000})
  }
})
