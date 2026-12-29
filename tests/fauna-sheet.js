// Offline WebGL reference renders, without labels or HUD assistance.
// CHROME=/path/to/chrome node tests/fauna-sheet.js
// These posed lineups exercise the real shaders, not a timed perception test.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const out='proof/fauna'
mkdirSync(out,{recursive:true})
const bundle=await build({bundle:true,stdin:{contents:`
import * as T from 'three'
import {createMonster} from './src/monsters.js'
import {enemyRoles} from './shared/enemy-roles.js'
import {finishTextures} from './src/textures.js'
import {Cinema} from './src/cinema.js'
import {createWorld,warmWorldAssets} from './src/world.js'
import {maps,ground} from './shared/maps.js'
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
document.body.append(renderer.domElement)
const env={sunDir:new T.Vector3(.6,.86,.6)}
const camera=new T.PerspectiveCamera(33,2,.05,240)
camera.position.set(0,5.2,16)
camera.lookAt(0,4.13,0)
const post=new Cinema(renderer)
post.size(1680,840,'high')
const scene=new T.Scene()
scene.background=new T.Color(0x253042)
const key=new T.DirectionalLight(0xffecce,2.3),rim=new T.DirectionalLight(0x98ddfb,1.24)
key.position.set(-6,5,5);rim.position.set(2,1,-3)
scene.add(key,rim,new T.HemisphereLight(0xfefdfd,0xff8f9e,1.25))

const actors=[]
const roles=['sapper','conch','smith','oracle']
for(let j=0;j<8;j++){
  const i=j%4,role=roles[i],kind=enemyRoles[role].family
  const a=createMonster(kind,undefined,role)
  scene.add(a.root)
  const x=(i-1.5)*3.99,base=j<4?4.47:0
  const y=base+[.44,1.44,.24,1.45][i]
  a.pose={kind,role,x,y,z:0,base,seed:9*i,hp:1,action:enemyRoles[role].action,
    biome:i,vx:0,vz:0}
  actors.push(a)
}
window.sample=async(name)=>{
  await finishTextures()
  const wide=name==='distance'
  camera.position.set(0,5.2,wide?41:16)
  camera.lookAt(0,4.13,0)
  actors.forEach((a,i)=>{
    const upper=i<4
    const contact=[.12,.10,.08,.08][i%4]
    const [phase,progress]=name==='profile'?['move',.22]:
      name==='attack'?(upper?['wind',.95]:['strike',contact]):
      upper?['move',.24]:['wind',.85]
    const {x,y,z}=a.pose,yaw=Math.PI+x*.057+(name==='profile'&&!upper?1.32:.04)
    a.root.position.set(x,y,z)
    a.root.rotation.y=-yaw
    a.update({...a.pose,yaw,phase,progress},1/60,2+progress)
  })
  post.draw(scene,camera,env,0)
}
// A staged mixed encounter in the actual first biome. Unlike normal waves
// this deliberately brings all four regional species into the same light.
window.arena=async()=>{
  await warmWorldAssets()
  await finishTextures()
  const map=maps[0],arena=createWorld(0,true),court=new T.Scene()
  court.fog=arena.fog
  court.add(arena.root)
  const z=map.points[0].z
  camera.position.set(0,1.59+ground(map,0,z+6),z+6)
  camera.lookAt(0,1.77,z)
  camera.fov=54
  camera.updateProjectionMatrix()
  for(let i=0;i<4;i++){
    const a=actors[i],x=[-3.2,-1.75,1.59,4.62][i],depth=z-[.16,1.86,.5,1.67][i]
    const base=ground(map,x,depth),y=base+[0,1.7,0,2.46][i]
    const yaw=Math.atan2(-x,depth-camera.position.z)
    court.add(a.root)
    a.root.position.set(x,y,depth);a.root.rotation.y=-yaw
    a.update({...a.pose,x,y,z:depth,yaw,base,phase:'wind',progress:[.19,.11,.86,.69][i]},1/60,3.6)
  }
  arena.update(1/60,3.6,camera,{})
  post.draw(court,camera,arena,0)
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
  for(const name of ['profile','attack','distance']){
    await page.evaluate(name=>window.sample(name),name)
    await page.screenshot({path:out+'/'+name+'.png'})
  }
  await page.evaluate(()=>window.arena())
  await page.screenshot({path:out+'/arena.png'})
  assert.deepEqual(errors,[])
}finally{await browser.close()}
