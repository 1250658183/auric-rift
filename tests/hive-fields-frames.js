// Staged target choices, activations and receipts using the real weapon actions and renderer.
// All requests resolve in-memory. No external service or server required.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {weaponAction,stepWeaponActions} from '../server/weapon-actions.js'
import {center} from '../server/weapon-geometry.js'
import {angle,EYE,guns} from '../shared/rules.js'
import {hiveTuning} from '../shared/hive.js'

function stage(mode,phase){
  const wire=mode==='wire',room=new Run('DEMO',true,125)
  room.hiveTrial=true
  const p=room.join('旅者',0)
  room.start()
  room.enemies=[];room.danger=[];room.drops=[]
  const {x,y,z}=room.map.points[4]
  Object.assign(p,{x,y,z:z+10,inv:0,hive:mode,loadout:[12,1,2],gun:0})
  const hosts=(wire?[-2.55,2.55]:[0]).map(dx=>{
    const m=room.spawn('guard',true,{x:x+dx,z})
    Object.assign(m,{phase:'move',progress:.64,yaw:angle(m,p)})
    return m
  })
  function aim(q){
    p.yaw=angle(p,q)
    p.pitch=Math.atan2(q.y-p.y-EYE,Math.hypot(q.x-p.x,q.z-p.z))
  }
  function fire(alt){
    assert.equal(weaponAction(room,p,{},guns[12],alt,{shot(){p.shots++},hit(){}}),true)
  }
  for(const m of hosts){
    aim(center(m))
    for(let i=0;i<(wire?2:3);i++)fire(false)
  }
  if(phase!=='ready'){
    fire(true)
    room.time+=hiveTuning[mode].duration*.34
  }
  room.events=[]
  if(phase==='break'){
    aim(room.snapshot().traces[0])
    fire(false)
  }else if(phase==='timeout'){
    room.time=hiveTuning[mode].duration+.01
    stepWeaponActions(room)
  }else if(phase==='hit'){
    const crossing=room.spawn('guard',false,{x,y,z})
    crossing.phase='move'
    stepWeaponActions(room)
  }
  const s=room.snapshot()
  if(['break','timeout','hit'].includes(phase)){
    assert.equal(s.events.filter(e=>e.type==='hive'&&e.intent===phase).length,1)
    if(!wire)assert.equal(s.traces.length,0)
  }else if(phase!=='ready')assert.equal(s.traces[0]?.mode,mode)
  aim(wire?{x,y:y+1.3,z}:phase==='aligned'?s.traces[0]:center(hosts[0]))
  assert.equal(s.players[0].hive,mode)
  Object.assign(s.players[0],{yaw:p.yaw,pitch:p.pitch})
  return s
}

const code=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {Renderer,warm} from './src/renderer.js'
  import {finishTextures} from './src/textures.js'
  window.Renderer=Renderer
  window.ready=warm().then(finishTextures)`},bundle:true,write:false,target:'es2022'})
const out='proof/hive-fields'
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
  for(const mode of ['drill','wire'])for(const phase of mode==='wire'?['active','ready','hit']:['active','aligned','ready','break','timeout']){
    const state=stage(mode,phase)
    const {gl,verts,image}=await page.evaluate(s=>{
      const view=window.view
      view.reset(s.zone)
      for(const event of s.events)view.event(event,s.players[0].id)
      for(let i=0;i<3;i++)view.frame(s,s.players[0],1/60,1.5+i/60)
      const canvas=document.createElement('canvas')
      canvas.width=innerWidth;canvas.height=innerHeight
      const draw=canvas.getContext('2d')
      for(const c of document.querySelectorAll('canvas'))draw.drawImage(c,0,0,canvas.width,canvas.height)
      return {gl:view.renderer.getContext().getError(),verts:view.fx.fields.hive.vertices,
        image:canvas.toDataURL('image/png').split(',')[1]}
    },state)
    assert.equal(gl,0);assert.deepEqual(errors,[]);assert.ok(verts>0)
    await writeFile(out+'/'+mode+'-'+phase+'.png',Buffer.from(image,'base64'))
    console.log(mode,phase,{verts,gl})
  }
}finally{await browser.close()}
