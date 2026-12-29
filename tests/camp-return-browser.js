// Run against an existing build. Only the loopback child skips the opening
// encounters and funds the players. Both browsers use the normal room protocol.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {grantCoins} from '../server/loot.js'
import {smithPrice} from '../shared/loot.js'
import {dist} from '../shared/rules.js'

const host='127.0.0.1',timeoutCamp=process.env.CAMP_TIMEOUT==='1'
if(process.argv[2]==='fixture'){
  const step=Run.prototype.step
  Run.prototype.step=function(inputs){
    if(!this.solo&&this.phase==='play'&&this.online.length===2&&this.t===45&&!this.fixture){
      this.fixture=true
      this.enemies=[];this.queue=[]
      this.site=1;this.group=2;this.visited=3
      for(const p of this.players)grantCoins(p,80)
      this.forge(false)
      return
    }
    return step.call(this,inputs)
  }
  Object.assign(process.env,{HOST:host,PORT:'0',PREFIX:'/rift/',NODE_ENV:'test'})
  await import('../server/main.js')
}else{
  const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{stdio:['ignore','pipe','inherit']})
  let browser,base
  const team=[],errors=[],out=process.env.OUT
  const shot=async(q,tag)=>{
    if(out)await q.page.screenshot({path:join(out,q.name+'-'+tag+'.png'),animations:'disabled'})
  }
  async function until(condition,label,ms=8000){
    const deadline=Date.now()+ms
    while(!condition()){
      if(errors.length||Date.now()>=deadline)assert.fail(label+' '+errors.join(' '))
      await sleep(25)
    }
  }
  async function seat(url,touch){
    const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:800},
      hasTouch:touch,isMobile:touch})
    page.setDefaultTimeout(18000)
    const q={page,touch,name:touch?'touch':'desktop',choices:[],ready:[],
      get me(){return q.state?.players.find(p=>p.id===q.id)},
      press:selector=>touch?page.tap(selector):page.click(selector),
      station:(key,id)=>touch?page.tap('#campNav [data-camp='+id+']'):page.keyboard.press(key)}
    team.push(q)
    await page.addInitScript(()=>localStorage.setItem('auric-profile-1',JSON.stringify({mute:true,quality:'low'})))
    page.on('pageerror',e=>errors.push(q.name+' '+e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(q.name+' '+m.text())})
    page.on('websocket',ws=>{
      ws.on('framereceived',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='welcome')q.id=m.id
        if(m.type==='state')q.state=m
        if(m.type==='inventory')q.inv=m
        if(m.type==='problem')errors.push(q.name+' '+m.message)
      })
      ws.on('framesent',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='choice')q.choices.push(m)
        if(m.type==='campReady')q.ready.push(m.ready)
      })
    })
    await page.goto(url)
    return q
  }

  async function atCamp(q){
    const {page}=q
    await page.locator('#campNav').waitFor()
    await page.locator('#curtain').waitFor({state:'hidden'})
    await page.locator('#scene').waitFor()
    assert.equal(q.state.phase,'forge')
    assert.equal(q.state.players.length,2)
    if(q.me.choice!==null){
      const button=page.locator('#campReady:enabled')
      await button.waitFor()
      assert.ok(await button.evaluate(b=>{
        const {left,right,top,bottom}=b.getBoundingClientRect()
        return left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight
      }),q.name+' ready button outside viewport')
    }
  }
  async function close(q){
    await q.press('#close')
    await atCamp(q)
  }
  async function choose(q){
    const {page}=q
    await q.station('h','blessing')
    const kind=q.touch?'awakening':'common'
    const card=page.locator('#draftPage .gift[data-boon-kind='+kind+']').first()
    const i=Number(await card.getAttribute('data-choice'))
    q.boon=q.me.options[i]
    q.rank=q.me.mods[q.boon]+1
    if(q.touch)await card.tap()
    else await card.click()
    await shot(q,'choice')
    const layout=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect()
      const bar=box('awBar'),foot=box('awFoot'),body=box('awBody'),close=box('close'),panel=box('panel')
      return {
        bar:bar.bottom<=body.top+1,
        foot:foot.top>=body.bottom-1,
        close:close.left>=panel.left&&close.right<=panel.right&&close.top>=panel.top&&close.bottom<=panel.bottom
      }
    })
    assert.deepEqual(layout,{bar:true,foot:true,close:true},q.name+' clipped actions or overlapping draft')
    await q.press('#pick')
    await until(()=>team.every(u=>u.state.players.find(p=>p.id===q.id)?.choice===q.boon),'choice on both screens')
    await atCamp(q)
    assert.ok(await page.locator('#scene').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2')
      return gl&&!gl.isContextLost()&&gl.drawingBufferWidth>0&&gl.drawingBufferHeight>0
    }),q.name+' 3D context after draft')
    assert.equal(q.choices.length,1)
    assert.equal(q.choices[0].stay,true)
    assert.equal(q.me.campReady,false)
    assert.equal(q.me.mods[q.boon],q.rank)
    await q.page.locator('#campChest').filter({hasText:'回顾'}).waitFor()
    await shot(q,'claimed')
  }

  // Native touch events give the game real pointer capture on the joystick.
  async function walk(q){
    const {page,touch,me:origin}=q
    const cdp=touch&&await page.context().newCDPSession(page)
    const drag=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    try{
      if(touch){
        const box=await page.locator('#stick').boundingBox()
        const x=box.x+box.width/2,y=box.y+box.height/2
        await drag('touchStart',[{x,y}])
        await drag('touchMove',[{x,y:y-38}])
      }else await page.keyboard.down('w')
      await until(()=>team.every(u=>dist(origin,u.state.players.find(p=>p.id===q.id))>.4),q.name+' movement on both screens')
    }finally{
      if(touch){await drag('touchEnd',[]);await cdp.detach()}
      else await page.keyboard.up('w')
    }
    assert.equal(q.me.shots,origin.shots)
  }
  async function toggle(q,ready){
    await q.press('#campReady')
    await until(()=>team.every(u=>u.state.players.find(p=>p.id===q.id)?.campReady===ready),q.name+' ready '+ready)
    await atCamp(q)
    await q.page.locator('#campAction').filter({hasText:ready?'取消准备':'准备出发'}).waitFor()
    if(ready)await shot(q,q.ready.length===1?'ready':'depart')
  }
  async function pack(q){
    await q.station('b','spoils')
    await q.page.locator('.qm-stats-list').waitFor()
    assert.equal(await q.page.locator('.qm-picker .qm-slot').count(),3)
    await close(q)
  }
  async function trade(q){
    const {page,me,inv}=q,slot=me.gun,level=inv.gear[slot].level
    const cost=smithPrice({...me,gear:inv.gear},'upgrade',slot,q.state.act)
    assert.ok(cost>0)
    await q.station('k','smithy')
    await q.press('[data-kind=smithy] [data-action=upgrade]')
    await until(()=>q.inv.gear[slot].level===level+1&&q.me.kit===q.inv.kit,q.name+' smith upgrade')
    assert.equal(q.inv.coins,inv.coins-cost)
    await q.page.locator('[data-kind=smithy] .qm-level').filter({hasText:'+'+(level+1)}).waitFor()
    await shot(q,'smith')
    await close(q)
    await q.station('j','peddler')
    await page.locator('.qm-shelf').waitFor()
    assert.equal(await page.locator('.qm-stock').count(),6)
    const index=q.inv.market.items.findIndex(o=>o.kind==='upgrade')
    assert.ok(index>=0,'missing upgrade quote')
    const item=q.inv.market.items[index],buy=page.locator('.qm-stock .qm-buy').nth(index)
    if(q.touch)await buy.tap()
    else await buy.click()
    await until(()=>q.inv.market.items.some(o=>o.id===item.id&&o.sold)&&q.me.kit===q.inv.kit,q.name+' market purchase')
    assert.equal(q.inv.gear[slot].level,level+2)
    q.balance=inv.coins-cost-item.price
    assert.equal(q.inv.coins,q.balance)
    await buy.filter({hasText:'售罄'}).waitFor()
    await shot(q,'market')
    await close(q)
  }

  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('loopback server timeout')),15000)
      server.once('exit',code=>{clearTimeout(timer);reject(Error('fixture exit '+code))})
      server.stdout.on('data',chunk=>{
        const port=chunk.toString().match(/port: (\d+)/)?.[1]
        if(port){base='http://'+host+':'+port+'/rift/';clearTimeout(timer);resolve()}
      })
    })
    if(out)await mkdir(out,{recursive:true})
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
      args:['--disable-background-networking','--disable-sync','--no-proxy-server','--disable-background-timer-throttling',
        '--disable-renderer-backgrounding','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        ...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
    const a=await seat(base,false)
    await a.press('#host')
    const code=await a.page.locator('#roomCode').textContent()
    assert.equal(a.page.url(),base+'?room='+code)
    const b=await seat(a.page.url(),true)
    assert.equal(await b.page.inputValue('#code'),code)
    await b.press('#confirm')
    await b.page.locator('#roomCode').waitFor()
    await a.press('#start')
    await Promise.all(team.map(atCamp))
    const tick=a.state.t
    for(const q of team){
      assert.equal(await q.page.evaluate(()=>document.body.classList.contains('touch')),q.touch)
      assert.equal(q.me.choice,null)
      assert.equal(q.me.campReady,false)
      assert.ok(q.inv.coins>=80)
    }
    // First chooser continues to play while the second draft remains open.
    // Once both have chosen, neither seat should start the next encounter.
    for(const q of team){
      await choose(q)
      await walk(q)
      await toggle(q,true)
      await trade(q)
      assert.equal(q.me.campReady,true)
      await toggle(q,false)
      await pack(q)
      assert.equal(q.state.t,tick)
      assert.equal(q.me.choice,q.boon)
    }
    await toggle(a,true)
    assert.ok(b.state.left>5,'test reached automatic departure')
    if(timeoutCamp){
      // Nobody clicks departure on the touch seat. Await the actual
      // deadline with both the shop and the smith open on different clients.
      await a.station('j','peddler')
      await b.station('k','smithy')
      await until(()=>b.state.left<=2,'real camp countdown',70000)
      assert.equal(b.state.phase,'forge')
      assert.equal(await a.page.locator('.qm-shelf').isVisible(),true)
      assert.equal(await b.page.locator('.qm-twins').isVisible(),true)
    }else await b.press('#campReady')
    await until(()=>team.every(q=>q.state.phase==='play'&&!q.state.wait&&q.state.t>tick),'shared departure')
    for(const q of team){
      await q.page.locator('#campNav').waitFor({state:'hidden'})
      await q.page.locator('#curtain').waitFor({state:'hidden'})
      assert.deepEqual(q.ready,timeoutCamp&&q===b?[true,false]:[true,false,true])
      assert.equal(q.choices.length,1)
      assert.equal(q.me.choice,null)
      assert.equal(q.me.campReady,false)
      assert.equal(q.me.mods[q.boon],q.rank)
      assert.equal(q.inv.coins,q.balance)
      assert.deepEqual(q.state.travel,[2])
    }
    assert.deepEqual(errors,[])
    console.log(timeoutCamp?'Full 60s camp with both shops open OK':'Two-seat camp OK: desktop and touch returned to 3D, moved, traded while ready, cancelled, inspected packs and departed together.')
  }catch(error){
    for(const q of team)await shot(q,'error').catch(()=>{})
    for(const q of team)console.error(q.name,{phase:q.state?.phase,left:q.state?.left,choice:q.me?.choice,ready:q.me?.campReady,
      mode:await q.page.getAttribute('#curtain','data-mode',{timeout:500}).catch(()=>null),
      locked:await q.page.evaluate(()=>!!document.pointerLockElement).catch(()=>null)})
    if(errors.length)console.error(errors)
    throw error
  }finally{
    server.kill()
    await browser?.close()
  }
}
