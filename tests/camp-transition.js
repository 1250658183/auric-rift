// A solo camp has two independent commits. Observe real wire messages and
// server echoes so a timeout, a hidden menu or legacy auto-advance cannot pass.
import assert from 'node:assert/strict'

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
  async function claimed(){
    await page.locator('#curtain').waitFor({state:'hidden'})
    await page.locator('#campReady:enabled').waitFor({state:'visible'})
    assert.equal(await page.isVisible('#campNav'),true)
    assert.equal(state.phase,'forge')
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
  return {choices,claimed,depart}
}
