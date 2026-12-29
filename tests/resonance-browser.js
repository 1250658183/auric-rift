// Two real Chromium clients on an ephemeral loopback port. Use an existing
// build. OUT optionally captures each step, including the live reload cue.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {grantCoins} from '../server/loot.js'
import {lootTuning,smithPrice} from '../shared/loot.js'
import {guns} from '../shared/weapons.js'

const host='127.0.0.1'
if(process.argv[2]==='fixture'){
  // Set up the first camp only. Never inject a link, an order or ammunition.
  const step=Run.prototype.step
  Run.prototype.step=function(inputs){
    if(this.phase==='play'&&this.online.length===2&&this.t===45&&!this.fixture){
      this.fixture=true
      this.enemies=[];this.queue=[];this.site=1;this.group=2;this.visited=3
      for(const p of this.players){
        for(const slot of [0,1])p.gear[slot].rarity=2
        grantCoins(p,80)
      }
      this.forge(false)
      return
    }
    const camp=this.phase==='forge'
    step.call(this,inputs)
    if(camp&&this.phase==='play'){
      // A stationary guard at the guest's ordinary crosshair. The touch
      // trigger, shot, reaction, hit event and feedback are all unmodified.
      const p=this.players[1]
      const target=this.spawn('guard',false,{x:p.x+6*Math.sin(p.yaw),z:p.z-6*Math.cos(p.yaw)})
      Object.assign(target,{phase:'stun',duration:15})
    }
  }
  Object.assign(process.env,{HOST:host,PORT:'0',PREFIX:'/rift/',NODE_ENV:'test'})
  await import('../server/main.js')
}else{
  const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{stdio:['ignore','pipe','inherit']})
  const team=[],errors=[],out=process.env.OUT
  let browser
  async function shot(q,tag){
    if(out)await q.page.screenshot({path:join(out,q.name+'-'+tag+'.png'),animations:'disabled'})
  }
  async function until(label,check){
    const deadline=Date.now()+7000
    while(!check()){
      if(errors.length||Date.now()>deadline)assert.fail(label+' '+errors.join(' '))
      await sleep(20)
    }
  }
  async function seat(url,touch){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,
      viewport:touch?{width:844,height:390}:{width:1280,height:800}})
    page.setDefaultTimeout(18000)
    const q={page,touch,name:touch?'touch':'desktop',orders:[],hits:[],timers:[[],[],[]],
      get me(){return q.state?.players.find(p=>p.id===q.id)},
      press:selector=>touch?page.tap(selector):page.click(selector),
      station:(key,id)=>touch?page.tap('#campNav [data-camp='+id+']'):page.keyboard.press(key)}
    team.push(q)
    await page.addInitScript(()=>localStorage.setItem('auric-profile-1',JSON.stringify({
      mute:true,quality:'low',hero:0,loadout:[0,1,2]})))
    page.on('pageerror',e=>errors.push(q.name+' '+e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(q.name+' '+m.text())})
    page.on('websocket',ws=>{
      ws.on('framereceived',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='welcome')q.id=m.id
        if(m.type==='state'){
          q.state=m
          for(const e of m.events)if(e.by===q.id&&e.type==='hit'&&e.resonated)q.hits.push(e)
        }
        if(m.type==='inventory'){
          q.inv=m
          m.backgroundReload?.forEach((n,i)=>{if(n>0)q.timers[i].push(n)})
        }
        if(m.type==='problem')errors.push(q.name+' '+m.message)
      })
      ws.on('framesent',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='smith')q.orders.push(m)
      })
    })
    await page.goto(url)
    return q
  }

  const action=kind=>'.qm-twins [data-action='+kind+']'
  async function buy(q,kind,replace=false){
    const {page,inv,me}=q,selector=action(kind),button=page.locator(selector),count=q.orders.length
    const cost=smithPrice({...me,gear:inv.gear},kind,me.gun,q.state.act)
    assert.equal(cost,18)
    await button.waitFor()
    assert.equal(await button.getAttribute('aria-disabled'),'false')
    assert.ok((await button.innerText()).includes(String(cost)))
    await q.press(selector)
    if(replace){
      // The first click is a preview. Check after a fresh forge broadcast so
      // both an accidental order and an accidental local deduction are seen.
      const prior=q.state
      await until(q.name+' preview update',()=>q.state!==prior)
      assert.equal(q.orders.length,count)
      assert.deepEqual(q.inv.resonance,inv.resonance)
      assert.equal(q.inv.coins,inv.coins)
      assert.equal(q.me.kit,me.kit)
      assert.match(await button.innerText(),/确认替换/)
      assert.equal(await page.locator('.qm-twins [data-state=active]').count(),1)
      await shot(q,'confirm')
      await q.press(selector)
    }
    await until(q.name+' '+kind,()=>q.inv.resonance?.mode===kind&&q.inv.kit===q.me.kit)
    assert.deepEqual(q.inv.resonance,{mode:kind,slots:[0,1]})
    assert.equal(q.inv.coins,inv.coins-cost)
    assert.equal(q.me.kit,me.kit+1)
    assert.equal(q.orders.length,count+1)
    const order=q.orders.at(-1)
    assert.deepEqual([order.action,order.slot,order.other,order.kit],[kind,0,1,me.kit])
    await page.locator(selector+'[aria-disabled=true][aria-busy=false][data-state=active]').waitFor()
    assert.match(await button.innerText(),/已生效/)
    assert.equal(await page.locator('.qm-twins [data-state=active]').count(),1)
    await shot(q,kind)
  }

  async function link(q,first,second){
    const {page}=q
    await q.station('h','blessing')
    await q.press('#draftPage [data-boon-kind=awakening]')
    await q.press('#pick')
    await page.locator('#campReady').waitFor()
    await page.locator('#curtain').waitFor({state:'hidden'})
    assert.equal(q.me.campReady,false)
    assert.deepEqual(q.inv.gear.map(w=>w.rarity),[2,2,0])
    assert.equal(q.inv.resonance,null)
    q.initial=q.inv.coins
    await q.station('k','smithy')
    // Use the suggested pairing as-is. No preliminary click on a partner.
    const offered=page.locator('.qm-twins .qm-pair-gun')
    await offered.first().waitFor()
    assert.deepEqual(await offered.allTextContents(),[guns[0].name,guns[1].name])
    await page.locator(action(first)).scrollIntoViewIfNeeded()
    await shot(q,'offer')
    await buy(q,first)
    await buy(q,second,true)
    q.active=second
    await q.press('#close')
    await page.locator('#curtain').waitFor({state:'hidden'})
    await q.station('b','spoils')
    const receipt=page.locator('.qm-effects').filter({hasText:'共鸣'})
    const checkReceipt=async partner=>{
      await receipt.waitFor()
      const content=await receipt.innerText()
      assert.ok(content.includes(guns[partner].name))
      assert.match(content,second==='element'?/开火/:/切枪/)
    }
    await checkReceipt(1)
    await receipt.scrollIntoViewIfNeeded()
    await shot(q,'pack')
    // Selecting the unrelated gun must not leave the last gun's receipt.
    const slots=page.locator('.qm-picker .qm-slot')
    const select=i=>q.touch?slots.nth(i).tap():slots.nth(i).click()
    await select(2)
    await receipt.waitFor({state:'hidden'})
    await select(1)
    await checkReceipt(0)
    await q.press('#close')
    await page.locator('#curtain').waitFor({state:'hidden'})
  }

  async function verifyElement(q,peer){
    const cue=q.page.locator('#gun .pairCue[data-hit]')
    // Wait until both browsers have rendered several post-departure frames.
    // During shader warm-up the client can coalesce queued snapshots.
    const start=q.state.t
    if(!process.env.FIRST_SHOT)await until('travel',()=>team.every(u=>u.state.t>=start+45))
    await q.page.locator('#delayed').waitFor({state:'hidden'})
    assert.equal(await cue.count(),0)
    await Promise.all([
      cue.filter({hasText:'共鸣 +'+Math.round(lootTuning.elementDamage*100)+'%'}).waitFor({timeout:4000}),
      q.press('#pad [data-key=fire]'),
      until('touch elemental hit',()=>q.hits.length)
    ])
    assert.equal(q.hits[0].reaction,'overload')
    assert.equal(await peer.page.locator('#gun .pairCue').count(),0)
    await shot(q,'hit')
    await cue.waitFor({state:'hidden',timeout:3000})
  }

  async function verifyReload(q,from,to,rounds){
    const {page,me}=q,full=me.ammo[from]
    assert.equal(me.gun,from)
    const cue=page.locator('#gun .pairCue')
    await cue.waitFor({state:'hidden'})
    await page.mouse.move(640,400)
    await page.mouse.down()
    try{
      await until('partial magazine',()=>q.me.shots>=me.shots+rounds&&q.me.ammo[from]<=full-rounds)
    }finally{await page.mouse.up()}
    assert.ok(q.me.ammo[from]>0)
    if(from===0){
      await cue.filter({hasText:'切枪补弹'}).waitFor()
      await shot(q,'low')
    }
    await page.keyboard.press(String(to+1))
    await cue.filter({hasText:/装填\s*\d+\.\ds/}).waitFor({timeout:4000})
    await until('draw weapon',()=>q.me.gun===to&&!q.me.swap)
    assert.ok((await cue.innerText()).includes(guns[from].name))
    await shot(q,'loading-slot-'+(from+1))
    await until('background refill',()=>q.me.gun===to&&q.me.ammo[from]===full&&q.inv.backgroundReload[from]===0)
    const times=q.timers[from]
    assert.ok(times.length>1&&times.at(-1)<times[0])
    assert.equal(q.me.ammo[to],me.ammo[to])
    await cue.waitFor({state:'hidden'})
    await shot(q,'filled-slot-'+(from+1))
  }

  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('loopback server timeout')),15000)
      server.once('exit',code=>{clearTimeout(timer);reject(Error('fixture exit '+code))})
      server.stdout.on('data',chunk=>{
        const port=chunk.toString().match(/port: (\d+)/)?.[1]
        if(port){clearTimeout(timer);resolve('http://'+host+':'+port+'/rift/')}
      })
    })
    if(out)await mkdir(out,{recursive:true})
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
      args:['--disable-background-networking','--disable-sync','--no-proxy-server','--disable-background-timer-throttling',
        '--disable-renderer-backgrounding','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
    const a=await seat(url,false)
    await a.press('#host')
    await a.page.locator('#roomCode').waitFor()
    const b=await seat(a.page.url(),true)
    await b.press('#confirm')
    await b.page.locator('#roomCode').waitFor()
    await a.press('#start')
    await Promise.all(team.map(q=>q.page.locator('#campNav').waitFor()))
    await link(a,'element','reload')
    assert.equal(b.inv.resonance,null)
    await link(b,'reload','element')
    await a.press('#campReady')
    await until('ready',()=>a.me.campReady)
    await b.press('#campReady')
    await until('departure',()=>team.every(q=>q.state.phase==='play'&&!q.state.wait))
    for(const q of team){
      await q.page.locator('#campNav').waitFor({state:'hidden'})
      assert.equal(q.orders.length,2)
      assert.equal(q.inv.coins,q.initial-36)
      assert.equal(q.inv.resonance.mode,q.active)
      assert.ok(q.state.players.every(p=>!('resonance' in p||'coins' in p)))
    }
    await verifyElement(b,a)
    assert.equal(a.hits.length,0)
    await verifyReload(a,0,1,Math.ceil(a.me.ammo[0]*2/3))
    await verifyReload(a,1,2,1)
    assert.equal(a.timers[2].length,0)
    assert.ok(b.timers.every(t=>!t.length))
    assert.deepEqual(errors,[])
    console.log('Two private pairs OK: 18 + 18 coins per player, preview free, packs and HUD agree, offhand magazine refilled.')
  }catch(error){
    for(const q of team){
      await shot(q,'error').catch(()=>{})
      console.error(q.name,{phase:q.state?.phase,gun:q.me?.gun,coins:q.inv?.coins,pair:q.inv?.resonance,orders:q.orders.map(m=>m.action)})
    }
    if(errors.length)console.error(errors)
    throw error
  }finally{
    server.kill()
    await browser?.close()
  }
}
