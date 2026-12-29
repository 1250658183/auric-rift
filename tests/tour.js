// Local only. Exercise the full rendering loop with three independent peers.
// Inject simulated control inputs into a transient build in an isolated tab.
// No special server commands or code in the production bundle.
import {chromium} from 'playwright-core'
import {WebSocket} from 'ws'
import {build} from 'esbuild'
import {readFileSync,mkdirSync,writeFileSync,appendFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {PROTOCOL} from '../shared/rules.js'
import {preferred} from './pilot.js'
import {campPilot,atCamp} from './camp-pilot.js'
import {withPass,withHunt} from './trail-pilot.js'
const hunt=process.env.HUNT||'',pilot=withPass(process.env.PASS,withHunt(hunt))

const base='http://127.0.0.1:'+(+process.env.PORT||18430)+'/rift/'
const out=process.env.OUT||'proof/tour',quality=process.env.QUALITY||'ultra'
const width=+process.env.WIDTH||1920,height=+process.env.HEIGHT||1080
const players=+process.env.PARTY||4,shots=!!process.env.STILLS
const duration=+process.env.SECONDS_TO_TEST||0
const launchControl=process.env.FLIGHT_CONTROL,mobile=launchControl==='touch'||!!process.env.TOUCH
const source=readFileSync('src/main.js','utf8')
const entry=source.replace(/new Game\(\)\s*$/, `
import {preferred} from '../tests/pilot.js'
import {campPilot,atCamp} from '../tests/camp-pilot.js'
import {withPass,withHunt,chooseTrail} from '../tests/trail-pilot.js'
import {warmNavigation} from '../server/nav.js'
import {maps} from '../shared/maps.js'
import {RADIUS,dist as watchDistance} from '../shared/rules.js'
// The real browser client doesn't navigate for the player. Build the test
// pilot's route graphs before sampling the renderer, keeping every frame.
if(!${!!process.env.COLD_PILOT})for(const map of maps)warmNavigation(map,[RADIUS])
const huntRoute=${JSON.stringify(hunt)},pilot=withPass(${JSON.stringify(process.env.PASS||'')},withHunt(huntRoute))
const app=window.app=new Game()
const stall=window.stall={queued:0,updates:0,effects:0,shots:0,held:0,draws:0}
if(window.stallMs){
  // Simulate ordered delivery after one TCP stall. This is exclusively
  // downstream, so the server continues receiving real input packets.
  const sock=app.ws,read=sock.onmessage
  let queue,done=false
  const release=()=>{
    done=true
    stall.held=+(performance.now()-stall.start).toFixed(1)
    stall.warned=!document.querySelector('#delayed')?.hidden
    stall.queued=queue.length
    stall.target=JSON.parse(queue.at(-1).data).t
    const before=performance.now()
    for(const message of queue)read(message)
    stall.flushMs=+(performance.now()-before).toFixed(2)
    stall.after=app.state.t
    const tick=()=>{
      stall.draws++
      if(app.state?.t>=stall.target||stall.draws>=4){
        stall.first=app.state?.t
        stall.cleared=document.querySelector('#delayed')?.hidden
        stall.rAF=+(performance.now()-before).toFixed(2)
        stall.peak=app.arrivals.peak
        stall.pending=app.pending.length
        stall.recovered=true
      }else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  sock.onmessage=ev=>{
    const s=JSON.parse(ev.data)
    if(s.type==='state'&&!done&&s.phase==='play'&&!s.wait&&s.t>150){
      if(!queue){
        stall.start=performance.now()
        queue=[]
        const event=app.view.event.bind(app.view)
        app.view.event=(e,id)=>{
          if(done&&!stall.recovered){
            stall.effects++
            if(e.type==='shot')stall.shots++
          }
          event(e,id)
        }
        setTimeout(release,window.stallMs)
      }
      queue.push(ev)
    }else read(ev)
  }
}
if(window.jitter){
  // Delay both directions independently, keep every frame and preserve order.
  function delay(fn,phase){
    let n=0,queue=[]
    const flush=()=>{
      while(queue.length&&performance.now()+.23>=queue[0].t)fn(queue.shift().v)
      if(queue.length)setTimeout(flush,Math.max(1,queue[0].t-performance.now()))
    }
    return v=>{
      n++
      const lag=108+39*(Math.sin(1.41*n+phase)+Math.cos(.58*n+phase))
      const t=Math.max(queue.at(-1)?.t||0,performance.now()+lag)
      queue.push({v,t})
      if(queue.length===1)setTimeout(flush,lag)
    }
  }
  const sock=app.ws,send=sock.send.bind(sock)
  sock.send=delay(v=>{if(sock.readyState===1)send(v)},4)
  sock.onmessage=delay(sock.onmessage,9)
}
const physical=app.controls.command.bind(app.controls)
app.controls.command=n=>{
  const camp=app.state.phase==='forge'
  const c=camp?campPilot(app.state,app.me,n):pilot(app.state,app.me,n,false)
  if(!camp&&window.jumpTest&&app.state.group===2&&app.state.travel.length===1&&
    (c.jump||window.onDisc)&&!app.me.flight&&padAt(app.me,maps[app.state.zone])){
    window.onDisc=true
    const press=physical(n)
    c.f=c.r=0;c.jump=!!press.jump
    if(c.jump)window.jumpTest=false
  }
  app.yaw=c.yaw;app.pitch=c.pitch;app.gun=c.gun
  return c
}
import {captureCombat} from '../tests/combat-capture.js'
const capture=${!!process.env.COMBAT_VIDEO}?captureCombat(app,${width},${height}):null
const render=app.frame.bind(app)
let prior=0,stage
const measurements=window.measurements={}
const flights=window.flights=[]
const hunts=window.hunts=[]
const accept=app.update.bind(app)
app.update=s=>{
  if(stall.queued&&!stall.recovered)stall.updates++
  const before=app.me,previous=app.state
  accept(s)
  if(s.phase!=='play'||s.wait)return
  const p=app.me,m=s.players.find(q=>q.id===app.id)
  if(huntRoute&&s.travel?.length===2){
    let entry=hunts.at(-1)
    const t=chooseTrail(maps[s.zone],huntRoute)
    if(!entry||entry.zone!==s.zone){
      entry={zone:s.zone,route:t.name,site:t.site,rank:m.rank,start:s.t,events:0}
      hunts.push(entry)
    }
    entry.events+=s.events.filter(e=>e.type==='hunt').length
    if(s.hunt&&!entry.rang){
      entry.rang=s.t;entry.found=s.hunt.site;entry.rank=m.rank;entry.leader=s.hunt.leader
      entry.kind=s.mobs.find(e=>e.id===s.hunt.leader)?.kind
    }
    if(s.hunt&&m.rank>entry.rank&&s.events.some(e=>e.type==='loot'&&e.kind==='core'&&e.mob===entry.leader))entry.loot=s.t
  }
  if(huntRoute==='watch'&&hunts.length){
    const h=hunts.at(-1)
    const start=s.events.find(e=>e.type==='wave'&&e.index===2&&e.by)
    if(!h.rang&&s.travel.length===2&&p.ads&&p.gun===2&&watchDistance(p,chooseTrail(maps[s.zone],huntRoute))<2)h.ready=s.t
    if(start){
      const sentry=previous.mobs.find(q=>q.post===start.site),by=s.players.find(q=>q.id===start.by)
      h.events++;h.rang=s.t;h.found=start.site;h.shooter=start.by
      h.range=sentry?+watchDistance(by,sentry).toFixed(2):0
      h.critical=s.events.find(q=>q.type==='hit'&&q.mob===sentry?.id&&q.by===start.by)?.crit
    }
  }
  if(!m?.flight)return
  let data=flights.at(-1)
  if(!data||data.zone!==s.zone||data.to!==m.flight||data.last+8<s.t){
    data={zone:s.zone,to:m.flight,first:s.t,peak:0,frames:0,corrections:[],maxGap:0,offset:0,ping:app.ping}
    flights.push(data)
  }
  data.peak=Math.max(data.peak,m.y);data.last=s.t
  if(before?.flight&&p.flight)data.corrections.push(+Math.hypot(before.x-p.x,before.y-p.y,before.z-p.z).toFixed(4))
}
const trace=window.timeline=[]
const sweep=window.sweep={warn:0,live:0,maxMs:0,peakDisruption:0,prompts:0,draw:0}
const passes=window.passes={present:0,bank:0,feather:0,peak:0,maxMs:0,warnings:0}
const lenses=window.lenses={present:0,locked:0,peak:0,maxMs:0,draw:0,nan:0}
const ranges=window.ranges={zones:[],ticks:0,exposed:0,exposedFrames:0,maxMs:0,replies:0,hidden:0,errors:0}
if(window.inspectFrames){
  // Attribute major frame stalls to the asset or command that preceded them.
  function watch(host,name,limit=5){
    const original=host[name]
    host[name]=function(...args){
      const begin=performance.now(),ret=original.apply(this,args)
      const ms=performance.now()-begin
      if(ms>limit&&trace.length<256)trace.push([name,+begin.toFixed(1),+ms.toFixed(1),app.state?.t,args.at(-1)?.currentSrc?.split('/').at(-1)])
      return ret
    }
  }
  for(const key of ['compileShader','linkProgram','getProgramParameter','getActiveUniform','useProgram','texImage2D','texSubImage2D','drawElements','drawArrays','drawElementsInstanced','bufferData','finish','flush','readPixels','getUniformLocation'])watch(WebGL2RenderingContext.prototype,key)
  const init=app.init.bind(app)
  app.init=engine=>{
    const ok=init(engine),v=app.view
    for(const [obj,key,limit] of [[v,'frame',11],[v,'makeActor',2],[v,'reset',12],[v.post,'draw',6],[v.arms,'update',5],[v.fx,'draw',5],[v.ui,'draw',5],[v.renderer,'render',7],[app,'predict',4],[app,'update',7]])watch(obj,key,limit)
    return ok
  }
}
app.frame=now=>{
  const s=app.state
  const active=s?.phase==='play'&&!s.wait&&!s.paused&&!app.menu.mode
  const begin=performance.now()
  if(active)app.view.renderer.info.reset()
  render(now)
  if(capture&&active)capture()
  if(active){
    const tag=s.zone+'-'+(s.site===4?'boss':'field')
    if(!measurements[tag])measurements[tag]={gaps:[],cpu:[],slow:[],peakActors:0,peakCalls:0,peakTriangles:0,peakTextures:0,peakGeometry:0}
    const m=measurements[tag],info=app.view.renderer.info
    info.autoReset=false
    if(prior&&stage===tag){
      const gap=now-prior
      const guard=s.mobs.find(e=>e.post===4)
      if(guard){
        if(!ranges.zones.includes(s.zone))ranges.zones.push(s.zone)
        ranges.ticks++
        ranges.maxMs=Math.max(ranges.maxMs,+gap.toFixed(1))
        if(guard.exposed){
          ranges.exposed++
          if(app.view.ui.warning?.includes('首领警觉')||app.view.ui.warning?.includes('队友暴露'))ranges.exposedFrames++
        }else if(guard.watch>0)ranges.hidden++
        if(!Number.isFinite(guard.watch)||guard.watch<0||guard.watch>1)ranges.errors++
      }
      if(s.hazards.some(q=>q.reply))ranges.replies++
      const birds=s.mobs.filter(e=>e.kind==='hawk'&&e.hp)
      if(birds.length)passes.present++
      if(birds.some(e=>e.phase==='strike'))passes.bank++
      const embers=s.hazards.filter(e=>e.type==='feather').length
      if(s.zone===3&&s.site===4){
        const active=app.view.fx.lenses.filter(q=>q.visible)
        if(s.hazards.some(q=>q.type==='prism'))lenses.present++
        if(active.length){
          lenses.draw++
          lenses.peak=Math.max(lenses.peak,active.length)
          lenses.maxMs=Math.max(lenses.maxMs,+gap.toFixed(1))
          if(active.some(m=>m.material.uniforms.alarm.value))lenses.locked++
          if(active.some(m=>!Number.isFinite(m.material.uniforms.charge.value)||!m.matrixWorld.elements.every(Number.isFinite)))lenses.nan++
        }
      }
      if(embers){
        passes.feather++
        passes.peak=Math.max(passes.peak,embers)
        passes.maxMs=Math.max(passes.maxMs,+gap.toFixed(1))
      }
      if(app.view.ui.warning?.includes('掠火'))passes.warnings++
      if(s.zone===2&&s.site===4){
        const forge=s.hazards.find(a=>a.type==='wheel')
        if(forge){
          sweep[forge.span-forge.life<forge.wait?'warn':'live']++
          sweep.maxMs=Math.max(sweep.maxMs,Math.round(gap*100)/100)
          sweep.peakDisruption=Math.max(sweep.peakDisruption,s.mobs.find(a=>a.id===forge.owner)?.disruption||0)
          if(app.view.ui.warning?.includes('起跳'))sweep.prompts++
          if(app.view.fx.wheel.visible)sweep.draw++
        }
      }
      const f=flights.at(-1)
      if(app.me.flight&&f?.zone===s.zone){
        f.frames++;f.maxGap=Math.max(f.maxGap,+gap.toFixed(1))
        f.offset=Math.max(f.offset,+app.view.offset.length().toFixed(4))
      }
      if(gap>40&&window.inspectFrames)trace.push(['gap',+prior.toFixed(1),+gap.toFixed(1),s.t,m.gaps.length])
      m.gaps.push(Math.round(gap*100)/100)
      m.cpu.push(Math.round((performance.now()-begin)*100)/100)
      if(gap>49)m.slow.push([+s.time.toFixed(2),+gap.toFixed(1),s.group,s.mobs.length,s.mobs.filter(e=>e.phase==='wind').map(e=>e.action)])
    }
    m.peakCalls=Math.max(m.peakCalls,info.render.calls)
    m.peakTriangles=Math.max(m.peakTriangles,info.render.triangles)
    m.peakTextures=Math.max(m.peakTextures,info.memory.textures)
    m.peakGeometry=Math.max(m.peakGeometry,info.memory.geometries)
    m.peakActors=Math.max(m.peakActors,s.mobs.length)
    prior=now;stage=tag
  }else prior=0
}
window.inspectParty=()=>{
  const s=app.state
  if(!s)return {}
  let camp
  if(s.phase==='forge'){
    const p=s.players.find(q=>q.id===app.id),menu=app.menu
    const reached=atCamp(s,p)&&atCamp(s,app.me)
    camp={site:s.site,reached,x:p.x,z:p.z,party:s.players.map(q=>[q.slot,atCamp(s,q),q.choice,q.campReady])}
    if(reached&&app.active()&&!p.campReady)camp.action=p.choice===null?'open':'ready'
    if(reached&&menu.mode==='forge'&&!menu.choosing&&p.choice===null){
      camp.action='pick'
      if(menu.nextStep)camp.route=!!document.querySelector('[data-route="1"]')
      else if(!menu.risk)camp.index=p.options.indexOf(preferred(p))
    }
  }
  return {state:s.phase,ready:s.wait,peers:s.players.length,zone:s.zone,time:s.time,group:s.group,camp,
    fps:app.view?.post.fps??0,revives:s.revives,sky:s.mobs.some(e=>e.phase==='wind'&&e.action==='eclipse'),
    damage:s.players.map(q=>q.damage),weapons:app.me.runes,kills:app.me.kills,
    trip:huntRoute?{record:hunts.at(-1),x:Math.round(app.me.x),z:Math.round(app.me.z),hint:document.querySelector('#hint').textContent,rank:app.me.rank}:undefined}
}
`)
assert.notEqual(entry,source)
mkdirSync(out,{recursive:true})
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd()+'/src'},bundle:true,minify:true,
  write:false,target:'es2022',format:'esm'})
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',args:['--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal','--disable-software-rasterizer']:[]),'--no-proxy-server',
  ...(process.env.COLD?['--disable-gpu-shader-disk-cache']:[])]})
const errors=[],peers=[]
function connect(code,i){
  const ws=new WebSocket(base.replace('http:','ws:')+'stream')
  const q={ws,n:0}
  peers.push(q)
  const send=q.send=m=>{if(ws.readyState===1)ws.send(JSON.stringify(m))}
  ws.on('open',()=>send({type:'join',version:PROTOCOL,name:['','青藤','雾松','星河'][i],hero:i%3,code}))
  ws.on('error',e=>errors.push(e.message))
  ws.on('message',raw=>{
    const s=JSON.parse(raw)
    if(s.type==='problem')errors.push(s.message)
    if(s.type==='welcome')q.id=s.id
    if(s.type!=='state')return
    const me=q.me=s.players.find(p=>p.id===q.id)
    q.s=s
    if(s.wait&&!me.ready)send({type:'ready',epoch:s.epoch})
    if(s.phase==='forge'&&!s.wait&&!s.paused&&atCamp(s,me)){
      const draft={run:s.run,epoch:s.epoch,rev:me.offerRev}
      if(me.choice===null)send({type:'choice',...draft,stay:true,route:1,n:preferred(me)??-1})
      else if(!me.campReady)send({type:'campReady',...draft,ready:true})
    }
  })
}
function drive(){
  for(const q of peers){
    const {s,me,send}=q
    if(!me?.hp||s.wait||s.paused)continue
    if(s.phase==='forge'){
      if(!atCamp(s,me))send({type:'commands',epoch:s.epoch,kit:me.kit,cmd:[campPilot(s,me,++q.n),campPilot(s,me,++q.n)]})
      continue
    }
    if(s.phase!=='play')continue
    // Allow the browser to reach the first pad before the other clients
    // enter the next outpost. This only affects the explicit input test.
    if(launchControl&&s.zone===0&&s.group===2&&s.travel?.length===1&&!s.players[0].flight)continue
    send({type:'commands',epoch:s.epoch,kit:me.kit,cmd:[pilot(s,me,++q.n),pilot(s,me,++q.n)]})
  }
}
let timer
try{
  const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,recordVideo:process.env.RECORD?{dir:out,size:{width,height}}:undefined})
  const camps=[]
  p.on('websocket',ws=>ws.on('framesent',({payload})=>{
    const m=JSON.parse(payload)
    if(m.type==='choice'||m.type==='campReady')camps.push(m)
  }))
  if(process.env.COMBAT_VIDEO){
    writeFileSync(out+'/combat.webm','')
    await p.exposeFunction('saveChunk',data=>appendFileSync(out+'/combat.webm',Buffer.from(data,'base64')))
  }
  if(launchControl)await p.addInitScript(()=>window.jumpTest=true)
  if(process.env.JITTER)await p.addInitScript(()=>window.jitter=true)
  if(process.env.STALL_MS)await p.addInitScript(ms=>window.stallMs=ms,+process.env.STALL_MS)
  if(process.env.PROFILE)await p.addInitScript(()=>window.inspectFrames=true)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,450))})
  await p.addInitScript(o=>localStorage.setItem('auric-profile-1',JSON.stringify(o)),{name:'如风',quality,stats:true,mute:false,music:0,hard:!!process.env.HARD})
  await p.route(base+'game.js',route=>route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text}))
  if(process.env.LOCAL_UI){
    await p.route(base,route=>route.fulfill({contentType:'text/html',path:'src/index.html'}))
    await p.route(base+'game.css',route=>route.fulfill({contentType:'text/css',path:'src/game.css'}))
  }
  await p.goto(base)
  await p.click('#host')
  const code=await p.locator('#roomCode').textContent()
  for(let j=1;j<players;j++)connect(code,j)
  await p.waitForFunction(n=>app.state?.players.length===n,players)
  await p.click('#start')
  timer=setInterval(drive,1000/30)
  let last='',when=0,got=false,result,pressed=false
  let campStart=0,readySent=false
  const press=selector=>mobile?p.tap(selector):p.click(selector)
  let previous=''
  const images=new Set()
  const end=Date.now()+13*60000
  while(Date.now()<end){
    const r=await p.evaluate(()=>inspectParty())
    assert.deepEqual(errors,[])
    if(!r.state){await wait(200);continue}
    if(r.camp){
      // Combat time is frozen in camp. Report navigation failures promptly
      // rather than silently waiting out the overall expedition test.
      campStart||=Date.now()
      assert.ok(Date.now()-campStart<60000,'Camp stalled '+JSON.stringify(r.camp))
      if(r.camp.action==='open'){
        if(mobile)await press('#campNav [data-camp="blessing"]')
        else await p.keyboard.press('KeyH')
      }else if(r.camp.action==='pick'){
        if(r.camp.index>=0)await press('[data-choice="'+r.camp.index+'"]')
        if(r.camp.route)await press('[data-route="1"]')
        await press('#pick')
      }else if(r.camp.action==='ready'&&!readySent){
        if(mobile)await press('#campReady')
        else await p.keyboard.press('KeyP')
        readySent=true
      }
    }else{
      campStart=0;readySent=false
    }
    if(r.trip?.record){
      const {record:q,hint}=r.trip
      const stage=hunt==='watch'?(q.rang?'pull':q.ready?'scope':hint.includes('哨兵')?'outlook':'trail'):
        q.loot?'loot':q.rang?'hunt':hint.includes('钟心')?'bell':'trail'
      const logKey=stage+Math.floor(r.time/3)
      if(previous!==logKey){console.log(r.time.toFixed(1),stage,JSON.stringify(r.trip));previous=logKey}
      if(!images.has(stage)){
        await p.screenshot({path:out+'/'+stage+'.jpg',quality:93})
        images.add(stage)
      }
    }
    if(launchControl&&!pressed&&await p.evaluate(()=>!!window.onDisc)){
      await p.waitForFunction(()=>document.querySelector('#hint').textContent.includes('飞往'),null,{timeout:2500})
      await p.screenshot({path:out+'/disc.jpg',quality:92})
      if(mobile)await p.locator('[data-key=jump]').tap()
      else{
        await p.keyboard.down('Tab');await p.waitForTimeout(100)
        await p.screenshot({path:out+'/map.jpg',quality:92})
        await p.keyboard.up('Tab')
        await p.keyboard.press('Space')
      }
      await p.waitForFunction(()=>flights.length>0,null,{timeout:2500})
      pressed=true
      await p.waitForTimeout(1040)
      await p.screenshot({path:out+'/flight.jpg',quality:92})
      console.log('Launched with',launchControl)
    }
    const key=r.state+'/'+r.zone+'/'+r.group
    if(last!==key){
      console.log(key,'t',+r.time.toFixed(1),'fps',r.fps,'kills',r.kills,'revives',r.revives)
      last=key;when=r.time;got=false
    }
    if(shots&&r.state==='play'&&(r.time-when>3.2||r.sky)&&!got){
      await p.screenshot({path:out+'/actual-'+r.zone+'-'+r.group+'.jpg',quality:92})
      got=true
    }
    if(['won','lost'].includes(r.state)){result=r;break}
    if(duration&&r.time>duration){result=r;break}
    await wait(240)
  }
  if(process.env.COMBAT_VIDEO)await p.evaluate(()=>saveCombat())
  const data=await p.evaluate(()=>measurements)
  const summary={}
  for(const [tag,m] of Object.entries(data)){
    const {gaps:g,cpu,slow,...rest}=m
    const times=g.slice().sort((a,b)=>a-b)
    const percentile=(arr,q)=>arr[Math.floor(q*arr.length)]
    summary[tag]={frames:g.length,fps:+(g.length*1000/g.reduce((a,b)=>a+b,0)).toFixed(1),
      p95:percentile(times,.95),p99:percentile(times,.99),worst:times.at(-1),cpu95:percentile(cpu.slice().sort((a,b)=>a-b),.95),slow:slow.length,...rest}
  }
  const crossings=await p.evaluate(()=>flights)
  const hunts=await p.evaluate(()=>window.hunts)
  const sweep=await p.evaluate(()=>window.sweep)
  console.log('Furnace',sweep)
  const passes=await p.evaluate(()=>window.passes)
  console.log('Flight',passes)
  const lenses=await p.evaluate(()=>window.lenses)
  console.log('Mirrors',lenses)
  assert.equal(lenses.nan,0)
  if(lenses.present>2)assert.ok(lenses.draw>0)
  const ranges=await p.evaluate(()=>window.ranges)
  console.log('Ranges',ranges)
  assert.equal(ranges.errors,0)
  if(!duration&&process.env.PASS&&result?.state==='won'){
    assert.equal(ranges.zones.length,4)
    assert.ok(ranges.exposedFrames>0)
  }
  const device=await p.evaluate(()=>{
    const gl=app.view.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
    return {gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
  })
  const report={device,quality,width,height,players,shots,result,summary,errors,crossings,hunts,sweep,passes,lenses,ranges}
  if(process.env.STALL_MS){
    const s=report.stall=await p.evaluate(()=>window.stall)
    console.log('Stall',JSON.stringify(s))
    assert.ok(s.recovered&&s.queued>=4&&s.first>=s.target)
    if(s.held>610)assert.ok(s.warned&&s.cleared)
    if(s.held>310)assert.equal(s.updates,1)
  }
  writeFileSync(out+'/tour.json',JSON.stringify(report,null,2)+'\n')
  writeFileSync(out+'/frames.json',JSON.stringify(data))
  if(process.env.PROFILE){
    const trace=await p.evaluate(()=>timeline)
    writeFileSync(out+'/timeline.json',JSON.stringify(trace))
    console.log(trace.filter(a=>a[3]>0))
  }
  console.table(summary)
  console.log('End',result)
  if(duration){
    if(hunt){
      const h=hunts[0]
      assert.ok(h?.rang&&h.found===h.site&&h.events===1)
      if(hunt==='watch')assert.ok(h.range>22&&h.critical!==undefined)
      else assert.ok(h.loot>h.rang)
      assert.ok(result.group>=2)
    }
    if(launchControl)assert.ok(pressed&&crossings[0]?.frames>80)
    assert.ok(result.time>=duration&&result.damage[0]>0)
    await p.evaluate(()=>app.leave())
  }else{
    if(result)await p.screenshot({path:out+'/end.jpg',quality:92})
    assert.equal(result?.state,'won')
    // Four field camps and three guardian camps. Every claim must have its
    // own readiness confirmation after the server acknowledges the reward.
    assert.equal(camps.length,14)
    for(let i=0;i<camps.length;i+=2){
      const {type,run,epoch,rev,stay}=camps[i]
      assert.equal(type,'choice')
      assert.equal(stay,true)
      assert.deepEqual(camps[i+1],{type:'campReady',run,epoch,rev,ready:true})
    }
    assert.equal(Object.keys(summary).length,8)
    assert.ok(result.damage.every(n=>n>0))
    assert.equal(result.weapons.toString(2).split('1').length-1,3)
    await p.click('#exit');await p.locator('#home').waitFor()
  }
}finally{
  clearInterval(timer)
  for(const q of peers){q.send({type:'leave'});q.ws.close()}
  await browser.close()
}
