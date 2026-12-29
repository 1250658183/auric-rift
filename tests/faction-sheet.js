// Offline, deliberately staged encounter portraits and server-locked combo tells.
// CHROME=/path/to/chrome node tests/faction-sheet.js
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {prepare} from '../server/ai.js'
import {factions} from '../shared/factions.js'
import {ground} from '../shared/maps.js'

const out='proof/factions'
mkdirSync(out,{recursive:true})
function stage(zone){
  const room=new Run('sheet',true,67)
  room.join('actor',0)
  room.start(0)
  room.act=zone
  room.begin()
  room.queue=[];room.enemies=[];room.danger=[]
  const [p]=room.players,z=room.map.points[0].z+2.2
  Object.assign(p,{x:0,y:ground(room.map,0,z+4),z:z+4,vx:0,vz:0,inv:0})
  const all=factions[zone].roles.map((role,i)=>{
    const x=[zone===2?-3.86:-4.4,zone===2?-1.22:-1.58,1.5,4.93][i],depth=z-[.56,1.23,.64,.98][i]
    const e=room.spawn(role,false,{x,z:depth},true)
    e.phase='move';e.progress=.24
    return e
  })
  const read=()=>{const {mobs,hazards}=room.snapshot();return {mobs,hazards,zone,z,phase:'play'}}
  const portrait=structuredClone(read())
  const [,leader,peer]=all
  leader.pair=peer.pair=1
  prepare(leader,p,leader.role,room)
  leader.progress=.88
  const combat=read()
  assert.ok(combat.hazards.some(h=>h.owner===leader.id&&h.partner===peer.id),'missing combat pair '+zone)
  for(const h of combat.hazards)h.life-=leader.progress*leader.duration
  return {portrait,combat}
}

const bundle=await build({bundle:true,stdin:{contents:`
import * as T from 'three'
import {createMonster} from './src/monsters.js'
import {FormationWarnings} from './src/formation-warnings.js'
import {finishTextures} from './src/textures.js'
import {Cinema} from './src/cinema.js'
import {createWorld,warmWorldAssets} from './src/world.js'
import {maps,ground} from './shared/maps.js'
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.append(renderer.domElement)
const camera=new T.PerspectiveCamera(48,2,.05,240)
const post=new Cinema(renderer)
post.size(1680,840,'high')
let arena,court,signals,actors
window.show=async(s,combat)=>{
  if(!combat){
    await warmWorldAssets()
    arena=createWorld(s.zone,true);court=new T.Scene()
    court.fog=arena.fog;court.add(arena.root)
    signals=new FormationWarnings(court)
    actors=s.mobs.map(p=>{
      const a=createMonster(p.kind,undefined,p.role)
      if(a.root.name!==p.role)throw new Error('unexpected rig '+p.role)
      court.add(a.root)
      return a
    })
    await finishTextures()
  }
  const {zone,z}=s,time=3.65,dt=1/60
  const camZ=z+(combat?8.35:7.16)
  camera.position.set(0,ground(maps[zone],0,camZ)+(combat?3.5:1.59),camZ)
  camera.lookAt(0,combat?1.37:1.7,z)
  actors.forEach((a,i)=>{
    const p=s.mobs[i]
    const yaw=combat?p.yaw:Math.atan2(-p.x,p.z-camZ)+[.12,-.12,.12,-.34][i]
    a.root.position.set(p.x,p.y,p.z)
    a.root.rotation.y=-yaw
    a.update({...p,yaw},dt,time)
  })
  arena.update(dt,time,camera,{})
  signals.update(s,camera,dt,time)
  post.draw(court,camera,arena,0)
}
window.closeStage=()=>{
  for(const a of actors)a.dispose()
  signals.dispose()
  arena.dispose()
}
`,resolveDir:process.cwd()},write:false})
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1680,height:840}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(!file)return route.fulfill({body:'<body style="margin:0"></body>',contentType:'text/html'})
    if(/^(metal|stone|sky)(-start)?\.webp$/.test(file))return route.fulfill({path:resolve('media',file),contentType:'image/webp'})
    return route.fulfill({status:204})
  })
  await page.goto('http://127.0.0.1/')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  for(const [zone,name] of ['sand','tide','forge','star'].entries()){
    const {portrait,combat}=stage(zone)
    await page.evaluate(s=>window.show(s,false),portrait)
    await page.screenshot({path:out+'/'+name+'.jpg',quality:93})
    await page.evaluate(s=>window.show(s,true),combat)
    await page.screenshot({path:out+'/'+name+'-combo.jpg',quality:93})
    await page.evaluate(()=>window.closeStage())
    assert.deepEqual(errors,[])
    console.log(name,combat.mobs.map(e=>e.role),combat.hazards.length)
  }
}finally{await browser.close()}
