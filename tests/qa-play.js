// Local only. Temporarily instrument the client in memory to inspect reconciliation.
// In headless Chrome the real Pointer Lock API is usually unavailable. Pass
// --mock-lock to model a successful asynchronous acquisition before a server reply.
// From auric with the local server running, e.g.
//   node tests/qa-play.js --look
//   node tests/qa-play.js --mock-lock --partner
//   node tests/qa-play.js --team --jitter --skip-forge
// --partner joins a second player and waits 650 ms to confirm the blessing.
// --team hosts alone. --jitter delays upstream commands only, preserving order.
// --shell uses Playwright's bundled Headless Shell instead of installed Chrome.
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { strict as assert } from 'node:assert'
import { WebSocket } from 'ws'
import { PROTOCOL } from '../shared/rules.js'
import { atCamp, campPilot } from './camp-pilot.js'

const base = 'http://127.0.0.1:'+(Number(process.env.PORT)||18430)+'/rift/'
const mockLock = process.argv.includes('--mock-lock')
const pair = process.argv.includes('--partner')
const team = pair || process.argv.includes('--team')
const jitter = process.argv.includes('--jitter')
const src = await readFile('src/main.js', 'utf8')
const entry = src.replace(/new Game\(\)\s*$/, `
  import { pilot } from '../tests/pilot.js'
  import { atCamp, campPilot } from '../tests/camp-pilot.js'
  const qaGame = window.__qa = new Game()
  window.__atCamp = () => {
    const s=qaGame.state
    return s?.phase==='forge' && atCamp(s,s.players.find(p=>p.id===qaGame.id)) && atCamp(s,qaGame.me)
  }
  const command = qaGame.controls.command.bind(qaGame.controls)
  qaGame.controls.command = n => {
    if (!window.__pilot) return command(n)
    const c = qaGame.state.phase==='forge' ? campPilot(qaGame.state,qaGame.me,n) :
      pilot(qaGame.view.last || qaGame.state, qaGame.me, n, true)
    qaGame.yaw = c.yaw; qaGame.pitch = c.pitch; qaGame.gun = c.gun
    return c
  }
`)
assert.ok(src!==entry,'Cannot instrument src/main.js because its entry point changed')
const bundle = await build({ stdin:{contents:entry,resolveDir:process.cwd()+'/src'},format:'esm',target:'es2022',bundle:true,write:false })
const browser=await chromium.launch({channel:process.argv.includes('--shell')?undefined:'chrome',headless:true,args:['--enable-gpu','--no-proxy-server']})
let partner,partnerReady=false
try {
  const p=await browser.newPage({viewport:{width:960,height:600}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  await p.route(base+'game.js', route=>route.fulfill({body:bundle.outputFiles[0].text,contentType:'text/javascript'}))
  await p.addInitScript(({mockLock,jitter})=>{
    localStorage.setItem('auric-profile-1',JSON.stringify({quality:'low',mute:true}))
    window.__events=[]
    document.addEventListener('pointerlockchange',()=>__events.push([window.__qa?.menu.mode,!!document.pointerLockElement]))
    if(mockLock){
      let element=null
      Object.defineProperty(document,'pointerLockElement',{get(){return element}})
      Element.prototype.requestPointerLock=function(){
        return Promise.resolve().then(()=>{element=this;document.dispatchEvent(new Event('pointerlockchange'))})
      }
      document.exitPointerLock=()=>queueMicrotask(()=>{element=null;document.dispatchEvent(new Event('pointerlockchange'))})
    }
    if(jitter){
      const native=WebSocket.prototype.send, queue=[]
      let next=0,count=0
      function transmit(){
        while(queue.length && queue[0].next<=performance.now()+.2){
          const {socket,msg}=queue.shift()
          if(socket.readyState===1)native.call(socket,msg)
        }
        if(queue.length)setTimeout(transmit,Math.max(1,queue[0].next-performance.now()))
      }
      WebSocket.prototype.send=function(msg){
        if(JSON.parse(msg).type!=='commands')return native.call(this,msg)
        const now=performance.now()
        // Simulate head-of-line blocking without reordering packets.
        next=Math.max(next,now+42+(++count%24===0?99:Math.sin(count*1.618)*16))
        queue.push({next,socket:this,msg})
        if(queue.length===1)transmit()
      }
    }
  },{mockLock,jitter})
  await p.goto(base)
  await p.waitForFunction(()=>window.__qa?.online)
  if(team){
    await p.click('#host')
    if(pair){
      const code=await p.locator('#roomCode').innerText()
      partner=new WebSocket(base.replace('http:', 'ws:')+'stream')
      const send=m=>{if(partner.readyState===1)partner.send(JSON.stringify(m))}
      partner.on('open',()=>send({type:'join',name:'本地队友',code,hero:1,version:PROTOCOL}))
      let id,n=0,pickAt,picked=false
      partner.on('error',e=>errors.push(e.message))
      partner.on('message',raw=>{
        const s=JSON.parse(raw)
        if(s.type==='welcome')id=s.id
        if(s.type==='problem')errors.push(s.message)
        if(s.type!=='state')return
        const me=s.players.find(q=>q.id===id)
        if(s.wait&&!me.ready)send({type:'ready',epoch:s.epoch})
        if(s.phase!=='forge'||s.wait||!me.hp)return
        if(!atCamp(s,me)){
          // Camp snapshots arrive every four simulation steps.
          send({type:'commands',epoch:s.epoch,kit:me.kit,cmd:Array.from({length:4},()=>campPilot(s,me,++n))})
          return
        }
        const draft={run:s.run,epoch:s.epoch,rev:me.offerRev}
        if(!picked&&me.choice===null&&s.players.some(q=>q.id!==id&&q.choice!==null)){
          pickAt??=performance.now()+650
          if(performance.now()<pickAt)return
          send({type:'choice',...draft,stay:true,n:me.options[1],route:1})
          picked=true
        }else if(picked&&me.choice!==null&&!me.campReady&&!partnerReady){
          send({type:'campReady',...draft,ready:true})
          partnerReady=true
        }
      })
      await p.waitForFunction(()=>__qa.state?.players.length===2)
    }
    await p.click('#start')
  }
  else await p.click('#solo')
  await p.waitForFunction(()=>!!__qa.active())
  if(process.argv.includes('--look')){
    await p.waitForTimeout(220)
    const initial=await p.evaluate(()=>({locked:__qa.controls.locked,failed:__qa.controls.failed,yaw:__qa.yaw,pitch:__qa.pitch}))
    await p.mouse.move(480,300)
    if(!initial.locked)await p.mouse.down({button:'right'})
    await p.mouse.move(633,256,{steps:5})
    await p.waitForTimeout(240)
    const ads=await p.evaluate(()=>({yaw:__qa.yaw,pitch:__qa.pitch,ads:__qa.me.ads,ack:__qa.state.players[0].yaw}))
    if(!initial.locked)await p.mouse.up({button:'right'})
    await p.mouse.move(715,206,{steps:3})
    const released=await p.evaluate(()=>({yaw:__qa.yaw,pitch:__qa.pitch,drag:__qa.controls.drag}))
    console.log('Look',{initial,ads,released})
    assert.ok(initial.locked || initial.failed,'either native pointer lock or drag fallback is active')
    assert.ok(Math.abs(ads.yaw-initial.yaw)>.02&&Math.abs(ads.pitch-initial.pitch)>.015)
    if(!initial.locked){
      assert.ok(ads.ads)
      assert.equal(released.drag,false)
      assert.equal(released.yaw,ads.yaw)
    }
  }
  await p.evaluate(()=>{
    const game=__qa, v=game.view, render=v.frame.bind(v)
    window.__frames=[]; window.__corrections=[];window.__cmds=[];window.__ack=[]
    window.__aimDelay=[];window.__predictedShots=[];window.__serverShots=[]
    window.__sounds=[]
    const fire=game.audio.fire.bind(game.audio)
    game.audio.fire=(g,pan,other)=>{
      if(!other)__sounds.push([game.sequence,g])
      fire(g,pan,other)
    }
    const predict=game.predict.bind(game),stamp=new Map()
    game.predict=(c,replay)=>{
      const prev=game.me.shots
      predict(c,replay)
      if(!replay&&c.fire){
        stamp.set(c.n,performance.now())
        if(game.me.shots>prev)__predictedShots.push(c.n)
      }
    }
    const cmd=game.controls.command.bind(game.controls)
    game.controls.command=n=>{
      const c=cmd(n)
      if(!window.__pilot)__cmds.push(c)
      return c
    }
    const update=game.update.bind(game)
    game.update=s=>{
      update(s)
      const me=s.players.find(x=>x.id===game.id)
      if(!window.__pilot&&me)__ack.push([s.t,me.ack,me.shots])
      for(const e of s.events)if(e.by===game.id&&e.type==='shot'&&stamp.has(e.n)){
        __serverShots.push(e.n)
        __aimDelay.push(Math.round(performance.now()-stamp.get(e.n)))
      }
    }
    const rec=v.reconcile.bind(v)
    v.reconcile=(b,a)=>{
      if(!window.__pilot)__corrections.push(Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y))
      rec(b,a)
    }
    v.frame=(s,me,dt,t)=>{
      render(s,me,dt,t)
      if(!window.__pilot)__frames.push({t,dt,n:game.sequence,x:me.x,z:me.z,gun:me.gun,swap:me.swap,reload:me.reload,
        fire:me.shots,pending:game.pending.length,camX:v.cam.position.x,tick:v.aimTick})
    }
  })
  await p.waitForTimeout(700)
  await p.keyboard.down('d')
  await p.mouse.down()
  await p.waitForTimeout(670)
  await p.keyboard.up('d')
  await p.mouse.up()
  await p.keyboard.press('r')
  await p.waitForTimeout(220)
  await p.keyboard.press('2')
  await p.waitForTimeout(320)
  await p.mouse.click(480,300)
  await p.waitForTimeout(240)
  await p.keyboard.press('1')
  await p.waitForTimeout(500)
  const tracking=await p.evaluate(()=>{
    const max=(a)=>+Math.max(...a).toFixed(4)
    const frames=__frames, moving=frames.filter(f=>f.x>.3&&f.x<3.8).slice(0,30)
    const diffs=moving.slice(1).map((f,i)=>+(f.camX-moving[i].camX).toFixed(3))
    const align=frames.slice(1).filter((f,i)=>f.n===frames[i].n)
    window.__pilot=true
    const lost=__ack.reduce((sum,[t,n],i,a)=>i?sum+Math.max(0,n-a[i-1][1]-(t-a[i-1][0])):0,0)
    return {samples:frames.length,diffs,framesWithoutInput:align.length,correctionsOver5cm:__corrections.filter(x=>x>.05).length,
      commandCount:__cmds.length,rightCount:__cmds.filter(c=>c.r===1).length,authoritativeShots:__ack.at(-1)?.[2],lostAtLeast:lost,
      shotAckMs:__aimDelay,predictions:__predictedShots,confirmed:__serverShots,ping:__qa.ping,
      sounds:__sounds,
      maxCorrection:max(__corrections),maxPending:max(frames.map(f=>f.pending)),reload:frames.some(f=>f.reload),
      switched:frames.some(f=>f.gun===1&&!f.swap),last:frames.at(-1),ammo:__qa.me.ammo,events:__events,failed:__qa.controls.failed}
  })
  console.log('Running', {mockLock,team,jitter},tracking)
  assert.ok(tracking.rightCount>0&&tracking.last.x>.25,'rightward movement')
  assert.ok(tracking.authoritativeShots>0,'server confirmed fire')
  assert.ok(tracking.reload&&tracking.switched&&tracking.last.gun===0,'reload, cancel with shotgun, swap back')
  if(!process.argv.includes('--skip-forge')){
    await p.waitForFunction(()=>window.__atCamp(),undefined,{timeout:75000})
    await p.evaluate(()=>window.__pilot=false)
    await p.keyboard.press('h')
    await p.waitForFunction(()=>__qa.menu.mode==='forge')
    for(const key of ['2','1','3']){
      await p.keyboard.press(key)
      assert.equal(await p.evaluate(()=>__qa.menu.chosen),Number(key)-1)
    }
    const choice=await p.evaluate(()=>__qa.me.options[__qa.menu.chosen])
    await p.keyboard.press('Enter')
    if(await p.evaluate(()=>__qa.menu.risk&&!__qa.menu.choosing))await p.keyboard.press('Enter')
    await p.waitForSelector('#campReady:enabled')
    assert.ok(await p.evaluate(choice=>window.__atCamp()&&__qa.me.choice===choice&&
      !__qa.me.campReady&&!!__qa.active(),choice))
    if(mockLock)assert.ok(await p.evaluate(()=>__qa.controls.locked),'claim returns to mouse look')
    await p.keyboard.press('p')
    await p.waitForFunction(()=>__qa.state.phase==='play'&&!!__qa.active(),undefined,{timeout:30000})
    if(pair)assert.ok(partnerReady&&await p.evaluate(()=>__qa.state.players.filter(p=>p.online).length===2),
      'departure requires a confirmed partner choice and both seats online')
    const before=await p.evaluate(()=>({locked:__qa.controls.locked,gun:__qa.gun,shots:__qa.me.shots,yaw:__qa.yaw}))
    await p.mouse.move(630,275)
    await p.mouse.down()
    await p.waitForTimeout(700)
    await p.mouse.up()
    await p.keyboard.press('2')
    await p.waitForTimeout(280)
    const after=await p.evaluate(choice=>({locked:__qa.controls.locked,gun:__qa.me.gun,shots:__qa.me.shots,yaw:__qa.yaw,
      choice,learned:__qa.me.mods[choice],events:__events,failed:__qa.controls.failed}),choice)
    console.log('Forge', {before,after})
    assert.equal(after.learned,1)
    assert.equal(after.gun,1)
    if(mockLock){
      if(!team)assert.ok(before.locked,'solo departure recaptures pointer lock')
      assert.ok(after.locked,'the first shot after departure captures pointer lock')
    }
    assert.ok(after.shots>before.shots,'first action after forge must fire without extra click')
  }
  assert.deepEqual(errors,[])
} finally {
  if(partner?.readyState===1){partner.send('{"type":"leave"}');partner.close()}
  for(const c of browser.contexts())for(const p of c.pages())await p.evaluate(()=>window.__qa?.leave()).catch(()=>{})
  await browser.close()
}
