// #9 • one authority timeline, four isolated treatments. No production imports this entry.
import assert from 'node:assert/strict'
import {mkdir,writeFile,copyFile,unlink} from 'node:fs/promises'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {prepare,stepEnemy,stepThreats} from '../server/ai.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {angle,dist,IDLE,DT,HZ,EYE} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'

const out='proof/art-study',fps=30,duration=1.6
const beats=['miss','body','weak','break','recall']
function record(beat){
  const r=new Run('LENS',true,6),p=r.join('行者',0,[12,1,2])
  r.start();r.resetScene()
  Object.assign(r,{events:[],time:0,t:0,total:1,hitRand:()=>.95})
  Object.assign(p,{x:0,y:ground(r.map,0,118),z:118,gun:0,inv:0})
  const m=r.spawn('banner',false,{x:0,z:112.2})
  Object.assign(m,{phase:'move',yaw:angle(m,p),cool:5})
  const frames=[],events=[],pending=[]
  const head=beat==='weak'||beat==='break',cast=head||beat==='body'
  for(let n=1;n<=HZ*duration;n++){
    r.time=n*DT;r.t=n
    if(cast&&n===8)prepare(m,p,'banner',r)
    const q=head?weak(m):{x:m.x+(beat==='miss'?1.26:0),z:m.z,y:m.y+torsoHeight(m)*.86}
    const yaw=angle(p,q),pitch=Math.atan2(q.y-p.y-EYE,dist(p,q))
    const fire=n===31||beat==='break'&&n===45||beat==='recall'&&n===17
    const alt=beat==='recall'&&n===52
    r.control(p,{...IDLE,n,at:n,yaw,pitch,fire,alt})
    stepWeaponActions(r)
    if(cast&&n>=8)stepEnemy(m,r)
    stepThreats(r)
    for(const ev of r.events.splice(0)){
      events.push({time:(n-1)*DT,ev:structuredClone(ev)})
      pending.push(structuredClone(ev))
    }
    if(n%(HZ/fps)===0)frames.push(JSON.parse(JSON.stringify({...r.snapshot(),events:pending.splice(0)})))
  }
  return {beat,duration,id:p.id,player:frames[0].players[0],events,frames}
}
const rolls=beats.map(record)
const log=rolls.map(({beat,events,frames})=>({beat,warning:frames.filter(s=>s.hazards.length).length,
  hits:events.filter(a=>a.ev.type==='hit').map(({ev})=>[ev.d,ev.crit||false,ev.stun||false]),
  shots:events.filter(a=>a.ev.type==='shot').map(({ev})=>[ev.gun,ev.mode,ev.hit]),bolts:events.filter(a=>a.ev.type==='bolt').length}))
console.log(JSON.stringify(log))
assert.deepEqual(log.map(b=>b.hits.length),[0,1,1,2,4])
assert.deepEqual(log.map(b=>b.warning>0),[false,true,true,true,false])
assert.deepEqual(log.map(b=>b.hits.some(h=>h[1])),[false,false,true,true,false])
assert.deepEqual(log.map(b=>b.hits.some(h=>h[2])),[false,false,false,true,false])
assert.equal(log[4].bolts,2)
const sampled=process.argv.includes('--preview')
const code=(await build({define:{__ART_STUDY__:'true'},stdin:{resolveDir:process.cwd(),contents:`
  import {Renderer,warm} from './src/renderer.js'
  import {guns} from './shared/rules.js'
  import {finishTextures} from './src/textures.js'
  import {enhanceBanner,enhanceHive} from './tests/art-rigs.js'
  import {Feedback} from './tests/art-feedback.js'
  import {offlineAudio} from './tests/art-audio.js'
  window.api={Renderer,guns,Feedback,enhanceBanner,enhanceHive,offlineAudio}
  window.ready=warm().then(finishTextures)`},bundle:true,write:false,target:'es2022'})).outputFiles[0].text
await mkdir(out,{recursive:true})
await writeFile(out+'/timeline.json',JSON.stringify(log,null,2))
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,
  args:['--enable-gpu','--disable-sync','--disable-background-networking','--enable-unsafe-swiftshader']})
try{
  const audio=new Map()
  for(const label of (sampled?['D']:['A','B','C','D','D-hud'])){
    const dir=out+'/'+label
    await mkdir(dir,{recursive:true})
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    await page.route('**/*',async route=>{
      const file=new URL(route.request().url()).pathname.slice(6)
      if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas><canvas></canvas><script src="replay.js"></script>'})
      if(file==='replay.js')return route.fulfill({contentType:'text/javascript',body:code})
      if(/^(sky|stone|metal)(-start)?\.webp$|^rifle\.wav$/.test(file))return route.fulfill({path:resolve('public',file)})
      return route.abort()
    })
    await page.addInitScript(()=>{let seed=7123;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646})
    await page.goto('http://localhost/rift/')
    await page.exposeFunction('saveFrame',(n,jpeg)=>writeFile(dir+'/'+String(n).padStart(4,'0')+'.jpg',Buffer.from(jpeg.split(',')[1],'base64')))
    const enhanced=label[0]==='B'||label[0]==='D',plus=label[0]==='C'||label[0]==='D'
    await page.evaluate(async({rolls,fps,enhanced,plus,hud,sampled})=>{
      await window.ready
      const {Renderer,guns,enhanceHive,enhanceBanner,Feedback}=window.api
      const layers=document.querySelectorAll('canvas')
      const view=new Renderer(...layers,{quality:'ultra',fov:68,shake:0,cameraMotion:0})
      const canvas=document.createElement('canvas')
      canvas.width=1920;canvas.height=1080
      const draw=canvas.getContext('2d',{alpha:false})
      const fx=plus?new Feedback(view):null
      let n=0
      for(const {frames,id} of rolls){
        const s0=frames[0]
        fx?.clear()
        view.reset(s0.zone)
        for(let j=0;j<3;j++)view.frame(s0,s0.players[0],1/60,.4+j/60)
        const rig=enhanced?enhanceHive(view.arms):null
        const banner=enhanced?enhanceBanner(view.actors.get(s0.mobs[0].id)):null
        let seed=911
        Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646
        for(const [i,s] of frames.entries()){
          const p=s.players[0],time=.5+i/fps
          for(const ev of s.events){
            if(ev.type==='shot'&&ev.by===id)view.confirmShot(guns[12],ev.alt)
            view.event(ev,id);fx?.event(ev,id,s,time)
          }
          if(!hud)view.ui.numbers.length=0
          rig?.update(p.ammo[p.gun],24)
          fx?.update(s,time,1/fps)
          view.frame(s,p,1/fps,time)
          if(!sampled||[7,16,23,27].includes(i)){
            for(const c of layers)draw.drawImage(c,0,0,canvas.width,canvas.height)
            await window.saveFrame(n,canvas.toDataURL('image/jpeg',.92))
          }
          n++
        }
        rig?.dispose();banner?.dispose()
      }
      fx?.dispose()
    },{rolls,enhanced,plus,hud:label==='D-hud',fps,sampled})
    if(!audio.has(plus)){
      const segments=rolls.map(({frames,...rest})=>rest)
      audio.set(plus,Buffer.from(await page.evaluate(({segments,plus})=>window.api.offlineAudio(segments,plus),{segments,plus}),'base64'))
    }
    await page.close()
    assert.deepEqual(errors,[])
    await writeFile(dir+'/audio.wav',audio.get(plus))
    if(!sampled){
      const encode=name=>execFileSync('swift',['tests/art-encode.swift',dir,out+'/'+name+'.mp4',String(fps)],{stdio:'inherit'})
      encode(label)
      if(label==='D'){
        await unlink(dir+'/audio.wav')
        try{encode('D-muted')}finally{await writeFile(dir+'/audio.wav',audio.get(plus))}
      }
    }
  }
}finally{await browser.close()}
if(!sampled)await copyFile('tests/art-blind.html',out+'/index.html')
