// From auric: OUT=proof/expedition node tests/reel.js
// FFMPEG=/path/to/ffmpeg FILM=1 FPS=30 node tests/reel.js
// Local QA only. Does not inject any hooks into the deployed client.
import {chromium} from 'playwright-core'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {simulate,chapters} from './sequence.js'
import {ringCue} from '../src/dodge.js'

const output=process.env.OUT||'proof/expedition'
const width=Number(process.env.W)||1280,height=Number(process.env.H)||720,fps=Number(process.env.FPS)||30
const movie=!!process.env.FILM
const names=process.env.VIEWS?.split(',')
const shots=chapters.filter(q=>!names||names.includes(q.id))
assert.ok(shots.length)
mkdirSync(output,{recursive:true})
const source=`
import {Renderer,warm} from './src/renderer.js'
import {finishTextures} from './src/textures.js'
import {hud,show,$} from './src/hud.js'
import {decorate} from './src/icons.js'
import {Sound} from './src/sound.js'
const config={fov:74,quality:'ultra',shake:.72,mute:false,vol:.75,music:.32,map:${!!process.env.CHART}}
document.getElementById('home').hidden=true
document.getElementById('play').hidden=false
decorate()
const g={opts:config,controls:{locked:true,failed:false}}
window.ready=warm().then(finishTextures).then(()=>{
  g.view=new Renderer($('scene'),$('overlay'),config)
  return document.fonts.ready
})
let frame=0,view
window.cut=zone=>{
  view=g.view
  view.reset(zone)
  frame=0
}
window.render=(s,step)=>{
  const [p]=s.players
  g.me=p;g.id=p.id;g.state=s
  for(const event of s.events){
    view.event(event,p.id)
    if(event.type==='shot'&&event.by===p.id)view.predict(p)
  }
  const dt=1/${fps}
  view.frame(s,p,dt,s.time)
  if(step)hud(g,p)
  if(!frame++)return view.renderer.getContext().getError()
}
window.mix=async ({events,count})=>{
  // Render the same samples and synthesized effects against a fixed clock.
  const hz=44100,c=new OfflineAudioContext(2,Math.ceil(count*hz/${fps}),hz)
  const audio=new Sound(config)
  audio.ctx=c;audio.master=c.createGain();audio.master.gain.value=config.vol
  const limiter=c.createDynamicsCompressor()
  limiter.threshold.value=-13;limiter.knee.value=13;limiter.ratio.value=5
  audio.master.connect(limiter);limiter.connect(c.destination)
  audio.noise=c.createBuffer(1,hz*.8,hz)
  const noise=audio.noise.getChannelData(0)
  for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1
  await Promise.all(['rifle','shell','rail','roar','reload','wind','score'].map(async name=>{
    const res=await fetch(name+(name==='score'||name==='wind'?'.mp3':'.wav'))
    audio.buffers[name]=await c.decodeAudioData(await res.arrayBuffer())
  }))
  for(const [name,gain] of [['wind',.137],['score',.248]]){
    const n=c.createBufferSource(),g=c.createGain()
    n.buffer=audio.buffers[name];n.loop=true
    n.connect(g).connect(limiter)
    g.gain.setValueAtTime(0,0)
    g.gain.linearRampToValueAtTime(gain,.42)
    g.gain.setValueAtTime(gain,count/${fps}-1.1)
    g.gain.linearRampToValueAtTime(0,count/${fps})
    n.start()
  }
  for(const [t,e,p] of events){
    audio.at=t
    if(e.type==='shot'&&e.by===p.id)audio.fire(e.gun)
    else if(e.type==='launch'&&e.by===p.id)audio.action('launch')
    else if(e.type==='touchdown')audio.action('land')
    else if(e.type==='dash'&&e.id===p.id)audio.action('dash')
    else if(e.type==='reload')audio.action('reload')
    else if(e.type==='vault')audio.action('vault')
    else audio.event(e,p,e.by===p.id)
  }
  const a=await c.startRendering()
  const l=a.getChannelData(0),r=a.getChannelData(1)
  const pcm=new Int16Array(a.length*2)
  for(let i=0;i<a.length;i++){
    const fade=Math.min(1,(a.length-i)/13000)
    pcm[2*i]=Math.round(Math.max(-1,Math.min(1,l[i]*fade))*32767)
    pcm[2*i+1]=Math.round(Math.max(-1,Math.min(1,r[i]*fade))*32767)
  }
  const bytes=new Uint8Array(pcm.buffer)
  let data=''
  for(let i=0;i<bytes.length;i+=24576)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
  return data
}`
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',target:'es2022',
  plugins:[{name:'offline-clock',setup(b){
    b.onLoad({filter:/src\/sound\.js$/},a=>({contents:readFileSync(a.path,'utf8').replace(/(?:this\.ctx|c)\.currentTime/g,'this.at'),loader:'js'}))
  }}]})
const b=await chromium.launch({args:['--enable-gpu','--no-proxy-server','--disable-background-timer-throttling']})
const errors=[]
let encoder,finish
try{
  const p=await b.newPage({viewport:{width,height}})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,500));errors.push(m.text())}})
  await p.route('**/*',r=>{
    const url=new URL(r.request().url()),file=url.pathname.slice(1)
    if(!file)return r.fulfill({path:'src/index.html'})
    if(file==='game.js')return r.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text})
    if(file==='game.css'||file==='mark.svg')return r.fulfill({path:'src/'+file})
    if(/^[a-z]+(?:-start)?\.(?:webp|mp3|wav)$/.test(file))return r.fulfill({path:'media/'+file})
    return r.fulfill({status:204})
  })
  await p.goto('http://127.0.0.1:18433/')
  await p.evaluate(()=>window.ready)
  assert.deepEqual(errors,[])
  let count=0
  const events=[]
  const ffmpeg=process.env.FFMPEG||'ffmpeg'
  const file=join(output,'gameplay.mp4'),music=join(output,'mix.pcm')
  if(movie){
    const names={entry:'曜门古道 · 伏击',fork:'选择进攻路线',flight:'风跃台 · 空中射击',fang:'赤獠 · 跃过震波',
      vista:'鸣沙断层 · 分岔',spring:'镜湖滩 · 风泉补给',salvo:'铁砧脊 · 截击追踪弹',overpass:'月冠岭 · 先射胸核',
      hunt:'赤帆高地 · 猎钟响起',low:'落英溪 · 迎战刃卫',outlook:'炉顶矿道 · 俯瞰据点',
      sidestep:'西风集市 · 横移避开狙线',watch:'烈火工坊 · 弱点截击',
      wheel:'熔锋 · 跳过焚轮',quench:'熔锋 · 击破面甲',
      prism:'追日镜 · 锁定后横移',rescue:'击碎队友的追日镜',
      hawk:'绯翎隼 · 躲过三击',falcon:'绯翎隼 · 击破额晶',
      lagoon:'碧水花庭 · 高架水道',wingmates:'四人飞越花庭',tide:'蜃后 · 击落追魂星',cutoff:'拦截金弹 · 反向冲刺',forge:'暮砂锻炉',
      lance:'逐光鳐 · 避开狙线',hammer:'熔锋 · 裂地光阵',eclipse:'日蚀神庭',shelter:'蚀日裁决 · 柱后遮蔽',
      sunbreak:'射击胸核打断裁决',party:'组队决战'}
    const sections=[';FFMETADATA1','title=鎏沙裂境 · 游戏引擎演示','comment=实机引擎与战斗模拟。起始位置和操作由脚本安排。']
    for(const ch of shots){
      const start=count
      let reload=false,evading=false,flying=false
      for(const state of simulate(ch,fps)){
        const p=state.players[0]
        if(flying&&!p.flight)events.push([count/fps,{type:'touchdown'},p])
        flying=p.flight
        for(const e of state.events)events.push([count/fps,e,p])
        const stage=ringCue(state,p)?.stage
        const react=stage==='jump'||stage==='dash'
        if(!evading&&react)events.push([count/fps,{type:'vault'},p])
        evading=react
        if(!reload&&p.reload)events.push([count/fps,{type:'reload'},p])
        reload=!!p.reload
        count++
      }
      sections.push('[CHAPTER]','TIMEBASE=1/'+fps,'START='+start,'END='+count,'title='+names[ch.id])
    }
    const metadata=join(output,'chapters.txt')
    writeFileSync(metadata,sections.join('\n')+'\n')
    const pcm=await p.evaluate(q=>window.mix(q),{events,count})
    writeFileSync(music,Buffer.from(pcm,'base64'))
    encoder=spawn(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','-',
      '-f','s16le','-ar','44100','-ac','2','-i',music,'-f','ffmetadata','-i',metadata,'-map_metadata','2','-map_chapters','2',
      '-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p',
      '-af','volume=-3dB','-c:a','aac','-b:a','192k','-movflags','+faststart','-shortest',file],{stdio:['pipe','ignore','inherit']})
    finish=once(encoder,'close')
    console.log('Audio rendered',count,'frames, events',events.length)
  }
  const cdp=await p.context().newCDPSession(p)
  let elapsed=0
  for(const ch of shots){
    const frames=simulate(ch,fps)
    await p.evaluate(z=>window.cut(z),ch.zone)
    const stills=ch.still.map(t=>Math.round(t*fps))
    for(const [i,s] of frames.entries()){
      const take=stills.indexOf(i)
      if(!movie&&take<0&&i%4!==0)continue
      const gl=await p.evaluate(({s,step})=>window.render(s,step),{s,step:movie||take>=0||i%8===0})
      if(gl)throw Error('WebGL error '+gl)
      if(movie||take!==-1){
        const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:95,fromSurface:true,captureBeyondViewport:false})
        const bytes=Buffer.from(data,'base64')
        if(take>=0)writeFileSync(join(output,ch.id+'-'+take+'.jpg'),bytes)
        if(movie&&!encoder.stdin.write(bytes))await once(encoder.stdin,'drain')
      }
      if(errors.length)throw Error(errors[0])
    }
    elapsed+=frames.length
    const {hp,hits,shots}=frames.at(-1).players[0]
    console.log(ch.id,elapsed,hp,hits,shots)
    assert.ok(hp>0)
  }
  if(movie){
    encoder.stdin.end()
    const [status]=await finish
    assert.equal(status,0)
    console.log(file,elapsed/fps)
  }
  assert.deepEqual(errors,[])
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await b.close()
}
