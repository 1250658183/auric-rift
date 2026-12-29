// Offline capture of the normal client. From the project root run
// node tests/detail-showcase.mjs [--timeline | --preview] on macOS.
// The only staged inputs are spawn positions, opening attacks and controls.
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {stepEnemy,prepare,stepThreats} from '../server/ai.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {ailment} from '../server/arsenal.js'
import {angle,dist,IDLE,DT,HZ,EYE,guns,cap} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'
import {weak} from '../shared/target.js'
import {torsoHeight} from '../shared/guardians.js'

const out='proof/detail-showcase',fps=30,rate=48000
const scenes=[
  {gun:0,x:-2,z:118,roles:[['banner',-1.4,112.3]],frames:94,caption:'赤帆旗将'},
  {gun:1,x:2,z:118,roles:[['kestrel',3.2,112.7]],frames:90,caption:'逐风弩鹞'},
  {gun:2,x:.3,z:118,roles:[['kestrel',-.99,110.9],['kestrel',1.59,110.9]],frames:94,caption:'逐风弩鹞'},
  {gun:12,x:-4,z:118,roles:[['banner',-6.1,112.7]],frames:82,caption:'赤帆旗将'}
]

function controls(gun,n,mobs){
  const [a,b]=mobs
  const body=m=>({x:m.x,y:m.y+torsoHeight(m)*.86,z:m.z})
  switch(gun){
    case 0:return {aim:n<32?body(a):weak(a),r:n<=14 ? .6 : 0,fire:[21,27,44,50,56,76].includes(n),reload:n===84}
    case 1:return {aim:{...body(a),x:a.x-(n<38 ? .8 : 0)},r:n<30?-1:0,fire:n===34||n===87,reload:n===115}
    case 2:return {aim:n<=34?{...body(a),x:(a.x+b.x)*.5}:weak(n<99?a:b),
      alt:n===31,fire:n===83||n===126,ads:n>=49&&n<137}
    case 12:return {aim:n<48||n>70?body(a):weak(a),r:n<11?1:0,
      fire:[16,26,36,46,57,67].includes(n),alt:n===113}
  }
}

function record({gun,x,z,roles,frames:count,caption}){
  const run=new Run('DEMO',true,6)
  const p=run.join('行者',0,gun===12?[12,1,2]:[0,1,2])
  run.start()
  run.resetScene()
  Object.assign(run,{events:[],time:0,t:0,total:roles.length})
  Object.assign(p,{x,z,y:ground(run.map,x,z),gun:gun===12?0:gun,inv:0})
  const mobs=roles.map(([role,x,z])=>{
    const m=run.spawn(role,gun===1||gun===2,{x,z})
    prepare(m,p,role,run)
    return m
  })
  const frames=[],pending=[],sound=[]
  let yaw,pitch
  for(let n=1;n<=count*(HZ/fps);n++){
    run.time=n*DT
    run.t=n
    const {aim,...input}=controls(gun,n,mobs)
    const targetYaw=angle(p,aim),targetPitch=Math.atan2(aim.y-p.y-EYE,dist(p,aim))
    if(n===1){ yaw=targetYaw-.092;pitch=targetPitch+.039 }
    if(mobs.some(m=>m.hp)){
      yaw+=(targetYaw-yaw)*.24
      pitch+=(targetPitch-pitch)*.24
    }
    const loading=p.reload
    run.control(p,{...IDLE,...input,n,at:n,yaw,pitch})
    stepWeaponActions(run)
    for(const e of run.enemies)ailment(run,e)
    for(const e of run.enemies)stepEnemy(e,run)
    stepThreats(run)
    run.enemies=run.enemies.filter(e=>e.hp||e.progress<1)
    run.drops=run.drops.filter(d=>(d.life-=DT)>0)
    const events=structuredClone(run.events.splice(0))
    pending.push(...events)
    const reload=p.reload>loading?{weapon:gun,span:p.reloadSpan,empty:p.reloadFromEmpty}:null
    if(events.length||reload)sound.push({time:(n-1)*DT,events,reload,
      p:{id:p.id,x:p.x,y:p.y,z:p.z,yaw,ammo:p.ammo[p.gun],capacity:cap(p)}})
    if(n%(HZ/fps)===0)frames.push(JSON.parse(JSON.stringify({...run.snapshot(),events:pending.splice(0)})))
  }
  return {gun,name:guns[gun].name,caption,frames,sound}
}

const rolls=scenes.map(record)
const report=rolls.map(({gun,name,frames,sound})=>({
  gun,name,frames:frames.length,warning:frames.filter(f=>f.hazards.length).length,
  events:sound.flatMap(({time,events})=>events.map(e=>[Math.round(time*HZ)+1,e.type,
    ...(e.type==='hit'?[e.mob,e.weapon,e.d,e.crit?'weak':'body',...(e.stun?['break']:[]),...(e.broken?['shatter']:[]),...(e.lucky?['lucky']:[]),...(e.kill?['kill']:[])]:
      e.type==='shot'?[e.weapon,e.mode,e.hit]:[])]))
}))
for(const cut of report)console.log(JSON.stringify(cut))
const preview=process.argv.includes('--preview')
const frameCount=rolls.reduce((sum,r)=>sum+r.frames.length,0)
assert.equal(frameCount,12*fps)
for(const [i,{gun,sound}] of rolls.entries()){
  const events=sound.flatMap(s=>s.events)
  assert.ok(report[i].warning>0)
  assert.ok(events.some(e=>e.type==='hit'&&e.weapon===gun&&e.kill))
  assert.ok(events.filter(e=>e.type==='shot').every(e=>e.weapon===gun&&e.hit))
  if(gun===0||gun===12)assert.ok(events.some(e=>e.type==='hit'&&e.stun))
  if(gun===2)assert.equal(events.filter(e=>e.type==='hit'&&e.kill&&e.crit).length,2)
  if(gun===12)assert.equal(events.filter(e=>e.type==='bolt'&&e.mode==='swarm').length,6)
}
if(process.argv.includes('--timeline'))process.exit(0)

// Run this in Chromium. No live device, score, custom effects or alternate
// combat rigs. Both passes consume exactly the same accepted action timeline.
async function capture({rolls,fps,rate,preview}){
  await window.ready
  const {Renderer,Sound,guns}=window.client
  const layers=document.querySelectorAll('canvas')
  const view=new Renderer(...layers,{quality:'ultra',fov:68,shake:.38,cameraMotion:.54,hitstop:true})
  if(!view.feedback)throw Error('Missing production feedback')
  const canvas=document.createElement('canvas')
  canvas.width=1920;canvas.height=1080
  const draw=canvas.getContext('2d',{alpha:false})
  function label(index,roll,progress){
    const color=guns[roll.gun].color
    draw.save()
    draw.translate(52,44)
    const bg=draw.createLinearGradient(0,0,388,0)
    bg.addColorStop(0,'rgba(6,16,25,.91)');bg.addColorStop(.74,'rgba(6,16,25,.78)');bg.addColorStop(1,'rgba(6,16,25,0)')
    draw.fillStyle=bg;draw.fillRect(0,0,388,65)
    draw.fillStyle=color;draw.fillRect(0,0,4,65)
    draw.font='bold 21px monospace';draw.fillText('0'+(index+1),22,41)
    draw.fillStyle='#fff4da';draw.font='900 32px "Songti SC",serif';draw.fillText(roll.name,75,43)
    draw.fillStyle='#d1dee2';draw.font='500 22px "PingFang SC",sans-serif';draw.fillText('／  '+roll.caption,158,41)
    draw.globalAlpha=.4;draw.fillStyle=color;draw.fillRect(4,63,310*progress,2)
    draw.restore()
  }
  const samples=new Map()
  async function mix({sound,frames}){
    // Stop the offline clock at the next render quantum for each input.
    // Scheduling all hits at t=0 would trigger the mixer's duplicate guard.
    const length=frames.length*rate/fps
    const ctx=new OfflineAudioContext(2,length,rate)
    const audio=new Sound({vol:.75,music:0,mute:false},true)
    audio.feedback=view.feedback
    audio.ctx=ctx
    audio.master=ctx.createGain()
    audio.master.gain.value=.75
    const limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-13;limiter.knee.value=13;limiter.ratio.value=5
    audio.master.connect(limiter);limiter.connect(ctx.destination)
    audio.noise=ctx.createBuffer(1,rate*.8,rate)
    const grit=audio.noise.getChannelData(0)
    for(let i=0;i<grit.length;i++)grit[i]=Math.random()*2-1
    for(const name of ['rifle','shell','rail','reload']){
      if(!samples.has(name)){
        const response=await fetch(name+'.wav')
        if(!response.ok)throw Error('Missing '+name+'.wav')
        samples.set(name,await ctx.decodeAudioData(await response.arrayBuffer()))
      }
      audio.buffers[name]=samples.get(name)
    }
    const waits=[]
    for(const {time,events,p,reload} of sound){
      function emit(){
        if(reload)audio.action('reload',reload)
        for(const e of events){
          const own=e.by===p.id
          if(e.type==='formation')audio.formation(e,p)
          if(e.type==='shot'&&own)audio.fire(e.weapon??e.gun,0,false,1,!!e.alt,{hand:e.hand,ammo:p.ammo,capacity:p.capacity})
          audio.event(e,p,own)
        }
      }
      const tick=Math.ceil(time*rate/128)*128
      if(!tick)emit()
      else waits.push(ctx.suspend(tick/rate).then(()=>{emit();return ctx.resume()}))
    }
    const [rendered]=await Promise.all([ctx.startRendering(),...waits])
    const pcm=new Int16Array(2*length)
    for(let k=0;k<2;k++){
      const channel=rendered.getChannelData(k)
      for(let i=0;i<length;i++){
        const value=channel[i]*Math.min(1,(length-i-1)/240)
        pcm[2*i+k]=Math.round(32767*Math.max(-1,Math.min(1,value)))
      }
    }
    const data=new Uint8Array(pcm.buffer)
    let base64=''
    for(let i=0;i<data.length;i+=24576)base64+=btoa(String.fromCharCode(...data.subarray(i,i+24576)))
    return {base64,voices:Object.keys(audio.buffers).filter(key=>key.startsWith('detail:'))}
  }
  const audio=[]
  let n=0
  for(const [index,roll] of rolls.entries()){
    const initial=roll.frames[0]
    view.reset(initial.zone)
    audio.push(await mix(roll))
    // Clear the preceding audio pass's held recall before the visual pass.
    view.reset(initial.zone)
    for(let i=0;i<4;i++)view.frame(initial,initial.players[0],1/60,.4+i/60)
    for(const [i,s] of roll.frames.entries()){
      const p=s.players[0]
      for(const e of s.events){
        view.event(e,p.id)
        if(e.type==='shot'&&e.by===p.id)view.confirmShot(guns[e.weapon??e.gun],!!e.alt)
      }
      view.frame(s,p,1/fps,.5+i/fps)
      if(!preview||[5,17,23,34,43,59,67,79].includes(i)){
        for(const layer of layers)draw.drawImage(layer,0,0,1920,1080)
        label(index,roll,(i+1)/roll.frames.length)
        await window.saveFrame(n,canvas.toDataURL('image/jpeg',.95))
      }
      n++
    }
  }
  return audio
}

function wave(audio){
  const pcm=Buffer.concat(audio.map(({base64})=>Buffer.from(base64,'base64')))
  assert.equal(pcm.length,frameCount*rate/fps*4)
  const wav=Buffer.alloc(44)
  wav.write('RIFF');wav.writeUInt32LE(pcm.length+36,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22)
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28)
  wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34)
  wav.write('data',36);wav.writeUInt32LE(pcm.length,40)
  return Buffer.concat([wav,pcm])
}

const code=(await build({stdin:{resolveDir:process.cwd(),contents:`
  import {Renderer,warm} from './src/renderer.js'
  import {Sound} from './src/sound.js'
  import {guns} from './shared/rules.js'
  import {finishTextures} from './src/textures.js'
  window.client={Renderer,Sound,guns}
  window.ready=warm().then(finishTextures)`},write:false,bundle:true,target:'es2022'})).outputFiles[0].text
await mkdir(out,{recursive:true})
const previewDir=out+'/preview'
await mkdir(previewDir,{recursive:true})
const dir=preview?previewDir:await mkdtemp(out+'/frames-')
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--disable-background-networking','--disable-sync','--mute-audio','--enable-gpu','--enable-unsafe-swiftshader']})
try{
  const errors=[]
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin!=='http://localhost'||!pathname.startsWith('/rift/'))return route.abort()
    const file=pathname.slice(6)
    if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><canvas></canvas><canvas></canvas><script src="capture.js"></script>'})
    if(file==='capture.js')return route.fulfill({contentType:'text/javascript',body:code})
    if(/^(sky|stone|metal)(-start)?\.webp$|^(rifle|shell|rail|reload)\.wav$/.test(file))return route.fulfill({path:resolve('media',file)})
    return route.abort()
  })
  await page.addInitScript(()=>{let seed=1922;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646})
  await page.exposeFunction('saveFrame',async(n,jpeg)=>{
    const file='/'+String(n).padStart(4,'0')+'.jpg',bytes=Buffer.from(jpeg.split(',')[1],'base64')
    await writeFile(dir+file,bytes)
    if(!preview&&[5,23,111,139,204,226,301,337].includes(n))await writeFile(previewDir+file,bytes)
    if(n%30===0)console.log('Frame',n,'/',frameCount)
  })
  await page.goto('http://localhost/rift/')
  const audio=await page.evaluate(capture,{rolls,fps,rate,preview})
  assert.deepEqual(errors,[])
  for(const [i,{voices}] of audio.entries()){
    report[i].voices=voices
    console.log(rolls[i].name,voices.join(' '))
    assert.ok(voices.includes('detail:'+['spark','scatter','rail','return'][i]))
  }
  await writeFile(out+'/timeline.json',JSON.stringify(report,null,2))
  if(!preview){
    await writeFile(dir+'/audio.wav',wave(audio))
    execFileSync('swift',['tests/art-encode.swift',dir,out+'/auric-rift.mp4',String(fps)],{stdio:'inherit'})
  }
}finally{
  await browser.close()
  if(!preview)await rm(dir,{recursive:true,force:true})
}
