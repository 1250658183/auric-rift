// Run unmodified public files on a loopback server. Delay a real module,
// drop a specific outgoing start, then exercise actual WebGL context loss.
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {chromium} from 'playwright-core'

const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname))
const lazy=[...readFileSync('public/game.js','utf8').matchAll(/import\("\.\/(part-[A-Z0-9]{8}\.js)"\)/g)].map(m=>m[1])
const engine=lazy.sort((a,b)=>statSync('public/'+b).size-statSync('public/'+a).size)[0]
assert.ok(engine)
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--no-proxy-server','--enable-gpu']})
const errors=[]
async function seat(){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const tickets=[],starts=[],states=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',ws=>{
    ws.on('framesent',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='start')starts.push(m.tier)
    })
    ws.on('framereceived',({payload})=>{
      const s=JSON.parse(payload)
      if(s.type==='welcome')tickets.push([s.code,s.id])
      if(s.type==='state')states.push([s.phase,s.run,s.tier,s.players.length])
    })
  })
  return {page,tickets,starts,states}
}
const playing=p=>p.waitForFunction(()=>!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden)
async function interrupted(){
  const {page,tickets,starts,states}=await seat()
  await page.addInitScript(()=>{
    const Base=window.WebSocket
    let drop=performance.getEntriesByType('navigation')[0]?.type!=='reload'
    window.WebSocket=class extends Base {
      send(data){
        if(drop&&JSON.parse(data).type==='start'){
          drop=false
          this.close()
          return
        }
        return super.send(data)
      }
    }
  })
  await page.goto(base)
  await page.click('#solo')
  await playing(page)
  assert.equal(tickets.length,2)
  assert.deepEqual(tickets[0],tickets[1])
  assert.equal(starts.length,1)
  const first=states.at(-1)
  assert.equal(first[0],'play')
  assert.equal(first[3],1)
  console.log('Dropped solo start recovered once on original seat')
  await page.evaluate(()=>{
    const gl=document.querySelector('#scene').getContext('webgl2')
    const ext=window.restoreGPU=gl.getExtension('WEBGL_lose_context')
    if(!ext)throw Error('WebGL context loss extension unavailable')
    ext.loseContext()
  })
  const retry=page.locator('[data-mode="graphics"] #retry')
  await retry.waitFor()
  await page.keyboard.press('Escape')
  assert.ok(await retry.isVisible())
  await Promise.all([page.waitForEvent('domcontentloaded'),page.evaluate(()=>window.restoreGPU.restoreContext())])
  await page.locator('[data-mode="pause"] #resume').waitFor()
  await page.click('.runInfo summary')
  const field=page.locator('.runInfo textarea'),summary=await field.inputValue()
  assert.ok(summary.includes('单人')&&summary.includes('晨曦裂谷'))
  assert.ok(!summary.includes(tickets[0][0]))
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{value:undefined})
    document.execCommand=()=>false
  })
  await page.click('.runInfo button')
  assert.equal(await field.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),summary)
  await page.click('#resume')
  await playing(page)
  assert.equal(tickets.length,3)
  assert.deepEqual(tickets[0],tickets[2])
  assert.deepEqual(states.at(-1),first)
  assert.equal(starts.length,1)
  console.log('GPU restore reloaded same paused run without a second start')
  await page.close()
}
async function slow(){
  const {page,tickets,starts}=await seat()
  let release
  const gate=new Promise(ok=>{release=ok})
  await page.route(base+engine,async route=>{await gate;await route.continue()})
  await page.goto(base)
  await page.click('#solo')
  try{
    await page.getByText('战场加载较慢').waitFor({timeout:28000})
    assert.ok(await page.locator('#retry').isVisible())
    assert.ok(await page.locator('#quit').isVisible())
  }finally{release()}
  await playing(page)
  assert.equal(tickets.length,1)
  assert.equal(starts.length,1)
  console.log('Slow module offered retry and leave, then resumed without reloading')
  await page.close()
}
async function handshake(){
  const {page}=await seat()
  await page.addInitScript(()=>{
    const Socket=window.WebSocket
    window.WebSocket=class {
      constructor(...args){
        window.WebSocket=Socket
        this.readyState=0
      }
      close(){
        this.readyState=3
        window.timedOut=true
        setTimeout(()=>this.onclose?.({code:1006}),1100)
      }
    }
  })
  await page.goto(base)
  await page.locator('#host:enabled').waitFor()
  assert.equal(await page.evaluate(()=>window.timedOut),true)
  await page.click('#host')
  await page.locator('#roomCode').waitFor()
  await page.waitForTimeout(1300)
  assert.ok(await page.locator('#roomCode').isVisible())
  assert.equal(await page.locator('#net').textContent(),'服务器在线')
  await page.click('#leave')
  await page.close()
  console.log('Initial handshake timed out, late close left new lobby connected')
}
try{
  await Promise.all([handshake(),slow(),interrupted()])
  assert.deepEqual(errors,[])
}finally{await browser.close()}
