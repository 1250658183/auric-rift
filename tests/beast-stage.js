// Render the actual game skins at deterministic timestamps with independent
// cameras. No server process, networked game rooms or generated public/ files.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {contacts} from '../src/beasts/targets.js'
import {beasts as roster} from '../shared/rules.js'

const port=18433
const out=process.env.OUT||'/tmp/auric-beasts'
mkdirSync(out,{recursive:true})
const result=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {createMonster} from './src/monsters.js'
import {moves,beasts} from './shared/rules.js'
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
const canvas=renderer.domElement
document.body.style.cssText='margin:0;background:#162c34'
document.body.appendChild(canvas)
const w=innerWidth,h=innerHeight
renderer.setSize(w,h)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.setScissorTest(true)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.13
const scene=new T.Scene()
scene.background=new T.Color(0x19323f)
scene.fog=new T.Fog(0x19323f,9,44)
scene.add(new T.HemisphereLight(0xc8ebff,0xef986b,1.72))
const sun=new T.DirectionalLight(0xffe6bf,2.91)
sun.position.set(4,6,-3.5)
sun.castShadow=true
sun.shadow.mapSize.setScalar(1536)
Object.assign(sun.shadow.camera,{left:-5,right:5,top:7,bottom:-4,near:.15,far:26})
sun.shadow.normalBias=.013
sun.shadow.bias=-.00012
scene.add(sun)
const rim=new T.DirectionalLight(0xffb463,3.77)
rim.position.set(-2.1,2.3,2.57)
scene.add(rim)
const bounce=new T.DirectionalLight(0x7ed9fc,1.05)
bounce.position.set(-3,2,-2)
scene.add(bounce)
const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({roughness:.81,color:0xa29179}))
floor.rotation.x=-Math.PI*.5
floor.receiveShadow=true
scene.add(floor)
const line=new T.GridHelper(50,50,0x78563b,0x6e5541)
line.material.opacity=.34;line.material.transparent=true;line.position.y=.002
scene.add(line)
const cam=new T.PerspectiveCamera(31,1,.03,90)
const units=Object.keys(beasts)
const stock=Object.fromEntries(units.map(k=>[k,createMonster(k)]))
window.stage=({kind='guard',action='slash',samples,columns,rows,seed=243,elite=false})=>{
 const count=columns*rows,sw=w/columns,sh=h/rows
 let triangles=0,calls=0
 for(let n=0;n<count;n++){
  const sample=samples[n]
  const {phase='move',progress=0,side=1,az=.56,elev=.11,rate=.35,scale=1}=sample
  const unit=sample.kind||kind
  const speed=beasts[unit].speed*rate,fly=unit==='wing'||unit==='ray'||unit==='hawk',large=unit==='titan'
  const monster=createMonster(unit)
  scene.add(monster.root)
  monster.root.position.y=fly?.53:0
  const clips=moves[action]
  let time=3.4
  function advance(ph,t,duration){
    const len=Math.max(1,Math.round(duration*t*60))
    for(let i=0;i<len;i++){
      const p={x:0,y:monster.root.position.y,z:ph==='move'?(len-i-1)*speed/60:0,yaw:0,vx:0,vz:ph==='move'?-speed:0,
       phase:ph,action,progress:(i+1)*t/len,side,seed,hp:1,elite,impact:sample.impact||0}
      monster.update(p,1/60,time)
      time+=1/60
    }
  }
  advance('move',phase==='move'?1+progress*.53:1,1)
  if(['wind','strike','recover'].includes(phase))advance('wind',phase==='wind'?progress:1,clips.wind)
  if(['strike','recover'].includes(phase))advance('strike',phase==='strike'?progress:1,clips.strike)
  if(['recover','dead','stun','spawn'].includes(phase))advance(phase,progress,clips.recover)
  const dist=({guard:5.18,hound:3.49,wing:3.24,ray:6.42,hawk:6.08,titan:12.85})[unit]*Math.max(1,1.01*sh/sw)/scale
  const target=({guard:1.158,hound:.713,wing:1.169,ray:1.16,hawk:1.38,titan:3.066})[unit]+(sample.dy||0)
  if(!Number.isFinite(target+dist))throw Error('No camera for '+unit)
  cam.aspect=sw/sh;cam.fov=sample.fov||31
  cam.position.set(dist*Math.sin(az),target+elev*dist,-dist*Math.cos(az))
  cam.lookAt(0,target,0)
  cam.updateProjectionMatrix()
  const x=n%columns*sw,y=(rows-1-Math.floor(n/columns))*sh
  renderer.setViewport(x,y,sw,sh);renderer.setScissor(x,y,sw,sh)
  renderer.render(scene,cam)
  triangles+=renderer.info.render.triangles;calls+=renderer.info.render.calls
  monster.dispose()
 }
 return {triangles,calls,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures}
}
window.all=()=>Object.keys(stock).length
window.done=()=>{for(const s of Object.values(stock))s.dispose();renderer.dispose()}
`},bundle:true,write:false,target:'es2022'})
const media=readFileSync('media/metal.webp')
const http=createServer((req,res)=>{
  const file=(m,v)=>res.writeHead(200,{'Content-Type':m}).end(v)
  if(req.url==='/metal.webp')file('image/webp',media)
  else if(req.url==='/actors.js')file('text/javascript',result.outputFiles[0].contents)
  else file('text/html','<!doctype html><link rel="icon" href="data:,"><body><script src="/actors.js"></script></body>')
})
http.listen(port,'127.0.0.1')
await once(http,'listening')
let browser
try{
  browser=await chromium.launch({args:['--no-proxy-server',...(process.env.SOFTWARE_GL?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--enable-gpu'])]})
  const page=await browser.newPage({viewport:{width:1800,height:1000}})
  const errors=[]
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  page.on('console',m=>{
    if(m.type()==='error'){errors.push(m.text());console.error(m.text())}
  })
  await page.goto('http://127.0.0.1:'+port+'/',{waitUntil:'networkidle'})
  assert.equal(await page.evaluate(()=>window.all()),Object.keys(roster).length)
  const capture=async (name,config)=>{
    const stats=await page.evaluate(c=>window.stage(c),config)
    await page.screenshot({path:join(out,name+'.jpg'),quality:94})
    console.log(name,stats)
    assert.deepEqual(errors,[])
  }
  const kinds=(process.env.KINDS||'hound,guard,wing,ray,hawk,titan').split(',')
  for(const kind of kinds){
    const actions={hound:['pounce'],guard:['slash'],wing:['shot'],ray:['lance'],hawk:['strafe'],titan:['slam','sweep','rain']}[kind]
    const [front,side,actionScale]={hound:[.88,.669,.694],guard:[.884,.927,.799],
      wing:[.687,.66,.631],ray:[.57,.693,.656],hawk:[.51,.633,.534],titan:[.917,.98,.771]}[kind]
    if(!process.env.ACTION_ONLY)await capture(kind,{kind,action:actions[0],columns:2,rows:1,
      samples:[{az:0,rate:0,scale:front},{az:1.07,elev:.17,progress:.32,rate:.84,scale:side}]})
    if(process.env.QUICK)continue
    if(process.env.SPAWN){
      const samples=[.01,.24,.48,.772].map(progress=>({phase:'spawn',progress,rate:0,az:.519,scale:actionScale}))
      await capture(kind+'-spawn',{kind,action:actions[0],samples,columns:4,rows:1})
    }
    for(const action of actions){
      const hit=contacts[action][0]
      const samples=[['move',.21],['wind',.84],['strike',action==='shot'||action==='rain'?.06:hit*.55],
        ['strike',hit],['strike',.92],['recover',.41],['stun',.42],['dead',.68]]
        .map(([phase,progress],i)=>({phase,progress,side:Number(process.env.SIDE)||1,rate:.88,az:i===3?.52:.76,elev:.11,scale:actionScale,
          dy:kind==='hound'&&i===2?.78:0}))
      await capture(action,{kind,action,samples,columns:4,rows:2})
    }
  }
  await page.evaluate(()=>window.done())
}finally{
  await browser?.close()
  http.close()
}
