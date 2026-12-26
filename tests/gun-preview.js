// Browser fixture for checking local sight lines, reach and silhouette without
// opening a multiplayer room.  Run from the auric directory.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {mkdirSync, readFileSync} from 'node:fs'
import {Run} from '../server/run.js'
import {loadTime} from '../shared/rules.js'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve(process.env.OUT||'/tmp/auric-armory')
mkdirSync(dir,{recursive:true})
const world=process.env.WORLD==='1'
const code=await build({stdin:{
  contents:`import * as T from 'three'; import * as rig from './src/arms.js'; window.rig={...rig,T}
    ${world?"import {Renderer} from './src/renderer.js'; import {warmWorldAssets} from './src/world.js';window.rig.Renderer=Renderer; window.rig.ready=warmWorldAssets()":''}`,
  resolveDir:process.cwd()},bundle:true,format:'iife',write:false})
const browser=await chromium.launch({args:['--no-proxy-server',...(process.env.SOFTWARE_GL?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--enable-gpu'])]})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:Number(process.env.W)||1440,height:Number(process.env.H)||810}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(!file)return route.fulfill({contentType:'text/html',body:'<style>body{margin:0;overflow:hidden; background:linear-gradient(#1682ae 0%,#fae3be 44%,#b39572 47%,#452d2a)}canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas></canvas><script src="app.js"></script>'})
    if(file==='app.js')return route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text})
    if(/^(metal|stone|sky)\.webp$/.test(file))return route.fulfill({contentType:'image/webp',body:readFileSync('media/'+file)})
    return route.fulfill({status:204})
  })
  await page.goto('http://127.0.0.1:18432/',{waitUntil:'domcontentloaded',timeout:12000})
  const run=new Run('GUN',false,323)
  for(const [i,n] of ['一','岚隼','赤垒','夜翳'].entries())run.join(n,Math.max(i-1,0))
  run.start(false)
  const state=run.snapshot()
  const sizes=await page.evaluate(async setup=>{
    if(setup.world){
      const {Renderer,ready}=window.rig
      await ready
      const overlay=document.createElement('canvas')
      document.body.append(overlay)
      const v=new Renderer(document.querySelector('canvas'),overlay,{fov:74,shake:1,quality:setup.mode})
      const state=setup.state
      v.reset(0)
      const p=state.players[0]
      state.mobs=[];state.drops=[];p.inv=0
      p.x=0;p.z=22
      p.pitch=-.055
      for(let i=0;i<3;i++)Object.assign(state.players[i+1],{x:(i-1)*1.48-1.09,z:p.z-3.21-.34*i,gun:i})
      window.show=shot=>{
        p.gun=p.hero=Number(shot[0])||0
        const a=shot.includes('ads')
        p.ads=a
        p.reload=shot.includes('load')?setup.times[p.gun]*.7:0
        p.shots=10
        for(let i=1;i<4;i++){
          const q=state.players[i]
          q.online=shot.includes('front')||shot.includes('back')
          q.yaw=shot.includes('front')?Math.PI-(i-2)*.13:.28
        }
        v.here=null
        for(let j=0;j<4;j++)v.frame(state,p,.05,2+j/20)
        if(shot.includes('shot')){p.shots++;v.predict(p);v.frame(state,p,1/60,2.3)}
        const {calls,triangles}=v.renderer.info.render
        return {calls,triangles,muzzle:v.arms.muzzle.clone().project(v.eye).toArray()}
      }
      window.show('0')
      return {world:setup.mode}
    }
    const {T,createArms,createAlly}=window.rig
    const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,alpha:true,powerPreference:'high-performance'})
    renderer.setSize(innerWidth,innerHeight,false)
    const scene=new T.Scene()
    const cam=new T.PerspectiveCamera(62,innerWidth/innerHeight,.01,8)
    const key=new T.DirectionalLight(0xffedcf,2.25),rim=new T.DirectionalLight(0xb0eaff,1.2)
    key.position.set(-3,4,1);rim.position.set(2,1,-3)
    scene.add(key,rim,new T.HemisphereLight(0xf2fbff,0xffbe88,1.6))
    const t0=performance.now(),hands=createArms(),t1=performance.now()
    const friends=createAlly?[0,1,2].map(i=>createAlly(i)):[]
    const t2=performance.now()
    scene.add(hands.root,...friends.map(v=>v.root))
    const pose={fire:0,strafe:0,dx:0,dy:0,air:false,land:0,move:0,swap:0,reload:0,ads:0,vy:0,stride:0,dash:0,gun:0,hero:0,aspect:innerWidth/innerHeight}
    window.show=(shot)=>{
      const gun=Number(shot[0])||0
      const p={...pose,gun,hero:gun}
      const actor=['front','back','profile','faces','down','run','poses'].includes(shot)
      hands.root.visible=!actor
      for(const friend of friends)friend.root.visible=actor
      if(actor){
        const faces=shot==='faces'
        cam.position.set(0,faces?1.74:1.18,faces?1.97:4.52)
        cam.lookAt(0,faces?1.614:1.01,0);cam.fov=faces?31:30
        for(let i=0;i<friends.length;i++){
          const item=friends[i]
          item.root.rotation.y=shot==='back'?.29:shot==='profile'?1.27:Math.PI+(i-1)*(faces?.23:.41)
          item.root.position.set((i-1)*(faces?.516:1.36),0,0)
          for(let j=0;j<48;j++)item.update({...p,hero:i,pitch:.014,gun:i,move:shot==='run'?1:0,stride:i+.17,down:shot==='down'||shot==='poses'&&i===2,reload:shot==='poses'&&i===1?.44:0},1/60,2)
        }
      }else{
        cam.position.set(0,0,0);cam.rotation.set(0,0,0);cam.fov=62
        if(shot.includes('ads'))p.ads=1
        if(shot.includes('low')){p.ammo=2;p.capacity=15}
        if(shot.includes('empty'))p.ammo=0
        if(shot.includes('load'))p.reload=Number(shot.split('load')[1]||45)/100
        if(shot.includes('dash'))p.dash=1
        if(shot.includes('walk')){p.move=.86;p.strafe=.62;p.stride=4}
        for(let j=0;j<96;j++)hands.update(p,1/60,0)
        if(shot.includes('shot')){p.fire++;hands.update(p,1/60,.016)}
        if(shot.includes('eject')){
          p.fire++
          for(let j=0;j<(gun===0?8:14);j++)hands.update(p,1/60,(j+1)/60)
        }
      }
      cam.updateProjectionMatrix()
      renderer.render(scene,cam)
      return {...renderer.info.render,muzzle:hands.muzzle.clone().project(cam).toArray()}
    }
    window.show('0')
    return {hands:t1-t0,allies:t2-t1}
  },{world,state,mode:process.env.QUALITY||'high',times:[0,1,2].map(gun=>loadTime({...state.players[0],gun}))})
  console.log('Build ms',sizes)
  await page.waitForTimeout(400)
  const takes=world?'0,1,2,0ads,1ads,2ads,0front,2back,0load,1shot':'0,1,2,0ads,1ads,2ads,0load27,1load51,2load77,0shot,1dash,0eject,1eject,front,back,profile,faces,run,down'
  for(const shot of (process.env.SHOTS||takes).split(',')){
    const result=await page.evaluate(s=>show(s),shot)
    console.log(shot,result.calls,result.triangles,result.muzzle.map(v=>v.toFixed(3)).join(' '))
    await page.screenshot({path:dir+'/'+shot+'.jpg',quality:93})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
