// Deterministic browser integration fixture. Only this spawned process seeds
// the intermission. The production server has no debug route or test flags.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {grantCoins} from '../server/loot.js'

if(process.argv[2]==='fixture'){
  const step=Run.prototype.step
  Run.prototype.step=function(inputs){
    if(this.solo&&this.phase==='play'&&this.t===45&&!this.fixture){
      this.fixture=true
      const p=this.players[0]
      this.enemies=[];this.queue=[]
      this.forge(true)
      grantCoins(p,55)
      p.options=[4,19,16]
      return
    }
    return step.call(this,inputs)
  }
  Object.assign(process.env,{PORT:'0',HOST:'127.0.0.1',PREFIX:'/rift/'})
  await import('../server/main.js')
}else{
  const out=process.env.OUT||'proof/camp-flow'
  mkdirSync(out,{recursive:true})
  const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const port=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('fixture timeout')),10000)
      server.stdout.on('data',chunk=>{
        const port=chunk.toString().match(/port: (\d+)/)?.[1]
        if(port){clearTimeout(timeout);resolve(port)}
      })
    })
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
      args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
    const touch=process.env.TOUCH==='1'
    const ctx=await browser.newContext({hasTouch:touch,isMobile:touch,
      viewport:touch?{width:844,height:390}:{width:1440,height:900},
      recordVideo:process.env.RECORD?{dir:out,size:{width:1152,height:720}}:undefined})
    const page=await ctx.newPage()
    page.setDefaultTimeout(15000)
    const errors=[]
    let state,inv
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    page.on('websocket',ws=>ws.on('framereceived',({payload})=>{
      const s=JSON.parse(payload)
      if(s.type==='state')state=s
      if(s.type==='inventory')inv=s
    }))
    const shot=async name=>{
      await page.waitForTimeout(500)
      await page.screenshot({path:out+'/'+name+'.jpg',quality:90})
    }
    const press=async (key,id)=>touch?page.tap('[data-camp='+id+']'):page.keyboard.press(key)
    const close=async()=>{await page.click('#close');await page.locator('#curtain').waitFor({state:'hidden'})}
    try{
      await page.goto('http://127.0.0.1:'+port+'/rift/')
      await page.click('#solo')
      await page.waitForSelector('#campNav')
      await page.waitForTimeout(1900)
      assert.equal(state.phase,'forge')
      assert.equal(await page.isVisible('#curtain'),false)
      await shot('camp')
      await press('b','spoils');await page.waitForSelector('.qm-stats-list')
      await shot('pack');await close()
      await press('j','peddler');await page.waitForSelector('.qm-shelf')
      assert.equal(await page.locator('.qm-shelf .qm-buy').count(),6)
      const rev=inv.market.rev,coins=inv.coins
      await page.getByRole('button',{name:/刷新货架/}).click()
      await shot('market')
      assert.notEqual(inv.market.rev,rev);assert.ok(inv.coins<coins)
      await close()
      await press('k','smithy');await page.waitForSelector('[data-mode=smithy] .qm-slot')
      await shot('smithy');await close()
      if(touch)await press('h','blessing')
      else await page.keyboard.press('e')
      await page.waitForSelector('#draftPage')
      assert.equal(await page.locator('#draftPage .gift').count(),3)
      assert.equal(await page.isVisible('#routePage'),false)
      await shot('blessing')
      await page.click('[data-choice="2"]');await page.click('#pick')
      assert.match(await page.textContent('#pick'),/双刃/)
      assert.equal(await page.isVisible('#routePage'),false)
      await page.click('[data-choice="1"]');await page.click('#pick')
      await page.waitForSelector('#routePage');await shot('route')
      await page.click('#revise');await page.click('#reroll')
      await page.waitForFunction(()=>document.querySelector('#reroll')?.textContent.includes('×1'))
      await page.click('#skipDraft');await page.click('[data-route="2"]')
      const balance=inv.coins
      await page.click('#pick')
      await page.waitForFunction(()=>document.querySelector('#campNav').hidden)
      await page.waitForTimeout(900)
      assert.equal(state.phase,'play');assert.equal(state.zone,2)
      assert.equal(inv.coins,balance+6)
      assert.deepEqual(errors,[])
      console.log('camp → pack → shop → smith → dual-edge confirmation → revise → reroll → skip → zone 2 OK',touch?'touch':'desktop')
    }catch(e){
      await shot('failure')
      console.log('last phase',state?.phase,'mode',await page.getAttribute('#curtain','data-mode'),errors)
      throw e
    }finally{await ctx.close()}
  }finally{
    server.kill()
    await browser?.close()
  }
}
