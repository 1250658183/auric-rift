// Use deployed entry points unmodified. Hold the renderer request to verify
// that a slow GPU download cannot block the invitation and seat handshake.
import {chromium} from 'playwright-core'
import {readFileSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'

const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
const src=readFileSync('public/game.js','utf8')
const lazy=[...src.matchAll(/import\("\.\/(part-[A-Z0-9]{8}\.js)"\)/g)].map(m=>m[1])
const size=file=>statSync('public/'+file).size
const engine=lazy.sort((a,b)=>size(b)-size(a))[0]
assert.ok(engine)
const errors=[]
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-gpu','--no-proxy-server']})
async function client(url,drop=false){
  const p=await browser.newPage({viewport:{width:1200,height:750}})
  p.setDefaultTimeout(30000)
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const seats=[],snap=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    const s=JSON.parse(payload)
    if(s.type==='welcome')seats.push(s.id)
    if(s.type==='state')snap.push(s)
  }))
  let requests=0
  await p.route(base+engine,async r=>{
    requests++
    if(drop&&requests===1)return r.abort('failed')
    await gate
    await r.continue()
  })
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.getByText('服务器在线').waitFor({state:'attached'})
  return {p,seats,snap,release,requests:()=>requests}
}
const play=p=>p.waitForFunction(()=>!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden)
try{
  const host=await client(base)
  for(const mode of ['armory','settings','records','archive','codex']){
    await host.p.click('#'+mode)
    await host.p.locator('#curtain[data-mode="'+mode+'"]').waitFor()
    if(mode==='codex'){
      await host.p.click('#codexGuide')
      await host.p.locator('#curtain[data-mode="guide"]').waitFor()
    }
    await host.p.click('#close')
    await host.p.locator('#curtain').waitFor({state:'hidden'})
  }
  console.log('Secondary screens ready with the renderer suspended')
  await host.p.click('#host')
  await host.p.locator('#roomCode').waitFor()
  // HTTP and browser policy can deny both ways of writing a clipboard.
  await host.p.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{value:undefined})
    document.execCommand=()=>false
  })
  await host.p.click('#copy')
  await host.p.locator('#inviteURL').waitFor()
  assert.equal(await host.p.locator('#inviteURL').evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),host.p.url())
  const guest=await client(host.p.url())
  await guest.p.click('#confirm')
  await guest.p.click('#heroPick')
  await guest.p.click('[data-hero="2"]')
  await host.p.locator('.slot:not(.empty)').nth(1).waitFor()
  await host.p.waitForFunction(()=>document.querySelectorAll('.slot:not(.empty) .h2').length===1)
  assert.equal(host.requests(),1)
  assert.equal(guest.requests(),1)
  assert.equal(host.snap.at(-1).players.find(p=>p.id===guest.seats[0]).hero,2)
  console.log('Two seats and hero selection ready with both engine requests suspended')
  await host.p.click('#start')
  await guest.p.locator('[data-mode="loading"]').waitFor()
  host.release()
  await host.p.locator('#ready:disabled').waitFor()
  assert.ok(guest.snap.at(-1).wait)
  assert.ok(!guest.snap.at(-1).players.find(p=>p.id===guest.seats[0]).ready)
  guest.release()
  await guest.p.click('#ready')
  await Promise.all([host,guest].map(q=>play(q.p)))
  assert.ok([host,guest].every(q=>q.requests()===1&&q.seats.length===1))
  console.log('In combat, each player loaded the engine exactly once')
  await Promise.all([host.p.close(),guest.p.close()])
  const bad=await client(base,true)
  await bad.p.click('#solo')
  await bad.p.locator('[data-mode="failed"] #retry').waitFor()
  bad.release()
  await bad.p.click('#retry')
  await play(bad.p)
  assert.equal(bad.requests(),2)
  assert.equal(bad.seats.length,2)
  assert.equal(bad.seats[0],bad.seats[1])
  assert.ok(bad.snap.at(-1).players.length===1)
  console.log('Interrupted download recovered the original seat on refresh')
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
}
