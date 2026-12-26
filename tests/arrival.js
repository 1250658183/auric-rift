// Measure the invitation path without taking screenshots, pausing for input
// or waiting for optional files. Each page has its own cold browser cache.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'
const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
const n=Number(process.env.PARTY||4)
const mbps=Number(process.env.LIMIT||0)
assert.ok(Number.isInteger(n)&&n>=2&&n<=4)
const out=process.env.OUT||'proof/arrival'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-gpu','--no-proxy-server']})
const errors=[]
async function enter(slot,link){
  const ctx=await browser.newContext({viewport:{width:1240,height:750}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(60000)
  if(mbps){
    const cdp=await ctx.newCDPSession(p)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:45,
      uploadThroughput:500000,downloadThroughput:mbps*125000})
  }
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push([r.url().split('?')[0],r.status()])})
  const t=performance.now()
  const elapsed=()=>Math.round(performance.now()-t)
  await p.goto(link,{waitUntil:'domcontentloaded'})
  const loaded=elapsed()
  await p.getByText('服务器在线').waitFor({state:'attached'})
  const online=elapsed()
  if(slot){
    assert.equal(await p.inputValue('#code'),new URL(link).searchParams.get('room'))
    await p.click('#confirm')
  }else await p.click('#host')
  await p.locator('#roomCode').waitFor()
  const lobby=elapsed()
  const data={slot,loaded,online,lobby}
  console.log('Join',data)
  return {p,data,elapsed}
}
try{
  const host=await enter(0,base)
  const team=[host,...await Promise.all(Array.from({length:n-1},(_,i)=>enter(i+1,host.p.url())))]
  const start=performance.now()
  await host.p.click('#start')
  const results=await Promise.all(team.map(async({p,data,elapsed})=>{
    await p.waitForFunction(()=>!!document.getElementById('ready')||(!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden))
    if(await p.locator('#ready:enabled').count())await p.click('#ready')
    await p.locator('#play').waitFor()
    await p.waitForFunction(()=>document.querySelector('#curtain').hidden)
    data.play=elapsed()
    data.fromStart=Math.round(performance.now()-start)
    data.assets=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>!e.name.includes('stream')).map(e=>({
      file:new URL(e.name).pathname.split('/').pop(),start:Math.round(e.startTime),end:Math.round(e.responseEnd),bytes:e.transferSize
    })))
    const game=data.assets.find(q=>q.file==='game.js')
    console.log('Play',data.slot,'start',data.fromStart,'ms, game.js',game?.end,'ms, bytes',game?.bytes)
    return data
  }))
  assert.deepEqual(errors,[])
  writeFileSync(out+'/start.json',JSON.stringify({mbps,results},null,2)+'\n')
}finally{await browser.close()}
