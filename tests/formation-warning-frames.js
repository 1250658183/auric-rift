// Staged windups with server-produced attack anchors and the real renderer.
// All requests resolve in-memory. No external service or server required.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {formationWind} from '../server/formations.js'
import {factions} from '../shared/factions.js'
import {angle,moves} from '../shared/rules.js'

const contact=process.argv.includes('--contact')
const roles=contact?factions.map(f=>f.roles[1]):factions.flatMap(f=>f.roles.slice(1))
function stage(role){
  const zone=factions.findIndex(f=>f.roles.includes(role)),room=new Run('DEMO',true,125)
  const p=room.join('旅者',0)
  room.start();room.zone=room.act=zone
  room.enemies=[];room.danger=[];room.drops=[]
  const {x,y,z}=room.map.points[4]
  Object.assign(p,{x,y,z,inv:0})
  const leader=role===factions[zone].roles[1]
  const m=room.spawn(role,false,{x:x-(leader?3.85:0),z:z-4.5})
  Object.assign(m,{phase:'wind',progress:.64,action:role,yaw:angle(m,p),victim:p.id,duration:moves[role].wind})
  if(leader){
    const ally=room.spawn(factions[zone].roles[2],false,{x:x+3.85,z:z-4.5})
    Object.assign(ally,{phase:'move',progress:.4,yaw:angle(ally,p)})
  }
  formationWind(room,m,p)
  assert.ok(room.danger.length)
  assert.equal(room.danger.some(h=>!!h.partner),leader)
  for(const h of room.danger)h.life-=room.danger[0].span*.65
  if(contact)Object.assign(p,{yaw:0,pitch:-.16})
  else Object.assign(p,{x,y:y+3.4,z:z+8.5,yaw:0,pitch:-.39})
  return room.snapshot()
}

const code=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {Renderer,warm} from './src/renderer.js'
  import {finishTextures} from './src/textures.js'
  window.Renderer=Renderer
  window.ready=warm().then(finishTextures)`},bundle:true,write:false,target:'es2022'})
const out='proof/formations'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
  args:['--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1120,height:630}})
  const errors=[]
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  page.on('console',message=>{if(message.type()==='error'){errors.push(message.text());console.error(message.text())}})
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas><canvas></canvas><script src="/stage.js"></script>'})
    if(path==='/stage.js')return route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text})
    if(/^\/(sky|metal|stone)(-start)?\.webp$/.test(path))return route.fulfill({path:'media'+path,contentType:'image/webp'})
    return route.abort()
  })
  await page.goto('http://127.0.0.1/')
  await page.evaluate(async()=>{
    await window.ready
    window.view=new window.Renderer(...document.querySelectorAll('canvas'),{quality:'high',fov:68,shake:0})
  })
  for(const role of roles){
    const state=stage(role)
    const {gl,calls,image,resolved}=await page.evaluate(({s,contact})=>{
      const view=window.view
      view.reset(s.zone)
      for(let i=0;i<3;i++)view.frame(s,s.players[0],1/60,1.5+i/60)
      const canvas=document.createElement('canvas')
      canvas.width=innerWidth;canvas.height=innerHeight
      const draw=canvas.getContext('2d')
      for(const c of document.querySelectorAll('canvas'))draw.drawImage(c,0,0,canvas.width,canvas.height)
      const calls=view.formation.floors.filter(f=>f.visible).length+Number(view.formation.batch.mesh.visible)
      let resolved
      if(contact){
        for(const h of s.hazards){
          const intent=h.partner?'cancel':'impact'
          view.event({...h,pos:{x:h.x,y:h.y,z:h.z},intent},s.players[0].id)
        }
        s.hazards=[]
        view.frame(s,s.players[0],1/60,1.56)
        resolved={floors:view.formation.floors.filter(m=>m.visible).length,
          severed:view.formation.pending.filter(e=>e.cancel).length,
          impacts:view.formation.pending.filter(e=>!e.cancel).length}
      }
      return {gl:view.renderer.getContext().getError(),calls,resolved,image:canvas.toDataURL('image/png').split(',')[1]}
    },{s:state,contact})
    assert.equal(gl,0);assert.deepEqual(errors,[])
    assert.equal(calls,state.hazards.length+1)
    if(contact)assert.deepEqual(resolved,{floors:0,severed:1,impacts:1})
    await writeFile(out+'/'+role+(contact?'-near':'')+'.png',Buffer.from(image,'base64'))
    console.log(role,{calls,gl,resolved})
  }
}finally{await browser.close()}
