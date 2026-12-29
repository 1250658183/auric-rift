// Run from the project root with node tests/art-benchmark.mjs [--smoke].
// Chrome/Metal required. No dev server, live audio, external URLs or writes to public/.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {cpus,arch,totalmem,release} from 'node:os'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {pilot} from './pilot.js'
import {hiveReady} from '../shared/hive.js'
function tape(n,seed){
 const run=new Run('ART',n===1,seed)
 for(let k=0;k<n;k++)run.join('P'+k,0,[12,1,2])
 run.start(n===1?0:1)
 const field=[],first=run.queue.join(' ')
 for(let t=0;t<60*30;t++){
   const s=run.snapshot()
   // Same JSON detach and event boundary as the 20 Hz game stream.
   if(t%3===0){
     field.push(JSON.stringify(s));run.events=[]
     if(run.travel.length||s.phase!=='play')break
   }
   const commands=new Map()
   for(const p of s.players){
     const c=pilot(s,p,t+1,true)
     c.gun=0;c.skill=false
     const plan=hiveReady(p,s.traces,run.map)
     if(c.fire&&plan.pins>=3&&p.ammo[0]>=2&&!p.reload){
       c.alt=true;c.fire=c.held=c.reload=false
     }
     // Allow the server to build a full wave before the other three open fire.
     if(n>1&&p.slot&&t<400)c.alt=c.fire=c.held=false
     commands.set(p.id,c)
   }
   run.step(commands)
 }
 const ss=field.map(f=>JSON.parse(f))
 const events=ss.flatMap(s=>s.events)
 const stats={n,seed,first,t:run.t,events:events.length,peak:Math.max(...ss.map(s=>s.mobs.filter(e=>!e.post&&e.hp).length)),
   shots:run.players[0].shots,teamShots:run.players.map(p=>p.shots),
   swarm:events.filter(e=>e.by===1&&e.mode==='swarm').length,
   hits:events.filter(e=>e.by===1&&e.type==='hit').length,
   flags:ss.filter(s=>s.mobs.some(e=>e.role==='banner')).length,
   warnings:Math.max(...ss.map(s=>s.hazards.length))}
 assert.ok(stats.teamShots.every(x=>x>0))
 assert.ok(run.travel.length&&stats.swarm&&stats.flags&&stats.hits)
 assert.ok(n===1||stats.peak>=12)
 stats.sha256=createHash('sha256').update(field.join('\n')).digest('hex')
 return {packets:JSON.stringify(ss),stats}
}

const dir='proof/art-bench',smoke=process.argv.includes('--smoke')
const variants=['A','B','C','D']
const raids=[tape(1,67),tape(4,67)]
const gzip=data=>gzipSync(data).length
const buildOptions={bundle:true,write:false,minify:true,target:'es2022',legalComments:'eof'}

// Rebuild the entry graph in memory so an older public/ cannot pass the budget.
async function entryBytes(){
 const b=await build({...buildOptions,entryPoints:{game:'src/main.js'},metafile:true,
   define:{__AURIC_BUILD_SHA__:'"development"'},splitting:true,chunkNames:'part-[hash]',format:'esm',outdir:dir})
 const outputs=b.metafile.outputs,initial=new Set([dir+'/game.js'])
 for(const name of initial){
   for(const i of outputs[name].imports)if(i.kind==='import-statement')initial.add(i.path)
 }
 const sizes=b.outputFiles.filter(f=>initial.has(f.path.slice(process.cwd().length+1)))
 assert.equal(sizes.length,initial.size)
 const bytes=sizes.reduce((n,f)=>n+gzip(f.contents),0)
 assert.ok(bytes<64000,'Initial gzip budget exceeded: '+bytes)
 return bytes
}

// Serialized for esbuild below. The fixture is decoded before timing starts.
async function play(tape,api){
 const {Renderer,Sound,warm,finishTextures,Vector3,guns,enhanceBanner,enhanceHive,Feedback,feedbackSound}=api
 const now=()=>performance.now(),raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 let seed=82413
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647)
 const opts={quality:'ultra',shake:.72,cameraMotion:.72,hitstop:true,fov:74,vol:.75,music:0,
   crosshairStyle:'cross',crosshairColor:'#edf6ec',crosshairDynamic:true,adsTracers:false}
 const t0=now()
 const view=new Renderer(document.getElementById('scene'),document.getElementById('ui'),opts)
 const renderer=view.renderer,info=renderer.info,gl=renderer.getContext()
 const ext=gl.getExtension('WEBGL_debug_renderer_info')
 const gpu=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
 if(!/Metal/i.test(gpu)||/swiftshader/i.test(gpu))throw Error('Expected Metal, received '+gpu)
 const sound=new Sound(opts,true)
 sound.start()
 const waves=['rifle','rail','shell','reload','roar']
 view.reset(0)
 await Promise.all([warm(),...waves.map(name=>sound.load(name))])
 const sheets=await finishTextures()
 if(sheets.some(x=>!x)||waves.some(x=>!sound.buffers[x])||sound.ctx?.state!=='running')throw Error('Incomplete graphics or audio')
 const fx=Feedback&&new Feedback(view),flags=new Map()
 const first=tape[0],id=first.players[0].id
 const loading={...first,wait:true,events:[]}
 const loaded=now()
 view.frame(loading,first.players[0],1/60,0)
 const drawn=now()
 const hive=enhanceHive?.(view.arms)
 const ready=now()
 await raf()
 const next=now()
 // Mirror the preparation barrier. Prime the actual Hive rig before control.
 hive?.update(first.players[0].ammo[0],24)
 view.frame(loading,first.players[0],1/60,0)
 const secondDraw=now()
 await raf()
 const variantReady=now()
 // Geometry-only working set for these two subjects. This excludes driver
 // allocations, uploaded texture compression and retained stock geometries.
 const attributes=root=>{
   const arrays=new Set()
   root.traverse(({geometry:g})=>{
     if(!g)return
     for(const a of Object.values(g.attributes))arrays.add(a.array)
     if(g.index)arrays.add(g.index.array)
   })
   return [...arrays].reduce((n,a)=>n+a.byteLength,0)
 }
 const rigs={hive:attributes(view.arms.root.getObjectByName('gun12'))}
 const frame=new Vector3(),intervals=[],submits=[]
 let flagBinds=0,flagBindMaxMs=0,visiblePlayers=0
 let index=0,previous,start,s,p,calls=0,triangles=0,visible=0,visibleFlags=0,bannerFrames=0
 let peakTextures=0,peakGeometries=0,peakPrograms=0,audioReplaced=0,events=0,slowest=null
 info.autoReset=false
 while(true){
   await raf()
   const tick=now()
   start??=tick
   if(previous!=null)intervals.push(tick-previous)
   const time=(tick-start)/1000,dt=previous==null?1/60:Math.min(.1,(tick-previous)/1000)
   previous=tick
   while(index<tape.length&&tape[index].time<=time){
     s=tape[index++];p=s.players[0]
     view.push(s)
     const clock=sound.ctx.currentTime
     for(const e of s.events){
       events++
       fx?.event(e,id,s,time)
       view.event(e,id)
       const own=e.by===id
       if(e.type==='formation')sound.formation(e,p,s.mobs)
       if(own&&e.type==='shot'){
         const gun=e.weapon??e.gun
         view.confirmShot(guns[gun],!!e.alt)
         sound.fire(gun,0,false,1,!!e.alt,{hand:e.hand,ammo:p.ammo[e.gun],capacity:24})
       }
       if(feedbackSound?.(sound.ctx,sound.master,e,id,clock))audioReplaced++
       else sound.event(e,p,own)
     }
   }
   info.reset()
   hive?.update(p.ammo[0],24)
   fx?.update(s,time,dt)
   view.frame(s,p,dt,time)
   const scene=view.last
   let seen=0,banners=0,peers=0
   for(const ally of scene.players){
     if(ally.id===p.id||!view.actors.get(ally.id)?.root.visible)continue
     frame.set(ally.x,ally.y+.9,ally.z).project(view.cam)
     if(Math.max(Math.abs(frame.x),Math.abs(frame.y),Math.abs(frame.z))<=1)peers++
   }
   visiblePlayers=Math.max(visiblePlayers,1+peers)
   for(const e of scene.mobs){
     const actor=view.actors.get(e.id)
     if(enhanceBanner&&actor&&e.role==='banner'&&!flags.has(e.id)){
       const bound=now()
       flags.set(e.id,enhanceBanner(actor))
       flagBinds++
       flagBindMaxMs=Math.max(flagBindMaxMs,now()-bound)
     }
     if(actor&&e.role==='banner'&&!rigs.banner)rigs.banner=attributes(actor.root)
     if(!e.hp||e.post)continue
     frame.set(e.x,e.y+.9,e.z).project(view.cam)
     if(Math.max(Math.abs(frame.x),Math.abs(frame.y),Math.abs(frame.z))<=1){
       seen++
       if(e.role==='banner')banners++
     }
   }
   for(const [key,flag] of flags)if(!view.actors.has(key)){flag.dispose();flags.delete(key)}
   visible=Math.max(visible,seen);visibleFlags=Math.max(visibleFlags,banners)
   if(banners)bannerFrames++
   calls=Math.max(calls,info.render.calls);triangles=Math.max(triangles,info.render.triangles)
   peakTextures=Math.max(peakTextures,info.memory.textures);peakGeometries=Math.max(peakGeometries,info.memory.geometries)
   peakPrograms=Math.max(peakPrograms,info.programs.length)
   const cpu=now()-tick
   submits.push(cpu)
   if(!slowest||cpu>slowest.ms)slowest={ms:cpu,t:s.t,mobs:scene.mobs.length,banners,triangles:info.render.triangles}
   if(index===tape.length)break
 }
 await raf()
 intervals.push(now()-previous)
 if(gl.isContextLost())throw Error('Lost WebGL context')
 const canvas=[gl.drawingBufferWidth,gl.drawingBufferHeight]
 const samples=view.post.frame.samples
 fx?.clear();fx?.dispose();hive?.dispose()
 for(const f of flags.values())f.dispose()
 await sound.ctx.close()
 return {gpu,canvas,samples,loadMs:loaded-t0,firstDrawMs:drawn-loaded,firstFrameMs:next-t0,
   hiveBindMs:ready-drawn,secondDrawMs:secondDraw-next,firstVariantFrameMs:variantReady-t0,
   rigs,flagBinds,flagBindMaxMs,visiblePlayers,
   firstCombatSubmitMs:submits[0],events,audioReplaced,calls,triangles,peakTextures,peakGeometries,peakPrograms,
   visible,visibleFlags,bannerFrames,slowest,intervals,submits}
}

async function bundle(key){
 const spec=key==='B'||key==='D',fx=key==='C'||key==='D'
 const contents=`
 import {Renderer,warm} from './src/renderer.js'
 import {finishTextures} from './src/textures.js'
 import {Sound} from './src/sound.js'
 import {guns} from './shared/rules.js'
 import {Vector3} from 'three'
 ${spec?"import {enhanceHive,enhanceBanner} from './tests/art-rigs.js'":''}
 ${fx?"import {Feedback,feedbackSound} from './tests/art-feedback.js'":''}
 window.sample=data=>(${play.toString()})(JSON.parse(data),{
   Renderer,Sound,warm,finishTextures,guns,Vector3,
   ${spec?'enhanceHive,enhanceBanner,':''}
   ${fx?'Feedback,feedbackSound':''}
 })`
 const b=await build({...buildOptions,define:{__ART_STUDY__:'true'},stdin:{contents,resolveDir:process.cwd()}})
 return b.outputFiles[0]
}

const round=n=>+n.toFixed(3)
function percentile(values,f){
 const sorted=[...values].sort((a,b)=>a-b)
 return round(sorted[Math.ceil(f*sorted.length)-1])
}
function summary({intervals,submits,...data}){
 const elapsed=intervals.reduce((sum,item)=>sum+item,0)
 return {...data,frames:intervals.length,elapsed,avgFPS:intervals.length*1000/elapsed,
   p50:percentile(intervals,.5),p95:percentile(intervals,.95),p99:percentile(intervals,.99),
   over50ms:intervals.filter(x=>x>50).length,worst:Math.max(...intervals),
   submitP95:percentile(submits,.95),submitP99:percentile(submits,.99)}
}
const sources={}
const initialGzip=await entryBytes()
for(const key of variants)sources[key]=await bundle(key)
const bytes=Object.fromEntries(variants.map(k=>{
 const body=sources[k].contents,base=sources.A.contents
 return [k,{raw:body.length,rawDelta:body.length-base.length,gzip:gzip(body),gzipDelta:gzip(body)-gzip(base)}]
}))
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal',
 '--disable-background-networking','--autoplay-policy=no-user-gesture-required','--mute-audio']})
const report={
 method:'One viewpoint. Fixed Run.step inputs, original 20 Hz JSON/event order replayed in real time through Renderer, Sound and HUD. No sockets or navigation.',
 cache:'One Chrome process. Fresh isolated page/context/WebGL per run, no HTTP cache. Local assets predecoded before first draw. Shared driver and OS caches not cleared.',
 measures:'ms. FirstFrame from renderer creation through first subsequent rAF after wait draw. FirstVariantFrame through second wait draw with equipped geometry. Excludes navigation, JS parse and tape decoding. Intervals measured at actual rAF callback entry including final draw, no trimmed frames. Nearest rank. Submit includes WebGL queue backpressure, not GPU time. Visible means projected live torso centres excluding posts, no occlusion test.',
 bytesNote:'Fresh production static module graph gzip, development SHA. Separate minified study harness deltas include all enabled rig, sound and visual code, no new media. Rigs count unique active geometry array bytes for equipped Hive and first Banner, excluding original detached buffers, textures and driver allocations.',
 quality:'ultra, DPR 1, MSAA, 74 degree FOV, normal HUD, effects audio graph with Chrome muted, music off',
 machine:{cpu:cpus()[0].model,threads:cpus().length,ramGiB:totalmem()/2**30,arch:arch(),kernel:release(),chrome:browser.version()},
 initialGzip,bytes,scenarios:raids.map(r=>r.stats),runs:[]
}
const save=()=>writeFileSync(dir+'/'+(smoke?'smoke':'results')+'.json',JSON.stringify(report,(_,v)=>typeof v==='number'?round(v):v,2)+'\n')
async function sample(key,cycle){
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
 try{
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
   await page.route('**/*',route=>{
     const file=new URL(route.request().url()).pathname.slice(1)
     if(!file)return route.fulfill({contentType:'text/html',body:'<style>canvas{position:absolute;inset:0}</style><canvas id="scene"></canvas><canvas id="ui"></canvas>'})
     if(/^(metal|stone|sky)(-start)?\.webp$|^(rifle|rail|shell|reload|roar)\.wav$/.test(file))return route.fulfill({path:resolve('media',file)})
     return route.fulfill({status:204})
   })
   await page.goto('http://127.0.0.1/')
   await page.addScriptTag({content:sources[key].text})
   const {stats,packets}=raids[cycle===6?1:0]
   const result=await page.evaluate(data=>window.sample(data),packets)
   assert.deepEqual(errors,[])
   assert.deepEqual(result.canvas,[1920,1080])
   assert.ok(result.visibleFlags&&result.bannerFrames>5&&result.events>0)
   assert.ok(result.rigs.hive>0&&result.rigs.banner>0)
   assert.equal(result.samples,4)
   if(!report.bytes[key].rigs)report.bytes[key].rigs=result.rigs
   delete result.rigs
   assert.equal(result.audioReplaced>0,key==='C'||key==='D')
   assert.equal(result.flagBinds>0,key==='B'||key==='D')
   assert.equal(result.events,stats.events)
   const row={key,cycle,players:stats.n,...summary(result)}
   console.log(cycle,key,'fps',round(row.avgFPS),'P95',row.p95,'P99',row.p99,'>50',row.over50ms,'flags',row.bannerFrames)
   return row
 }finally{await page.close()}
}

try{
 const orders=smoke?['D']:['ABDC','BCAD','CDBA','DACB','DCBA','ACBD']
 for(const [index,order] of orders.entries())for(const key of order){
   const row=await sample(key,index+1)
   if(!report.machine.gpu)report.machine.gpu=row.gpu
   assert.equal(row.gpu,report.machine.gpu)
   delete row.gpu
   report.runs.push(row)
   save()
 }
 if(!smoke){
   report.comparison={}
   for(const key of variants){
     const runs=report.runs.filter(r=>r.players===1&&r.key===key)
     assert.equal(runs.length,5)
     const med=k=>percentile(runs.map(r=>r[k]),.5)
     const p95=med('p95'),delta=p95-(report.comparison.A?.p95??p95)
     report.comparison[key]={p95,p99:med('p99'),delta,investigate:delta>2,firstVariantFrameMs:med('firstVariantFrameMs'),
       firstFrameMs:med('firstFrameMs'),over50ms:runs.reduce((a,r)=>a+r.over50ms,0)}
   }
   console.table(report.comparison)
   save()
 }
}finally{await browser.close()}
