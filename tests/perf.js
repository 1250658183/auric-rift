// Measure the published bundle, without importing any game internals.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
const quality=process.env.QUALITY||'auto'
const folder=process.env.OUT||'proof/bench'
const width=+(process.env.WIDTH||1920),height=+(process.env.HEIGHT||1080)
mkdirSync(folder,{recursive:true})
const b=await chromium.launch({channel:process.env.CHANNEL,args:['--enable-gpu','--no-proxy-server']})
try{
 const p=await b.newPage({viewport:{width,height}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 let start=0,net=0,peak=0,last=0,longest=0,states=0,combat=0,me,gapAt=0
 p.on('websocket',s=>s.on('framereceived',({payload})=>{
   const x=JSON.parse(payload)
   if(x.phase==='play'&&!x.wait){
     if(!start)start=performance.now()
     me=x.players[0]
     combat=x.time
     net+=Buffer.byteLength(payload);peak=Math.max(peak,x.mobs.length);states++
     if(last&&performance.now()-last>longest){longest=performance.now()-last;gapAt=x.t}
     last=performance.now()
   }
 }))
 await p.addInitScript(quality=>{
   localStorage.setItem('auric-profile-1',JSON.stringify({stats:true,quality}))
   window.timers=[];window.idleFrames=[]
   let last
   function update(time){
     if(!document.querySelector('#play')?.hidden&&document.querySelector('#curtain')?.hidden){
       if(last)window.timers.push(time-last)
       last=time
     }else if(!document.querySelector('#home')?.hidden)window.idleFrames.push(time)
     requestAnimationFrame(update)
   }
   requestAnimationFrame(update)
 },quality)
 const t=performance.now()
 try{await p.goto(base,{waitUntil:'domcontentloaded'})}
 catch(error){
   await p.waitForTimeout(800)
   console.error('Navigation diagnostic',b.version(),p.url(),await p.title(),(await p.locator('body').innerText()).slice(0,600))
   throw error
 }
 await p.locator('#host:enabled').waitFor({timeout:45000})
 const lobby=performance.now()
 if(process.env.BASELINE)await p.waitForTimeout(2100)
 await p.click('#solo')
 await p.waitForFunction(()=>!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden)
 await p.mouse.move(width*.5,height*.5)
 await p.mouse.down()
 await p.waitForTimeout(2900)
 await p.mouse.up()
 await p.keyboard.down('a');await p.waitForTimeout(420);await p.keyboard.up('a')
 await p.keyboard.press('2');await p.waitForTimeout(520)
 await p.mouse.down();await p.waitForTimeout(1410);await p.mouse.up()
 await p.keyboard.press('3');await p.waitForTimeout(800)
 await p.keyboard.press('Shift');await p.mouse.down()
 await p.waitForTimeout(1520)
 await p.mouse.up();await p.keyboard.press('f')
 await p.waitForTimeout(2020)
 await p.keyboard.press('1')
 await p.waitForTimeout(1280)
 const stats=await p.evaluate(()=>{
   const c=document.querySelector('#scene')
   const loaded=performance.getEntriesByType('resource')
   const a=window.timers.slice(2)
   const total=a.reduce((sum,b)=>sum+b,0)
   const sorted=a.slice().sort((a,b)=>a-b)
   const frameMs=i=>+sorted[Math.floor(sorted.length*i)]?.toFixed(1)
   const idle=window.idleFrames
   return {menuFPS:Math.round((idle.length-1)*1000/(idle.at(-1)-idle[0])),resourceKB:Math.round(loaded.reduce((a,b)=>a+b.transferSize,0)/1024),frames:a.length,avgFPS:+(1000*a.length/total).toFixed(1),
     ms50:frameMs(.5),ms95:frameMs(.95),ms99:frameMs(.99),over50ms:a.filter(t=>t>50).length,
     worstMS:+sorted.at(-1).toFixed(1),worstFrame:a.indexOf(sorted.at(-1))+2,
     canvas:[c.width,c.height],label:document.querySelector('#ping').textContent}
 })
 console.log(JSON.stringify({quality,width,height,menuMs:Math.round(lobby-t),readyMs:Math.round(start-t),...stats,
   uncompressedKbps:Math.round(8*net/Math.max(.01,combat)/1000),statesPerSec:+(states/combat).toFixed(1),maxGapMs:Math.round(longest),peakActors:peak,
   gapAt,shots:me?.shots,kills:me?.kills,duration:+combat.toFixed(1),errors}))
 await p.screenshot({path:folder+'/'+quality+'.jpg',quality:90})
 assert.deepEqual(errors,[])
 assert.ok(me?.shots&&peak>=3&&states>60&&stats.frames>0)
 await p.keyboard.press('Escape')
 if(await p.locator('#quit').count())await p.click('#quit')
}finally{await b.close()}
