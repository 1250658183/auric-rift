import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const software=process.env.SOFTWARE_GL
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:!process.env.WINDOW,args:['--enable-gpu','--no-proxy-server',...(software?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]})
try{
  const p=await browser.newPage({viewport:{width:1280,height:780}})
  const stats=[],errors=[]
  p.on('console',m=>{if(m.text().startsWith('LOCK')||m.type()==='error')console.log(m.text().slice(0,340))})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('websocket',w=>w.on('framereceived',({payload})=>{
    const s=JSON.parse(payload);if(s.type==='state')stats.push(s)
  }))
  await p.addInitScript(()=>{
    const original=Element.prototype.requestPointerLock
    Element.prototype.requestPointerLock=function(...args){
      const q=original.apply(this,args)
      q?.then(()=>console.log('LOCK acquired')).catch(e=>console.log('LOCK denied',e.name,e.message))
      return q
    }
    document.addEventListener('pointerlockchange',()=>console.log('LOCK status',!!document.pointerLockElement))
  })
  p.setDefaultTimeout(6500)
  await p.goto(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
  await p.getByText('服务器在线').waitFor()
  await p.click('#solo')
  await p.locator('#play').waitFor()
  await p.waitForTimeout(1100)
  const locked=await p.evaluate(()=>!!document.pointerLockElement)
  await p.mouse.move(632,400)
  if(!locked)await p.mouse.down({button:'right'})
  await p.mouse.move(765,321,{steps:7})
  await p.keyboard.down('w');await p.keyboard.press('Space');await p.keyboard.press('Shift')
  await p.waitForTimeout(330);await p.keyboard.up('w')
  if(!locked)await p.mouse.up({button:'right'})
  await p.mouse.down();await p.waitForTimeout(220);await p.mouse.up()
  await p.keyboard.press('r');await p.waitForTimeout(140)
  await p.keyboard.press('Escape');await p.waitForTimeout(280)
  await p.locator('#quit').waitFor({timeout:3000})
  const players=stats.map(s=>s.players[0])
  assert.ok(players.some(q=>Math.abs(q.yaw)>.04&&Math.abs(q.pitch)>.02),'look')
  for(const k of ['boost','y','reload','shots'])assert.ok(players.some(q=>q[k]>0),k)
  assert.ok(stats.at(-1).paused)
  assert.deepEqual(errors,[])
  console.log('PASS',locked?'Pointer lock':'Drag fallback','turn, jump, dash, shoot, reload and pause')
  await p.click('#quit')
}finally{await browser.close()}
