// Offline WebGL reference renders, without labels or HUD assistance.
// CHROME=/path/to/chrome node tests/bestiary-sheet.js
// These posed lineups exercise the real shaders, not a timed perception test.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const out='proof/bestiary'
mkdirSync(out,{recursive:true})
const bundle=await build({bundle:true,stdin:{contents:`
import * as T from 'three'
import {createMonster} from './src/monsters.js'
import {enemyRoles,enemyAffixes} from './shared/enemy-roles.js'
import {finishTextures} from './src/textures.js'
import {Cinema} from './src/cinema.js'
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
document.body.append(renderer.domElement)
const env={sunDir:new T.Vector3(.6,.86,.6)}
const camera=new T.PerspectiveCamera(26,2,.05,240)
camera.position.set(0,2.6,13)
camera.lookAt(0,2.35,0)
const post=new Cinema(renderer)
post.size(1440,720,'high')
const scene=new T.Scene()
scene.background=new T.Color(0x403545)
const key=new T.DirectionalLight(0xffecce,2.3),rim=new T.DirectionalLight(0x98ddfb,1.24)
key.position.set(-6,5,5);rim.position.set(2,1,-3)
scene.add(key,rim,new T.HemisphereLight(0xfefdfd,0xff8f9e,1.25))

const layouts={
  encounter:['guard','bulwark','runner','hound','mender','jammer','spotter','weaver'],
  regions:['stalker','bulwark','runner','guard','spotter','mender','weaver','jammer'],
  affixes:Array(8).fill('guard')
}
let actors=[]
window.layout=async(name)=>{
  for(const a of actors)a.dispose()
  const keys=layouts[name]
  actors=keys.map((key,i)=>{
    const kind=enemyRoles[key].family,role=kind===key?undefined:key
    const affix=name==='affixes'?Object.keys(enemyAffixes)[i]:name==='encounter'&&key==='guard'?'volatile':undefined
    const a=createMonster(kind,undefined,role,affix)
    const x=(i%4-1.5)*2.76,y=(i>=4?2.84:0)+(kind==='hound'?.4:0),z=0,yaw=3.14+x*.07
    a.root.position.set(x,y,z);a.root.rotation.y=-yaw
    scene.add(a.root)
    a.pose={kind,role,x,y,z,base:i>=4?1:0,yaw,seed:i*27,hp:1,action:enemyRoles[key].action,
      biome:name==='regions'?i%4:name==='encounter'?[3,1,2,0,1,3,0,2][i]:undefined,
      bounty:key==='hound'?20:undefined,elite:!!affix,affix}
    return a
  })
  await finishTextures()
}
window.sample=(phase,t)=>{
  actors.forEach(a=>a.update({...a.pose,phase,progress:t},1/60,t))
  post.draw(scene,camera,env,0)
}
`,resolveDir:process.cwd()},write:false})
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:720}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(!file)return route.fulfill({body:'<body style="margin:0"></body>',contentType:'text/html'})
    if(/^metal(-start)?\.webp$/.test(file))return route.fulfill({path:resolve('media',file),contentType:'image/webp'})
    return route.fulfill({status:204})
  })
  await page.goto('http://127.0.0.1/')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  for(const name of ['encounter','affixes','regions']){
    await page.evaluate(name=>window.layout(name),name)
    for(const phase of name==='encounter'?['spawn','move','wind']:['move']){
      await page.evaluate(phase=>window.sample(phase,phase==='wind'?.85:.53),phase)
      await page.screenshot({path:out+'/'+(name==='encounter'?phase:name)+'.png'})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
