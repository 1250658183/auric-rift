// Production UI and protocol, isolated loopback build. Only the child fixture
// shortens combat and grants spending money. Shops, slots and drafts are real.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {mkdtemp,rm,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {buildSite} from '../build.mjs'
import {Run} from '../server/run.js'
import {grantCoins} from '../server/loot.js'
import {branches} from '../shared/forks.js'

if(process.argv[2]==='fixture'){
  const step=Run.prototype.step
  Run.prototype.step=function(inputs){
    if(this.phase!=='play'||!this.solo)return step.call(this,inputs)
    if(this.wait||this.paused)return
    this.enemies=[];this.queue=[];this.time+=1/60;this.t++
    this.elapsed=(this.elapsed||0)+1
    // The shop test moved the selected gun to slot three. Equip it on
    // leaving camp in the isolated fixture so its actual HUD is exercised.
    const showing=Object.keys(this.players[0].forks).length>0
    if(showing)this.players[0].gun=2
    if(this.elapsed<(showing?160:68))return
    this.elapsed=0
    const boss=this.group===2
    this.group=boss?4:2;this.site=boss?4:1
    grantCoins(this.players[0],150)
    this.forge(boss)
  }
  Object.assign(process.env,{PORT:'0',HOST:'127.0.0.1',PREFIX:'/rift/',NODE_ENV:'test'})
  await import('../server/main.js')
}else{
  const temp=await mkdtemp(join(tmpdir(),'auric-mods-')),out=process.env.OUT
  let browser,server
  async function run(url,touch){
    const name=touch?'touch':'desktop',errors=[],choices=[],gun=touch?12:0
    const [a,b]=branches(gun)
    const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1440,height:900},hasTouch:touch,isMobile:touch})
    page.setDefaultTimeout(20000)
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(()=>localStorage.setItem('auric-profile-1',JSON.stringify({hero:0,loadout:[0,12,2],mute:true,quality:'low'})))
    let s
    page.on('websocket',ws=>{
      ws.on('framereceived',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='state')s=m
      })
      ws.on('framesent',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='choice')choices.push(m)
      })
    })
    const me=()=>s.players[0]
    const press=selector=>touch?page.tap(selector):page.click(selector)
    const visit=kind=>press('#campNav [data-camp="'+kind+'"]')
    const option=id=>'[data-fork="'+id+'"]'
    const gunButton=id=>'[data-fork-gun="'+id+'"]'
    const shot=async id=>{
      if(!out)return
      if(id!=='error')await page.locator('#panel').evaluate(panel=>panel.scrollTop=0)
      await page.screenshot({path:join(out,name+'-'+id+'.png'),animations:'disabled'})
    }
    const open=async()=>{
      await visit('blessing')
      await page.waitForSelector('#forkToggle')
    }
    const review=async()=>{
      const errors=await page.evaluate(()=>{
        const elements=document.querySelectorAll('#panel,#forgeForks,#forgeForks button,.forkFoot,.forkPaths,.forkGuns')
        return [...elements].filter(b=>b.scrollWidth>b.clientWidth+2||b.matches('button')&&b.clientHeight<42).map(b=>b.outerHTML.slice(0,120))
      })
      assert.deepEqual(errors,[])
    }
    const next=async(index,boss)=>{
      await page.waitForSelector('#campNav:not([hidden])')
      assert.equal(s.phase,'forge')
      assert.equal(s.act,index)
      assert.equal(s.cleared,boss)
      await open()
      assert.equal(await page.locator('#forgeForks[data-pending]').count(),0)
      assert.equal(await page.getAttribute('#forkToggle','aria-expanded'),'false')
      await press('#forkToggle')
      await press(gunButton(gun))
      await review()
    }
    const pending=async id=>assert.equal(await page.getAttribute(option(id),'aria-pressed'),'true')
    try{
      await page.goto(url)
      await press('#solo')
      await next(0,false)
      const firstKit=me().kit
      await press(option(a.id))
      await pending(a.id)
      await press(gunButton(2))
      assert.ok((await page.textContent('#forkSummary')).includes(a.name))
      await press(option(branches(2)[1].id))
      assert.ok(!(await page.textContent('#forkSummary')).includes(a.name))
      await press('#forkKeep')
      assert.equal(await page.locator('#forgeForks[data-pending]').count(),0)
      await press(gunButton(gun))
      await press(option(a.id))
      await shot('select')
      const rev=me().offerRev
      await press('#reroll')
      await page.waitForSelector('#reroll[aria-busy=false]')
      assert.ok(me().offerRev>rev)
      await pending(a.id)
      await press('#close')
      await visit('spoils')
      const slot=me().loadout.indexOf(gun)
      await page.locator('.qm-picker .qm-slot').nth(slot).click()
      await page.getByText('换至 3 号位',{exact:true}).click()
      await page.waitForFunction(name=>document.querySelectorAll('.qm-picker strong')[2]?.textContent===name,touch?'蜂巢':'风隼')
      await press('#close')
      await open()
      await pending(a.id)
      assert.equal(me().loadout[2],gun)
      const latest=me().kit
      assert.ok(latest>firstKit)
      await press('#forkToggle')
      await shot('summary')
      await press('#skipDraft')
      await page.waitForSelector('#campNav',{state:'hidden'})
      assert.equal(choices.length,1)
      assert.deepEqual(choices[0].fork,{gun,id:a.id,kit:latest})
      assert.equal(me().forks[gun],a.id)
      await page.locator('#gun').filter({hasText:a.name}).waitFor({state:'visible'})
      if(!touch)assert.ok((await page.textContent('#gun')).includes(a.short))
      else assert.ok(await page.evaluate(()=>{
        const gun=document.querySelector('#gun').getBoundingClientRect()
        return [...document.querySelectorAll('#pad button')].every(el=>{
          const r=el.getBoundingClientRect()
          return r.left>=gun.right||r.right<=gun.left||r.bottom<=gun.top||r.top>=gun.bottom
        })
      }),'touch controls overlap the active weapon HUD')
      if(out)await page.screenshot({path:join(out,name+'-hud.png'),animations:'disabled'})
      await next(0,true)
      assert.ok(await page.isDisabled(option(a.id)))
      await press(option(b.id))
      await pending(b.id)
      await press('#forkStock')
      assert.equal(await page.getAttribute('#forkStock','aria-pressed'),'true')
      await press('#forkToggle')
      await press('#skipDraft')
      await page.waitForSelector('#routePage:not([hidden])')
      assert.match(await page.textContent('#forkSummary'),/→ 原版/)
      await press('#revise')
      await press('#skipDraft')
      await press('[data-route="2"]')
      await shot('restore')
      const kit=me().kit
      await press('#pick')
      await page.waitForSelector('#campNav',{state:'hidden'})
      assert.equal(choices.length,2)
      assert.deepEqual(choices[1].fork,{gun,id:'stock',kit})
      assert.equal(choices[1].route,2)
      await next(1,false)
      assert.equal(me().forks[gun],undefined)
      assert.ok(await page.isDisabled('#forkStock'))
      await press(option(a.id))
      await press('#close')
      await visit('peddler')
      await page.locator('.qm-tabbar button').filter({hasText:/3 ·/}).click()
      const buy=page.locator('.qm-stock').filter({hasNot:page.locator('.qm-name').filter({hasText:touch?'蜂巢':'风隼'})})
        .locator('.qm-buy').filter({hasText:/^替换 /}).first()
      if(touch)await buy.tap()
      else await buy.click()
      await press('.qm-stock[data-confirm=true] .qm-buy')
      await page.getByText(/售罄/).first().waitFor()
      await press('#close')
      await open()
      assert.ok(!me().loadout.includes(gun))
      assert.match(await page.textContent('#forkSummary'),/已换下/)
      await press('#skipDraft')
      await page.waitForSelector('#campNav',{state:'hidden'})
      assert.equal(choices.length,3)
      assert.ok(!('fork' in choices[2]))
      assert.deepEqual(errors,[])
      console.log(name,'normal camp, reroll, slot swap, guardian engraving, restore and replacement OK')
    }catch(error){
      await shot('error')
      console.error(name,s?.phase,s?.act,errors)
      throw error
    }finally{await page.close()}
  }
  try{
    if(out)await mkdir(out,{recursive:true})
    await buildSite({outdir:join(temp,'public'),git:()=>'? fixture'})
    server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{cwd:temp,stdio:['ignore','pipe','inherit']})
    const [banner]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url='http://127.0.0.1:'+banner.toString().match(/port: (\d+)/)[1]+'/rift/'
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
      (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
      args:['--disable-background-networking','--disable-sync',...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
    await run(url,true)
    await run(url,false)
  }finally{
    server?.kill()
    await browser?.close()
    await rm(temp,{recursive:true,force:true})
  }
}
