// Deterministic browser integration fixture. Only this spawned process seeds
// the intermission. The production server has no debug route or test flags.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {watchCamp} from './camp-transition.js'
import {runes} from '../shared/rules.js'
import {smithPrice} from '../shared/loot.js'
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
    const camp=watchCamp(page,touch,s=>{
      if(s.type==='state')state=s
      if(s.type==='inventory')inv=s
    })
    const shot=async name=>{
      await page.waitForTimeout(500)
      await page.screenshot({path:out+'/'+name+'.jpg',quality:90})
    }
    const press=async (key,id)=>touch?page.tap('#campNav [data-camp='+id+']'):page.keyboard.press(key)
    const close=async()=>{await page.click('#close');await page.locator('#curtain').waitFor({state:'hidden'})}
    try{
      await page.goto('http://127.0.0.1:'+port+'/rift/')
      await page.click('#solo')
      await page.waitForSelector('#campNav')
      await page.waitForTimeout(1900)
      assert.equal(state.phase,'forge')
      assert.equal(await page.isVisible('#curtain'),false)
      assert.equal(await page.isVisible('#campReady'),false)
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
      const rune=state.players[0].blueprints[0]
      assert.ok(rune>=0)
      await page.click('[data-rune="0"]')
      assert.equal(await page.getAttribute('[data-rune="0"]','aria-pressed'),'true')
      await page.click('#pick')
      const choice=await camp.claimed()
      assert.equal(choice.skip,true);assert.equal(choice.n,-2);assert.equal(choice.route,2)
      assert.equal(choice.etch,rune);assert.ok(state.players[0].runes&(1<<rune))
      await shot('claimed')
      assert.equal(inv.coins,balance+6)
      await press('b','spoils')
      const sigil=page.locator('.qm-sigil[data-kind="rune"]').filter({hasText:runes[rune].name})
      await sigil.click()
      assert.ok((await page.textContent('.qm-badges .qm-quiet')).includes(runes[rune].info))
      await page.locator('.qm-effects:visible').filter({hasText:runes[rune].name}).waitFor()
      await shot('engraving');await close()
      await press('k','smithy')
      await page.waitForSelector('[data-mode=smithy] .qm-bench')
      const upgrade=page.locator('.qm-bench [data-action="upgrade"]')
      const before=inv,level=before.gear[0].level,price=smithPrice(before,'upgrade',0,state.act)
      assert.ok(price>0)
      assert.ok((await upgrade.textContent()).includes('◆ '+price))
      if(touch)await upgrade.tap()
      else await upgrade.click()
      await page.waitForFunction(n=>document.querySelector('.qm-level strong')?.textContent.startsWith('+'+n),level+1)
      assert.ok(inv.rev>before.rev)
      assert.ok(inv.kit>before.kit)
      assert.equal(inv.gear[0].level,level+1)
      assert.equal(inv.coins,balance+6-price)
      await shot('post-claim-upgrade');await close()
      await camp.depart()
      assert.equal(state.zone,2)
      assert.equal(camp.choices.length,1)
      assert.equal(inv.gear[0].level,level+1)
      assert.ok(state.players[0].runes&(1<<rune))
      assert.deepEqual(errors,[])
      console.log('camp → pack → shop → smith → dual-edge confirmation → revise → reroll → skip → rune → upgrade → ready → zone 2 OK',touch?'touch':'desktop')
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
