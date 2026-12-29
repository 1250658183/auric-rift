// Isolated environmental render and disposal probe. No game server is required.
// MAPS=0,2 VIEWS=arrival,north,side node tests/world-browser.js
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const out=process.env.OUT||'/private/tmp/auric-world'
const width=Number(process.env.W)||1366,height=Number(process.env.H)||768
const cinema=process.env.CINEMA||''
const quality=cinema?cinema!=='low':process.env.QUALITY!=='low'
const fallback=process.env.NO_ASSETS==='1'
const sequence=process.env.MAPS?.split(',').map(Number)??[0,1,2,3]
const views=process.env.VIEWS?.split(',')??['arrival']
const frames=Number(process.env.FRAMES)||9
const viewTime=Number(process.env.T)||3
const source=`
import * as T from 'three'
import {maps,ground} from './shared/maps.js'
import {createWorld,warmWorldAssets} from './src/world.js'
import {finishTextures} from './src/textures.js'
import {Cinema} from './src/cinema.js'
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
renderer.setSize(innerWidth,innerHeight)
renderer.shadowMap.enabled=${quality}
renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.append(renderer.domElement)
const camera=new T.PerspectiveCamera(72,innerWidth/innerHeight,.05,280)
const mode=${JSON.stringify(cinema)}
const post=mode?new Cinema(renderer):null
if(post){
  renderer.autoClear=false
  renderer.info.autoReset=false
  post.size(innerWidth,innerHeight,mode)
}
const scene=new T.Scene()
const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
window.gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
let env,current
window.loaded=warmWorldAssets().then(async ready=>{await finishTextures();return ready})
window.construct=i=>{
  env?.dispose()
  const now=performance.now()
  current=maps[i]
  env=createWorld(i,${quality})
  const build=performance.now()-now
  env.root.traverse(item=>{
    if(!item.geometry)return
    for(const attribute of Object.values(item.geometry.attributes)){
      if(!attribute.array.every(Number.isFinite))throw Error(item.name+' has an invalid vertex')
    }
  })
  scene.fog=env.fog;scene.add(env.root)
  return {buildMs:+build.toFixed(1),sun:env.sunDir.length()}
}
window.reconfigure=high=>{
  if(post)post.size(innerWidth,innerHeight,high?'auto':'low')
  renderer.shadowMap.enabled=high
  env.setQuality(high)
  const fine=env.root.getObjectByName('Fine atmospheric details')
  if(fine.visible!==high||env.light.castShadow!==high)throw Error('Detail switch failed')
}
window.pose=async view=>{
  const {w,d}=current
  const points={
    arrival:[0,1.58,d-4,0,0],north:[0,1.58,-d+11,0,.23],
    side:[1,1.58,2,-Math.PI*.5,-.04],crest:[0,3.1,8,-.65,-.13],
    base:[3,1.58,15,-.81,.08],south:[-1,1.58,-3,Math.PI,.01],
    aerial:[0,45,1,0,-1.55],mark:[0,1.58,d-6.3,.45,-.26],
    look:[0,1.58,5,0,.36],west:[-w+3,1.58,1,Math.PI*.5,.04]
  }
  points.overlook=[0,34,d-28,0,-.391]
  const {pass}=current
  const [h,l]=pass.routes,goal=current.points[4]
  points.split=[current.points[3].x,1.59,current.points[3].z,0,-.028]
  points.bird=[0,57,pass.entry+8,0,-.828]
  points.high=[h.x,1.59,h.z,Math.atan2(h.x-goal.x,h.z-goal.z),-.18]
  points.low=[l.x,1.59,l.z,Math.atan2(l.x-goal.x,l.z-goal.z),.145]
  points.cross=[h.x,1.59,h.z,Math.atan2(h.x-l.x,h.z-l.z),-.284]
  for(const t of current.trails){
    const id=t.high?'ridge':'gully'
    const goal=current.points[t.site]
    const [x,z]=t.path[3]
    const [a,b]=t.path[4]
    points[id]=[x,1.59,z,Math.atan2(x-a,z-b),-.05]
    points[id+'Turn']=[a,1.59,b,Math.atan2(a-t.x,b-t.z),.14]
    points[id+'Sight']=[t.x,1.59,t.z,Math.atan2(t.x-goal.x,t.z-goal.z),t.high?-.213:.13]
    points[id+'Sky']=[t.x,22,t.z+32,.41*t.side,-.65]
  }
  const bridge=current.bridge
  points.walk=[bridge.x,1.59,bridge.hi+1,0,-.042]
  points.above=[bridge.x,bridge.y-ground(current,bridge.x,(bridge.lo+bridge.hi)/2)+1.59,(bridge.lo+bridge.hi)/2,.52,-.14]
  points.below=[bridge.x-9,1.59,(bridge.lo+bridge.hi)/2,-Math.PI*.5,.13]
  current.points.forEach((p,i)=>points['site'+i]=[p.x,1.58,p.z,i===1?-Math.sign(current.points[2].x)*1.02:0,i===4?.22:0])
  if(!points[view])throw Error('Unrecognised view '+view)
  const [x,y,z,pan,tilt]=points[view]
  camera.position.set(x,y+ground(current,x,z),z)
  camera.rotation.set(tilt,pan,0,'YXZ')
  const sample=new Uint8Array(4)
  const draw=t=>{
    env.update(1/60,t,camera)
    renderer.info.reset()
    if(post)post.draw(scene,camera,env,maps.indexOf(current))
    else renderer.render(scene,camera)
    gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample)
  }
  const later=()=>new Promise(r=>requestAnimationFrame(r))
  draw(1.6)
  await later()
  const values=[]
  for(let i=0;i<${frames};i++){
    const t=performance.now()
    draw(1.8+i*.05)
    values.push(performance.now()-t)
    if(i%5===4)await later()
  }
  draw(${viewTime})
  const {calls,triangles}=renderer.info.render
  const {geometries,textures}=renderer.info.memory
  const ms=+values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2)
  return {calls,triangles,geometries,textures,programs:renderer.info.programs.length,ms,code:gl.getError()}
}
window.release=()=>{
  env.dispose()
  if(post){
    for(const key of ['frame','sm','tmp','extract','blur','final'])post[key].dispose()
    post.quad.geometry.dispose()
  }
  renderer.render(scene,camera)
  return {...renderer.info.memory,programs:renderer.info.programs.map(p=>p.type)}
}
`
const {outputFiles:[{contents}]}=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',target:'es2022'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--enable-gpu','--no-proxy-server']})
try{
  mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body style="margin:0"><script type="module" src="entry.js"></script>'})
    if(path==='/entry.js')return route.fulfill({body:Buffer.from(contents),contentType:'text/javascript'})
    if(!fallback&&/^\/(metal|stone|sky)(-start)?\.webp$/.test(path))return route.fulfill({body:readFileSync('media'+path),contentType:'image/webp'})
    return route.fulfill({status:204})
  })
  await page.goto('http://localhost:18431/')
  assert.deepEqual(await page.evaluate(()=>window.loaded),new Array(3).fill(!fallback))
  console.log(await page.evaluate(()=>window.gpu),width,height,'shadows',quality)
  for(const map of sequence){
    const build=await page.evaluate(i=>window.construct(i),map)
    assert.ok(Math.abs(build.sun-1)<.00001)
    for(const view of views){
      const result=await page.evaluate(v=>window.pose(v),view)
      console.log(JSON.stringify({map,view,buildMs:build.buildMs,...result}))
      assert.equal(result.code,0)
      assert.deepEqual(errors,[])
      await page.screenshot({path:out+'/map'+map+'-'+view+'.jpg',type:'jpeg',quality:95})
    }
  }
  const counts=[]
  for(const high of [false,true,false]){
    await page.evaluate(v=>window.reconfigure(v),high)
    const draw=await page.evaluate(()=>window.pose('arrival'))
    assert.equal(draw.code,0)
    assert.deepEqual(errors,[])
    counts.push(draw.calls)
  }
  assert.ok(counts[1]>counts[0]&&counts[0]===counts[2])
  console.log('Low / high / low draw counts',counts)
  const after=await page.evaluate(()=>window.release())
  console.log('After dispose',after)
  assert.equal(after.geometries,0)
  assert.ok(after.textures<=3)
  // Three keeps the shared depth pass in the renderer until the renderer itself is disposed.
  assert.ok(after.programs.every(s=>s==='MeshDepthMaterial'))
}finally{await browser.close()}
