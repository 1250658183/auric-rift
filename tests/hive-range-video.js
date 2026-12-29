// Source build loaded wholly in memory on one offline, headless tab.
// WebGL frame and DOM HUD use the same server snapshot. No frame capture
// reads the desktop or the system clock to determine combat timing.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const source=`
import {Renderer,warm} from './src/renderer.js'
import {finishTextures} from './src/textures.js'
import {hud} from './src/hud.js'
import {decorate} from './src/icons.js'
decorate()
import {guns} from './shared/weapons.js'
import {Sound} from './src/sound.js'
// Use the existing game sound graph on a wholly offline audio clock, with
// the room event times driving it. No camera, speakers, microphone or music.
window.effects=async({events,count,fps})=>{
  const sound=new Sound({vol:.53,music:0},true)
  const native=window.AudioContext
  try{
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(2,count*48000/fps,48000)}
    }
    sound.start()
  }finally{window.AudioContext=native}
  await sound.load('rifle')
  if(!sound.buffers.rifle)throw Error('Missing gun body sample')
  const c=sound.ctx
  const pauses=events.map(({i})=>c.suspend(i/fps))
  const rendered=c.startRendering()
  for(const [k,{p,batch}] of events.entries()){
    await pauses[k]
    for(const e of batch){
      if(e.type==='shot'&&e.by===p.id)sound.fire(12,0,false,1,e.alt,{ammo:p.ammo[0],capacity:24})
      sound.event(e,p,e.by===p.id)
    }
    await c.resume()
  }
  const audio=await rendered
  const pcm=new Int16Array(2*audio.length)
  for(let ch=0;ch<2;ch++){
    const samples=audio.getChannelData(ch)
    for(let i=0;i<samples.length;i++)pcm[2*i+ch]=Math.round(Math.max(-1,Math.min(1,samples[i]))*32767)
  }
  const bytes=new Uint8Array(pcm.buffer)
  let data=''
  for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(data)
}
const el=id=>document.getElementById(id)
const opts={quality:'high',fov:66,shake:.4,cameraMotion:.6,adsTracers:true}
el('home').hidden=true
el('play').hidden=false
const view=new Renderer(el('scene'),el('overlay'),opts)
const context={opts,view,ping:0,controls:{locked:true}}
const names={stock:'原版',wire:'穿线',drill:'钻芯'}
const colors={stock:'#ffda88',wire:'#61ffd5',drill:'#ffad70'}
const banner=document.createElement('div')
banner.style.cssText='position:fixed;top:14px;left:50%;translate:-50% 0;min-width:340px;text-align:center;background:#07101feb;color:#f4eedc;padding:9px 19px 10px;line-height:1.5;font-size:14px;border-top:2px solid;pointer-events:none;font-variant-numeric:tabular-nums'
banner.innerHTML='<div style="font-weight:800;font-size:18px;letter-spacing:.04em"></div><div style="color:#e0ebf4"></div><div style="position:absolute;bottom:0;left:0;height:2px;opacity:.84"></div>'
document.body.append(banner)
const [title,stats,progress]=banner.children
window.ready=warm().then(()=>finishTextures())
window.begin=({scene,route,plan,miss})=>{
  view.reset(0)
  banner.style.borderColor=title.style.color=progress.style.backgroundColor=colors[route]
  title.textContent=(scene==='elite'?'单精英':'群怪走廊')+'　 /　 '+names[route]+'　 /　 '+(miss?'追击偏离':plan==='split'?'双靶各两针':'单靶四针')
}
window.tick=({s,stats:b,before},dt,end)=>{
  const p=s.players[0]
  for(const e of s.events){
    view.event(e,p.id)
    if(e.type==='shot'&&e.by===p.id)view.confirmShot(guns[12],!!e.alt)
  }
  context.state=s
  view.frame(s,p,dt,s.time,0)
  hud(context,p)
  const phase=before?(b.timeout?'针簇超时':b.broken?'已破簇':b.crossed?'触线 '+b.crossed+' 敌':'V 前 '+before.hosts+' 敌'):'上针中'
  stats.textContent=phase+'　耗弹 '+b.ammo+'　有效命中 '+b.hits+'　伤害 '+b.damage
  progress.style.width=(s.t/end*100)+'%'
  const button=document.querySelector('#gun .altCue')
  return {mode:button.dataset.mode,action:button.textContent,status:el('gun').firstElementChild.textContent,
    calls:view.renderer.info.render.calls,actors:view.actors.size}
}
`

export async function record(clips,{out,fps,preview}){
  const bundle=await build({bundle:true,stdin:{contents:source,resolveDir:process.cwd()},write:false})
  const html=readFileSync('src/index.html','utf8').replace(/<link rel="(modulepreload|preload)"[^>]*>/g,'').replace(/<script[^>]*src="game.js"><\/script>/,'')
  const executablePath=process.env.CHROME||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)
  const browser=await chromium.launch({headless:true,executablePath,args:[
    '--disable-background-networking','--enable-unsafe-swiftshader']})
  const errors=[]
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1)
      if(url.origin!=='http://127.0.0.1')return route.abort()
      if(!file)return route.fulfill({body:html,contentType:'text/html'})
      if(/^[\w-]+\.css$/.test(file))return route.fulfill({path:join('src',file),contentType:'text/css'})
      if(file==='rifle.wav')return route.fulfill({path:join('media',file),contentType:'audio/wav'})
      if(/^(metal|stone|sky|squad|title)(-start)?\.webp$/.test(file))return route.fulfill({path:join('media',file),contentType:'image/webp'})
      return route.fulfill({status:204})
    })
    await page.goto('http://127.0.0.1/')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    await page.evaluate(()=>window.ready)
    const count={corridor:0,elite:0}
    if(!preview)for(const scene of Object.keys(count)){
      const frames=clips.filter(c=>c.result.scene===scene).flatMap(c=>c.frames)
      const events=frames.flatMap(({s},i)=>s.events.length?[{i,batch:s.events,p:s.players[0]}]:[])
      const data=await page.evaluate(q=>window.effects(q),{events,count:frames.length,fps})
      const pcm=Buffer.from(data,'base64'),header=Buffer.alloc(44)
      assert.equal(pcm.length,frames.length*48000/fps*4)
      assert.ok(pcm.some(x=>x>0))
      header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8)
      header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22)
      header.writeUInt32LE(48000,24);header.writeUInt32LE(192000,28)
      header.writeUInt16LE(4,32);header.writeUInt16LE(16,34)
      header.write('data',36);header.writeUInt32LE(pcm.length,40)
      mkdirSync(join(out,scene),{recursive:true})
      writeFileSync(join(out,scene,'audio.wav'),Buffer.concat([header,pcm]))
    }
    for(const {result,frames} of clips){
      const {scene,route,before}=result
      const dir=join(out,scene)
      mkdirSync(dir,{recursive:true})
      await page.evaluate(r=>window.begin(r),result)
      const end=frames.at(-1).s.t
      for(const sample of frames){
        const t=sample.s.t
        if(preview&&![2,94,100,120,140,150,170].includes(t))continue
        assert.equal(sample.s.players[0].hive,route==='stock'?undefined:route)
        const cue=await page.evaluate(([sample,dt,end])=>window.tick(sample,dt,end),[sample,1/fps,end])
        assert.deepEqual(errors,[])
        assert.ok(cue.calls>0&&cue.actors>0)
        if(!preview){
          if(t===94){
            assert.equal(cue.mode,route==='stock'?undefined:before.mode)
            assert.ok(cue.action.includes({wire:'穿线',drill:'钻芯',swarm:'归巢'}[before.mode]))
          }
          if(t===120&&before.mode!=='swarm')assert.ok(cue.status.includes(before.mode==='wire'?'引敌过线':'射击针簇'))
        }
        const jpg=await page.screenshot({type:'jpeg',quality:93})
        if(!preview)writeFileSync(join(dir,String(count[scene]++).padStart(4,'0')+'.jpg'),jpg)
        if([94,120,150,170,210].includes(t))writeFileSync(join(out,scene+'-'+route+(result.miss?'-miss':'')+'-'+t+'.jpg'),jpg)
      }
      console.log(scene,route,preview?'preview':count[scene])
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
