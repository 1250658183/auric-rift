// node tests/detail-benchmark.mjs [--timeline|--smoke]
// Paired real-time replay. Keep other GPU jobs idle during the full test.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {cpus,totalmem,release} from 'node:os'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {giveOffers,claimOffer} from '../server/loot.js'
import {hiveReady} from '../shared/hive.js'
import {pilot} from './pilot.js'

const out='proof/detail-bench',smoke=process.argv.includes('--smoke')
const weapons=[12,1,2,0]
function record(n){
  const seed=67,run=new Run('ART',n===1,seed)
  for(let slot=0;slot<n;slot++)run.join('P'+slot,0,[slot===3?0:12,1,2])
  run.start(n===1?0:1)
  const packets=[],first=run.queue.join(' '),local=run.players[0]
  for(let t=0;t<1800;t++){
    // The loadout has three slots. Stage one unmodified rifle drop while
    // the local pilot holds the rail. Use the normal offer and pickup code.
    if(t>=285&&local.loadout[0]===12&&!local.air){
      const random=run.lootRand
      run.lootRand=()=>0
      const [offer]=giveOffers(run,local,'elite',local)
      run.lootRand=random
      assert.equal(offer.gun,0)
      assert.ok(claimOffer(run,local,offer.id,0))
    }
    const s=run.snapshot()
    if(t%3===0){
      packets.push(JSON.stringify(s));run.events=[]
      if(run.travel.length||s.phase!=='play')break
    }
    const inputs=new Map()
    for(const p of s.players){
      const c=pilot(s,p,t+1,true)
      c.skill=false
      c.gun=p.slot?p.slot%3:t<153?0:t<234?1:t<324?2:0
      if(c.fire&&p.loadout[p.gun]===12&&hiveReady(p,s.traces,run.map).pins>=3&&p.ammo[p.gun]>=2&&!p.reload){
        c.alt=true;c.fire=c.held=c.reload=false
      }
      // Hold fire during the rifle pickup in co-op to build a dense wave.
      if(n===4&&t<510&&(p.slot||t>=314))c.alt=c.fire=c.held=false
      inputs.set(p.id,c)
    }
    run.step(inputs)
  }
  const wire='['+packets.join(',')+']',states=JSON.parse(wire)
  const events=states.flatMap(s=>s.events)
  const own=events.filter(e=>e.by===local.id)
  const stats={n,seed,first,duration:states.at(-1).time,clear:!!run.travel.length,events:events.length,
    peak:Math.max(...states.map(s=>s.mobs.filter(m=>m.hp&&!m.post).length)),
    warnings:Math.max(...states.map(s=>s.hazards.length)),teamShots:run.players.map(p=>p.shots),
    selfHits:Object.fromEntries(weapons.map(id=>[id,own.filter(e=>e.type==='hit'&&e.weapon===id).length])),
    swarm:own.filter(e=>e.type==='bolt'&&e.mode==='swarm').length,
    sha256:createHash('sha256').update(wire).digest('hex')}
  console.log(stats)
  assert.ok(stats.clear&&stats.swarm&&stats.teamShots.every(Boolean)&&Object.values(stats.selfHits).every(Boolean))
  assert.ok(n===1||stats.peak>=12)
  return {wire,stats}
}

const tapes=[record(1),record(4)]
if(process.argv.includes('--timeline'))process.exit(0)

// One fresh page per run. Compile this callback with the client so each
// variant uses the real render path, including its own audio event routing.
async function play(tape,{Renderer,Sound,warm,finishTextures,guns,cap,Vector3,detailRigs}){
  const now=()=>performance.now(),raf=()=>new Promise(done=>requestAnimationFrame(done))
  let seed=82413
  Math.random=()=>((seed=seed*16807%2147483647)/2147483647)
  const opts={quality:'ultra',fov:74,shake:.72,cameraMotion:.72,hitstop:true,vol:.75,music:0,
    crosshairStyle:'cross',crosshairColor:'#edf6ec',crosshairDynamic:true,adsTracers:false}
  const first=tape[0],id=first.players[0].id,wait={...first,wait:true,events:[]}
  const start=now()
  const view=new Renderer(...document.querySelectorAll('canvas'),opts)
  const {renderer}=view,gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  if(!/Metal/.test(gpu)||/swiftshader/i.test(gpu))throw Error('Expected Apple Metal, got '+gpu)
  const sound=new Sound(opts,true)
  sound.feedback=view.feedback
  if(!!view.feedback!==detailRigs)throw Error('Mismatched rig and feedback paths')
  sound.start()
  view.reset(first.zone)
  const wav=['rifle','rail','shell','reload','roar']
  await Promise.all([warm(),...wav.map(name=>sound.load(name))])
  const textures=await finishTextures()
  if(!textures.every(Boolean)||!wav.every(k=>sound.buffers[k])||sound.ctx.state!=='running')throw Error('Incomplete assets')
  const ready=now()
  view.frame(wait,first.players[0],1/60,0)
  await raf()
  const painted=now()
  view.frame(wait,first.players[0],1/60,0)
  await raf()
  const prepared=now()
  const info=renderer.info,project=new Vector3(),intervals=[],submits=[]
  info.autoReset=false
  const actors={},visibleFrames={banner:0,kestrel:0}
  let epoch,previous,index=0,s,p,events=0,peakVisible=0,calls=0,triangles=0
  while(index<tape.length){
    await raf()
    const tick=now()
    epoch??=tick
    if(previous!==undefined)intervals.push(tick-previous)
    const time=(tick-epoch)/1000,dt=previous===undefined?1/60:Math.min(.1,(tick-previous)/1000)
    previous=tick
    while(index<tape.length&&tape[index].time<=time){
      s=tape[index++];p=s.players[0]
      view.push(s)
      for(const e of s.events){
        events++
        view.event(e,id)
        const own=e.by===id
        if(e.type==='formation')sound.formation(e,p,s.mobs)
        if(own&&e.type==='shot'){
          const weapon=e.weapon??e.gun
          sound.fire(weapon,0,false,1,!!e.alt,{hand:e.hand,ammo:p.ammo[e.gun],capacity:cap(p,e.gun)})
          view.confirmShot(guns[weapon],!!e.alt)
        }
        sound.event(e,p,own)
      }
    }
    info.reset()
    view.frame(s,p,dt,time)
    let visible=0,banner=false,kestrel=false
    for(const m of view.last.mobs){
      if(!m.hp||m.post)continue
      const focus=m.role==='banner'||m.role==='kestrel'
      if(focus)actors[m.role]??=view.actors.get(m.id)?.root
      project.set(m.x,m.y+.9,m.z).project(view.cam)
      if(Math.max(Math.abs(project.x),Math.abs(project.y),Math.abs(project.z))>1)continue
      visible++
      banner||=m.role==='banner';kestrel||=m.role==='kestrel'
    }
    visibleFrames.banner+=Number(banner);visibleFrames.kestrel+=Number(kestrel)
    peakVisible=Math.max(peakVisible,visible)
    triangles=Math.max(triangles,info.render.triangles)
    calls=Math.max(calls,info.render.calls)
    submits.push(now()-tick)
  }
  await raf()
  intervals.push(now()-previous)
  if(gl.isContextLost())throw Error('Lost context')
  await sound.ctx.close()
  // Read geometry after the final measured frame. Count each typed array
  // once per subject, excluding textures, shader storage and driver memory.
  const geometry={}
  for(const gun of [0,1,2,12])actors['gun'+gun]=view.arms.root.getObjectByName('gun'+gun)
  for(const [name,root] of Object.entries(actors)){
    const arrays=new Set()
    root.traverse(({geometry:g})=>{
      if(!g)return
      if(g.index)arrays.add(g.index.array)
      for(const attribute of Object.values(g.attributes))arrays.add(attribute.array)
    })
    geometry[name]=[...arrays].reduce((n,a)=>n+a.byteLength,0)
  }
  return {gpu,detailRigs,canvas:[gl.drawingBufferWidth,gl.drawingBufferHeight],samples:view.post.frame.samples,
    loadMs:ready-start,firstFrameMs:painted-start,preparedMs:prepared-start,firstCombatMs:submits[0],
    geometry,voices:Object.keys(sound.buffers).filter(k=>k.startsWith('detail:')).sort(),
    events,visibleFrames,peakVisible,triangles,calls,intervals,submits}
}

const settings={write:false,bundle:true,minify:true,target:'es2022',legalComments:'eof'}
const modules=`
  import {Renderer,warm} from './src/renderer.js'
  import {Sound} from './src/sound.js'
  import {finishTextures} from './src/textures.js'
  import {guns,cap} from './shared/rules.js'
  import {Vector3} from 'three'
  import {detailRigs} from './src/detail-rigs.js'
  window.sample=data=>(${play.toString()})(JSON.parse(data),{Renderer,Sound,warm,finishTextures,guns,cap,Vector3,detailRigs})`
const sources={},bytes={}
for(const key of ['A','D']){
  const define=key==='A'?{__ART_STUDY__:'true'}:{}
  const bundle=await build({...settings,define,stdin:{contents:modules,resolveDir:process.cwd()}})
  sources[key]=bundle.outputFiles[0].text
  const b=await build({...settings,define:{...define,__AURIC_BUILD_SHA__:'"development"'},
    entryPoints:{game:'src/main.js'},format:'esm',splitting:true,outdir:out,metafile:true})
  const initial=new Set([out+'/game.js'])
  for(const file of initial)for(const i of b.metafile.outputs[file].imports)if(i.kind==='import-statement')initial.add(i.path)
  const files=b.outputFiles.map(f=>({name:f.path.slice(process.cwd().length+1),gzip:gzipSync(f.contents).length}))
  const sum=files=>files.reduce((n,f)=>n+f.gzip,0)
  bytes[key]={entryGzip:sum(files.filter(f=>initial.has(f.name))),allChunksGzip:sum(files)}
}

function rank(values,f){
  return [...values].sort((a,b)=>a-b)[Math.ceil(f*values.length)-1]
}
const round=n=>+n.toFixed(3)
function metrics({intervals,submits,...result}){
  const frames=intervals.length,elapsed=intervals.reduce((n,v)=>n+v,0)
  return {...result,frames,elapsed,avgFPS:1000*frames/elapsed,p50:rank(intervals,.5),
    p95:rank(intervals,.95),p99:rank(intervals,.99),over50ms:intervals.filter(v=>v>50).length,
    worst:Math.max(...intervals),submitP95:rank(submits,.95),submitP99:rank(submits,.99)}
}

mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal',
  '--disable-background-networking','--autoplay-policy=no-user-gesture-required','--mute-audio']})
const report={
  machine:{cpu:cpus()[0].model,threads:cpus().length,ramGiB:totalmem()/2**30,kernel:release(),chrome:browser.version()},
  method:'A uses __ART_STUDY__=true, D uses production defaults. Same serialized 20 Hz single-view first encounter. 1080p ultra, 74° FOV, DPR 1, MSAA 4x, normal HUD, Sound with Chrome muted, no music. No network.',
  setup:'Seed 67. Same pilot input route for each pair. One staged unmodified rifle pickup. In co-op allies wait 8.5 seconds and the local player pauses fire during the exchange to let the wave build up.',
  timing:'New isolated context per run. OS and driver caches retained. First frame through the next rAF after first wait draw, prepared through the second. Excludes navigation, JS parsing and snapshot deserialization. Combat rAF intervals, no trimming, nearest rank. Submit includes CPU and queue backpressure. Visible counts projected live centres excluding posts, not occlusion.',
  bytes,scenarios:tapes.map(t=>t.stats),runs:[]
}
const save=()=>writeFileSync(out+'/'+(smoke?'smoke':'results')+'.json',
  JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v,2)+'\n')

async function measure(key,cycle,tape){
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  try{
    const errors=[]
    page.on('pageerror',err=>errors.push(String(err)))
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1)
      if(!file)return route.fulfill({contentType:'text/html',body:'<style>canvas{position:absolute;inset:0}</style><canvas></canvas><canvas></canvas>'})
      if(/^(metal|stone|sky)(-start)?\.webp$|^(rifle|rail|shell|reload|roar)\.wav$/.test(file))return route.fulfill({path:resolve('media',file)})
      return route.fulfill({status:204})
    })
    await page.goto('http://127.0.0.1/')
    await page.addScriptTag({content:sources[key]})
    const run=metrics(await page.evaluate(data=>window.sample(data),tape.wire))
    assert.deepEqual(errors,[])
    assert.deepEqual(run.canvas,[1920,1080])
    assert.equal(run.samples,4)
    assert.equal(run.events,tape.stats.events)
    assert.equal(run.detailRigs,key==='D')
    assert.equal(run.voices.length>0,key==='D')
    for(const name of ['banner','kestrel']){
      assert.ok(run.visibleFrames[name]>0,name+' never in frame')
      assert.ok(run.geometry[name]>0)
    }
    report.machine.gpu??=run.gpu
    assert.equal(run.gpu,report.machine.gpu)
    delete run.gpu
    const row={key,cycle,players:tape.stats.n,...run}
    console.log(cycle,key,'players',row.players,'FPS',round(row.avgFPS),'P95',round(row.p95),'P99',round(row.p99),'>50',row.over50ms)
    report.runs.push(row)
    save()
  }finally{await page.close()}
}

try{
  if(smoke){
    await measure('A',1,tapes[0])
    await measure('D',2,tapes[1])
  }else{
    for(let i=0;i<6;i++)for(const key of i%2?'DA':'AD')await measure(key,i+1,tapes[+(i===5)])
    report.comparison={}
    for(const key of ['A','D']){
      const runs=report.runs.filter(r=>r.key===key&&r.players===1)
      assert.equal(runs.length,5)
      report.comparison[key]=Object.fromEntries(['firstFrameMs','preparedMs','p95','p99','submitP95','submitP99','avgFPS'].map(name=>[name,rank(runs.map(r=>r[name]),.5)]))
      report.comparison[key].over50ms=runs.reduce((sum,r)=>sum+r.over50ms,0)
    }
    const {A,D}=report.comparison
    report.deltaP95=D.p95-A.p95
    report.investigate=report.deltaP95>2
    save()
    console.table(report.comparison)
  }
}finally{await browser.close()}
