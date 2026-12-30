import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const dest=process.env.OUT||'proof/browser',base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
mkdirSync(dest,{recursive:true})
const start=Date.now()
const trace=(...args)=>console.log('+'+((Date.now()-start)/1000).toFixed(1),...args)
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:[...(process.env.METAL?['--use-gl=angle','--use-angle=metal','--disable-software-rasterizer']:[]),'--enable-gpu','--no-proxy-server','--disable-background-timer-throttling',...(process.env.SOFTWARE?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[])]})
const errors=[]
async function connect(i,mobile=false,link=base){
  const ctx=await browser.newContext({viewport:mobile?{width:844,height:390}:i===0?{width:1440,height:900}:{width:1040,height:680},hasTouch:mobile,isMobile:mobile})
  const page=await ctx.newPage()
  page.setDefaultTimeout(process.env.GAME_URL?60000:18000)
  const data={page,states:[],id:null}
  page.on('pageerror',err=>{if(!errors.includes(err.message)){trace('error',err.stack?.slice(0,760));errors.push(err.message)}})
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&m.text().includes('GL_'))trace(i,m.type(),m.text().slice(0,900))})
  page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const s=JSON.parse(payload)
    if(s.type==='state'){
      if(s.phase==='play'&&!s.wait){
        const now=Date.now()
        if(data.last)data.maxGap=Math.max(data.maxGap||0,now-data.last)
        data.last=now
        data.weapons??=new Map()
        const host=s.players.find(q=>q.id===s.host)
        if(host&&!data.weapons.has(host.gun))data.weapons.set(host.gun,now)
      }
      if(s.phase!==data.states.at(-1)?.phase||s.wait!==data.states.at(-1)?.wait)trace(i,s.phase,s.wait,s.players.length)
      data.states.push(s)
    }
    if(s.type==='welcome')data.id=s.id
  }))
  page.on('response',r=>{if(r.status()>=400)trace('HTTP',r.status(),r.url())})
  if(process.env.QUALITY)await page.addInitScript(q=>localStorage.setItem('auric-profile-1',JSON.stringify({quality:q,stats:true})),process.env.QUALITY)
  await page.goto(link,{waitUntil:'domcontentloaded'})
  await page.getByText('服务器在线').waitFor({state:'attached'})
  data.shot=async name=>page.screenshot({path:dest+'/'+name+'.jpg',quality:92})
  data.snap=()=>data.states.at(-1)
  return data
}
try{
  const solo=!process.env.PARTY
  const a=await connect(0,!!process.env.TOUCH),p=a.page
  await p.waitForTimeout(400)
  await a.shot('home')
  await p.click('#select');await p.waitForTimeout(320);await a.shot('heroes')
  await p.click('[data-hero="0"]')
  await p.click('#settings');await p.waitForTimeout(320);await a.shot('settings');await p.click('#done')
  await p.click('#profile');await p.fill('#name','旷野');await p.click('#save')
  const team=[a]
  if(solo)await p.click('#solo')
  else{
    await p.click('#host')
    const code=await p.locator('#roomCode').textContent()
    assert.ok(p.url().endsWith('?room='+code))
    await p.click('#copy')
    await p.locator('#toast').filter({hasText:/邀请链接已复制|已选中完整链接/}).waitFor()
    assert.equal(await p.inputValue('#inviteURL'),p.url())
    trace('copy feedback',await p.locator('#toast').textContent())
    const join=async i=>{
      const b=await connect(i,false,p.url())
      assert.equal(await b.page.inputValue('#code'),code)
      await b.page.fill('#name',['','阿岚','星河','青藤'][i])
      if(i===1)await b.shot('invite')
      await b.page.click('#confirm')
      await b.page.click('#heroPick');await b.page.click('[data-hero="'+i%3+'"]')
      await b.page.locator('#roomCode').waitFor()
      return b
    }
    team.push(...await Promise.all(Array.from({length:+process.env.PARTY-1},(_,i)=>join(i+1))))
    await p.waitForTimeout(400);await a.shot('room')
    const old=team[1].id
    await team[1].page.reload();await team[1].page.locator('#roomCode').waitFor()
    assert.equal(team[1].id,old)
    trace('reload restored',old)
    await p.click('#start')
    await Promise.all(team.slice(1).map(async b=>{
      await b.page.waitForFunction(()=>!!document.getElementById('ready')||(!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden))
      if(await b.page.locator('#ready:enabled').count())await b.page.click('#ready')
    }))
  }
  await p.locator('#play').waitFor()
  await p.waitForTimeout(850)
  await a.shot('intro')
  trace('wait?',a.snap()?.wait,'locked?',await p.evaluate(()=>!!document.pointerLockElement))
  if(a.snap()?.wait&&await p.isVisible('#ready')&&await p.isEnabled('#ready'))await p.click('#ready')
  await p.waitForTimeout(1210)
  await a.shot('battle')
  const mapVisible=async held=>{
    await p.waitForFunction(expected=>document.getElementById('play').classList.contains('chart')===expected,held)
    if(held){
      assert.equal(await p.locator('#hint').evaluate(e=>getComputedStyle(e).visibility),'hidden')
      await a.shot('chart')
    }
  }
  if(!process.env.TOUCH){
    await p.keyboard.down('Tab');await mapVisible(true)
    await p.keyboard.up('Tab');await mapVisible(false)
    await p.mouse.click(720,450)
    await p.mouse.down();await p.keyboard.down('w')
    await p.waitForTimeout(540);await p.keyboard.up('w');await p.mouse.up()
    await p.keyboard.press('f')
    await p.mouse.down({button:'right'});await p.waitForTimeout(280)
    await a.shot('sights')
    const aiming=()=>a.snap().players.find(q=>q.id===a.id)
    assert.equal(aiming().ads,true,'right button must raise sights')
    const gunBefore=aiming().gun
    await p.mouse.up({button:'right'})
    const release=Date.now()
    while(aiming().ads&&Date.now()-release<1300)await p.waitForTimeout(10)
    assert.equal(aiming().ads,false,'releasing RMB should lower sights without a weapon switch')
    assert.equal(aiming().gun,gunBefore)
    trace('ADS released on original gun, server acknowledgment ms',Date.now()-release)
    await p.keyboard.press('2')
    await p.waitForTimeout(550)
    assert.equal(aiming().gun,0,'empty second slot stays unselected')
    const pistol=Date.now();await p.keyboard.press('3');await p.waitForTimeout(650);await a.shot('pistol')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(350)
    await a.shot('pause')
    await p.locator('#quit').waitFor()
    // Wait for the server's echo on every remote seat, logging the actual
    // switch delay separately. Keep both switch assertions on each seat.
    while(team.some(b=>!b.weapons?.has(2))&&Date.now()-pistol<5000)await p.waitForTimeout(35)
    const mine=a.states.map(s=>s.players.find(q=>q.id===a.id)).filter(Boolean)
    trace('state',mine.at(-1).shots,'shots',mine.at(-1).damage,'damage',mine.at(-1).casts,'casts',mine.at(-1).z,'z')
    for(const b of team){
      trace('peer',b.id,'pistol ms',b.weapons?.get(2)-pistol,'max interval',b.maxGap)
      assert.ok(b.states.some(s=>s.phase==='play'&&!s.wait&&s.players.length===team.length))
      const own=b.states.filter(s=>s.phase==='play').map(s=>s.players.find(q=>q.id===a.id)).filter(Boolean)
      assert.ok(own.some(q=>q.z<own[0].z-.35),'walk');assert.ok(own.some(q=>q.shots>0),'shoot')
      assert.ok(own.some(q=>q.casts>0),'skill')
      assert.ok(own.every(q=>q.gun!==1&&q.loadout[1]===null),'empty on peer '+b.id)
      assert.ok(own.some(q=>q.gun===2&&q.loadout[2]===18&&q.stock[2]===-1),'backup on peer '+b.id)
    }
    if(solo)assert.ok(a.snap().paused)
    await p.click('#quit')
    await p.locator('#home').waitFor()
  }else{
    // A real pair of simultaneous touch contacts for the left stick and
    // the drag-to-aim trigger. No mouse emulation or direct game commands.
    const session=await p.context().newCDPSession(p)
    const center=async (target,id)=>{
      const a=await p.locator(target).boundingBox()
      return {x:a.x+a.width/2,y:a.y+a.height/2,id}
    }
    const stick=await center('#stick',1),trigger=await center('[data-key=fire]',2)
    const dispatch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    await dispatch('touchStart',{id:3,x:791,y:50});await mapVisible(true)
    await dispatch('touchEnd');await mapVisible(false)
    await dispatch('touchStart',stick,trigger)
    await dispatch('touchMove',{...stick,y:stick.y-36},{...trigger,x:trigger.x+41,y:trigger.y-8})
    await p.waitForTimeout(440)
    await dispatch('touchEnd')
    await p.tap('[data-key=jump]');await p.tap('[data-key=dash]');await p.tap('[data-key=skill]')
    await p.waitForTimeout(230);await p.tap('[data-key=swap]');await p.waitForTimeout(390)
    await a.shot('mobile-actions')
    await p.tap('#menu');await p.waitForTimeout(220)
    const mine=a.states.filter(s=>s.phase==='play').map(s=>s.players.find(q=>q.id===a.id))
    assert.ok(mine.some(p=>p.z<mine[0].z-.9&&p.yaw>.075),'walk and aim at once')
    for(const key of ['shots','boost','y','casts','gun'])assert.ok(mine.some(p=>p[key]>0),key)
    assert.ok(a.snap().paused)
    await p.tap('#quit')
    trace('touch movement, aim, fire, jump, dash, skill, weapon change, pause')
  }
  assert.deepEqual(errors,[])
  trace('PASS')
}finally{await browser.close()}
