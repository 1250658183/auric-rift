// node tests/pursuit-browser.js — two unmodified game clients on a private
// loopback gateway. Observe the wire and rendered controls, never inject play.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright-core'
import {favors} from '../shared/favors.js'
import {tiers} from '../shared/buildcraft.js'
import {PROTOCOL} from '../shared/rules.js'
import {RELEASE} from '../shared/version.js'

const out='proof/next28/favor',tier=5,team=[],errors=[]
const rider=(q,id)=>q.state?.players.find(p=>p.id===id)
const both=fn=>team.every(fn)
const pick='[data-favor]'
async function until(check,ms=10000){
  const end=performance.now()+ms
  while(!check()){
    assert.deepEqual(errors,[])
    if(performance.now()>end)throw Error('Timed out waiting for '+check)
    await delay(20)
  }
}
async function shot(q,tag){
  await q.page.screenshot({path:join(out,q.name+'-'+tag+'.png'),animations:'disabled',
    mask:[q.page.locator('#roomCode:visible')],maskColor:'#314153'})
}

let browser
async function seat(url,touch){
  const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1280,height:800},
    hasTouch:touch,isMobile:touch})
  page.setDefaultTimeout(18000)
  const q={page,touch,name:touch?'phone':'desktop',welcomes:[],readies:[],tiers:[],resumes:0,frames:0,
    get me(){return rider(q,q.id)},
    press:selector=>touch?page.tap(selector):page.click(selector)}
  team.push(q)
  await page.addInitScript(()=>localStorage.setItem('auric-profile-1',JSON.stringify({quality:'low',mute:true})))
  page.on('pageerror',e=>errors.push(q.name+' '+e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(q.name+' '+m.text())})
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='ready')q.readies.push([m.epoch,m.favor])
      if(m.type==='resume')q.resumes++
      if(m.type==='difficulty')q.tiers.push(m.tier)
      if(m.version!==undefined&&m.version!==PROTOCOL)errors.push('protocol mismatch')
    })
    ws.on('framereceived',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='problem')errors.push(q.name+' '+m.message)
      if(m.type==='welcome'){q.id=m.id;q.welcomes.push(m.id)}
      if(m.type==='state'){
        q.state=m;q.frames++
        if(q.resumes&&q.me?.favorOptions)errors.push(q.name+' received a new draft after resuming')
      }
    })
  })
  await page.goto(url)
  assert.equal(await page.getAttribute('#build-version','data-release'),RELEASE)
  assert.equal(await page.evaluate(()=>document.body.classList.contains('touch')),touch)
  return q
}

async function draft(q){
  const {page}=q
  await page.locator(pick).nth(2).waitFor()
  assert.ok(q.state.wait&&q.state.tier===tier&&!q.me.ready)
  assert.equal(q.me.favor,null)
  const ids=await page.locator(pick).evaluateAll(cards=>cards.map(el=>Number(el.dataset.favor)))
  assert.equal(ids.length,3)
  assert.deepEqual(ids,q.me.favorOptions)
  assert.equal(new Set(ids).size,3)
  assert.deepEqual(await page.locator(pick+' strong').allTextContents(),ids.map(id=>favors[id].name))
  assert.equal(await page.getAttribute(pick+'[aria-pressed=true]','data-favor'),String(ids[0]))
  assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false)
  assert.ok(await page.locator('#ready').isEnabled())
  assert.ok(await page.locator('#panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&
    [...el.querySelectorAll('[data-favor],#ready')].every(button=>{
      const r=button.getBoundingClientRect()
      return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
    })),q.name+' clipped favor choices')
  q.ids=ids
}
async function select(q,other){
  q.chosen=q.ids.slice(1).find(id=>id!==other)
  await q.press('[data-favor="'+q.chosen+'"]')
  assert.equal(await q.page.getAttribute(pick+'[aria-pressed=true]','data-favor'),String(q.chosen))
  // Compare the effect the player actually selected with the review sheet.
  q.effect=await q.page.innerText(pick+'[aria-pressed=true] span')
  assert.ok(q.effect.length>10,'missing card effect')
  assert.ok((await q.page.innerText('#favorSelected')).includes(favors[q.chosen].name))
  await shot(q,'selection')
}

async function playing(q){
  await q.page.waitForFunction(()=>!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden)
  assert.equal(await q.page.locator(pick+':visible').count(),0)
  assert.ok(await q.page.locator('#scene').evaluate(el=>{
    const gl=el.getContext('webgl2')
    return gl&&!gl.isContextLost()&&gl.drawingBufferWidth>0
  }))
}
function verifyParty(epoch){
  for(const q of team){
    assert.equal(q.state.phase,'play')
    assert.equal(q.state.wait,false)
    assert.equal(q.state.epoch,epoch)
    assert.equal(q.state.tier,tier)
    assert.deepEqual(q.readies,[[epoch,q.chosen]])
    for(const other of team){
      const p=rider(q,other.id)
      assert.ok(p.online)
      assert.equal(p.favor,other.chosen)
      assert.equal(p.favorOptions,undefined)
    }
  }
}
async function review(q){
  const {page}=q,f=favors[q.chosen]
  if(q.touch)await q.press('#menu')
  else await page.keyboard.press('Escape')
  const summary=page.locator('.runInfo summary')
  assert.ok((await summary.innerText()).includes(f.name),q.name+' wrong star favor on pause')
  await q.press('.runInfo summary')
  const notes=await page.locator('.runInfo p').allTextContents()
  assert.ok(notes.some(text=>text.includes(f.name)&&text.includes(q.effect)),q.name+' selection and pause disagree')
  assert.ok(notes.some(text=>text.includes(tiers[tier].name)&&text.includes('落雷')))
  await summary.scrollIntoViewIfNeeded()
  await shot(q,'review')
  await q.press('#resume')
  await playing(q)
}
async function fire(q){
  const before=q.me.shots
  if(q.touch)await q.press('[data-key=fire]')
  else await q.page.mouse.click(640,400)
  await until(()=>both(u=>rider(u,q.id)?.shots>before),4500)
}

const server=spawn(process.execPath,['server/main.js'],{cwd:new URL('../',import.meta.url),
  env:{...process.env,HOST:'127.0.0.1',PORT:'0',PREFIX:'/rift/',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
try{
  const [line]=await Promise.race([once(server.stdout,'data',{signal:AbortSignal.timeout(25000)}),
    once(server,'exit').then(([code])=>{throw Error('Loopback server quit '+code)})])
  const port=/port: (\d+)/.exec(line.toString())?.[1]
  assert.ok(port)
  await mkdir(out,{recursive:true})
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
    (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
    args:['--disable-background-networking','--disable-sync','--no-proxy-server','--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
  const a=await seat('http://127.0.0.1:'+port+'/rift/',false)
  await a.press('#host')
  await a.page.locator('#roomCode').waitFor()
  const b=await seat(a.page.url(),true)
  await b.press('#confirm')
  await b.page.locator('#roomCode').waitFor()
  await until(()=>both(q=>q.state?.players.length===2&&q.state.tier===0))
  const top='[data-tier="5"]'
  assert.equal(await a.page.innerText(top),'追猎 III')
  assert.equal(await a.page.locator('[data-tier]:enabled').count(),6)
  assert.equal(await b.page.locator('[data-tier]:disabled').count(),6)
  await a.press(top)
  await until(()=>both(q=>q.state.tier===tier))
  for(const q of team){
    await q.page.locator(top+'[aria-pressed=true]').waitFor()
    assert.equal(await q.page.isDisabled(top),q===b)
    await shot(q,'lobby')
  }
  const disabled=await b.page.locator('[data-tier="0"]').boundingBox()
  await b.page.touchscreen.tap(disabled.x+disabled.width/2,disabled.y+disabled.height/2)
  assert.deepEqual(a.tiers,[tier])
  assert.deepEqual(b.tiers,[])
  await a.press('#start')
  await Promise.all(team.map(draft))
  const epoch=a.state.epoch
  await a.page.keyboard.press('w')
  await a.page.keyboard.press('p')
  await select(a)
  await a.page.keyboard.press('Enter')
  await select(b,a.chosen)
  const frames=team.map(q=>q.frames)
  await until(()=>both((q,i)=>q.frames>=frames[i]+2))
  for(const q of team){
    assert.deepEqual(q.readies,[],'neither host nor phone should auto-start')
    assert.ok(q.state.wait&&q.me.favor===null)
    assert.equal(await q.page.getAttribute(pick+'[aria-pressed=true]','data-favor'),String(q.chosen))
  }
  await a.press('#ready')
  await until(()=>both(q=>rider(q,a.id).favor===a.chosen))
  assert.ok(b.state.wait&&b.me.favor===null&&!b.me.ready)
  assert.ok(await a.page.isDisabled('#ready'))
  await b.press('#ready')
  await until(()=>both(q=>!q.state.wait&&q.state.t>0))
  await Promise.all(team.map(playing))
  verifyParty(epoch)
  assert.deepEqual(b.tiers,[])
  await Promise.all(team.map(fire))
  await Promise.all(team.map(review))
  await Promise.all(team.map(fire))
  const id=b.id,tick=b.state.t
  await b.page.reload()
  await until(()=>b.welcomes.length===2&&both(q=>rider(q,id).online&&q.state.t>tick))
  assert.deepEqual(b.welcomes,[id,id])
  assert.equal(b.resumes,1)
  await playing(b)
  verifyParty(epoch)
  await fire(b)
  await shot(b,'resumed')
  assert.deepEqual(errors,[])
  console.log('Pursuit III, independent non-default favors, pause review, resumed seat and fire passed',team.map(q=>favors[q.chosen].name))
}catch(error){
  for(const q of team){
    await shot(q,'error').catch(()=>{})
    console.error(q.name,{phase:q.state?.phase,tier:q.state?.tier,wait:q.state?.wait,favor:q.me?.favor,ready:q.readies,shots:q.me?.shots})
  }
  if(errors.length)console.error(errors)
  throw error
}finally{
  await browser?.close()
  if(server.exitCode===null&&server.signalCode===null){
    const done=once(server,'exit')
    server.kill()
    await done
  }
}
