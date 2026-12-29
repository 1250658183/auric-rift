// A solo camp has two independent commits. Observe real wire messages and
// server echoes so a timeout, a hidden menu or legacy auto-advance cannot pass.
import assert from 'node:assert/strict'
import {focusStation,nearCamp} from '../shared/camp.js'
import {free,RADIUS,dist} from '../shared/rules.js'
import {ground} from '../shared/terrain.js'

// These fixtures skip the approach, not camp discovery or interaction. Use
// the production station transform, including its facing on each route.
const offset=1.8
export function standAtChest(room){
  const p=room.players[0],m=room.map
  const q=p.stations.find(s=>s.kind==='blessing')
  assert.ok(q,'forge must provide a chest')
  const x=q.x+Math.sin(q.yaw)*offset,z=q.z+Math.cos(q.yaw)*offset,y=ground(m,x,z)
  assert.ok(free(x,z,RADIUS,m,y),'chest approach must be walkable')
  Object.assign(p,{x,y,z,yaw:-q.yaw,pitch:0,vx:0,vy:0,vz:0,air:false,boost:0,flight:0,glide:0})
  assert.ok(nearCamp(p,p.stations,m))
  assert.equal(focusStation(p,p.stations,m),q)
}

const keys={blessing:'h',peddler:'j',smithy:'k',spoils:'b'}

export function watchCamp(page,touch,receive){
  const choices=[],ready=[]
  let state
  page.on('websocket',ws=>{
    ws.on('framereceived',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='state')state=m
      receive(m)
    })
    ws.on('framesent',({payload})=>{
      const m=JSON.parse(payload)
      if(m.type==='choice')choices.push(m)
      if(m.type==='campReady')ready.push(m)
    })
  })
  async function arrived(){
    const nav=page.locator('#campNav')
    await nav.waitFor({state:'visible'})
    assert.equal(state.phase,'forge')
    assert.equal(state.left,0,'there is no automatic departure timer')
    const p=state.players[0],q=p.stations.find(s=>s.kind==='blessing')
    assert.ok(Math.abs(dist(p,q)-offset)<.04,'the server put the player next to the real chest')
    assert.equal(p.choice,null)
    assert.equal(p.campReady,false)
    assert.equal(await page.isVisible('#curtain'),false)
    assert.equal(await page.isVisible('#campReady'),false)
    assert.doesNotMatch(await nav.innerText(),/\d+\s*秒/)
  }
  async function visit(kind){
    if(touch)await page.tap('#campNav [data-camp="'+kind+'"]')
    else await page.keyboard.press(keys[kind])
  }
  async function claimed(){
    await page.locator('#curtain').waitFor({state:'hidden'})
    await page.locator('#campReady:enabled').waitFor({state:'visible'})
    assert.equal(await page.isVisible('#campNav'),true)
    assert.equal(state.phase,'forge')
    assert.equal(state.left,0)
    assert.equal(choices.length,ready.length+1,'claim once and stay until explicit departure')
    const choice=choices.at(-1),p=state.players[0]
    assert.equal(choice.stay,true)
    assert.equal(choice.run,state.run)
    assert.equal(choice.epoch,state.epoch)
    assert.equal(choice.rev,p.offerRev)
    assert.equal(choice.n,p.choice)
    assert.equal(p.campReady,false)
    return choice
  }
  async function depart(){
    const {run,epoch,rev}=await claimed()
    if(touch)await page.tap('#campReady')
    else await page.keyboard.press('p')
    await page.locator('#campNav').waitFor({state:'hidden'})
    assert.equal(state.phase,'play')
    assert.equal(ready.length,choices.length)
    assert.deepEqual(ready.at(-1),{type:'campReady',run,epoch,rev,ready:true})
  }
  return {choices,arrived,visit,claimed,depart}
}
