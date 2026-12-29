// Exercise the real HTTP/WS, lazy menus and WebGL client. Only the private
// child process shortens combat. No debug command or fixture in shipped code.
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
import {giveOffers,claimOffer} from '../server/loot.js'

if(process.argv[2]==='fixture'){
  const step=Run.prototype.step
  Run.prototype.step=function(inputs){
    if(this.solo&&this.phase==='play'&&!this.wait&&!this.paused&&this.t>=48&&!this.firstCamp){
      this.firstCamp=true
      this.enemies=[];this.queue=[];this.group=2;this.site=1;this.visited|=2
      // The touch pilot swaps away from the trial weapon before the camp.
      const p=this.players[0]
      if(this.hiveTrial&&p.hero===1){
        const [other]=giveOffers(this,p,'elite',p)
        assert.ok(claimOffer(this,p,other.id,0))
      }
      this.forge(false)
      return
    }
    return step.call(this,inputs)
  }
  Object.assign(process.env,{PORT:'0',HOST:'127.0.0.1',PREFIX:'/rift/',NODE_ENV:'test'})
  await import('../server/main.js')
}else{
  const temp=await mkdtemp(join(tmpdir(),'auric-hive-ui-')),out=process.env.OUT
  const personal=[13,2,3],profile='auric-profile-1',errors=[]
  let server,browser,base
  const open=async(width,height,touch=false)=>{
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'})
    page.setDefaultTimeout(25000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.addInitScript(({profile,personal,touch})=>localStorage.setItem(profile,JSON.stringify({hero:touch?1:2,loadout:personal,mute:true,quality:'low'})),{profile,personal,touch})
    return page
  }
  async function shot(page,name){
    if(out)await page.screenshot({path:join(out,name+'.png'),animations:'disabled'})
  }
  async function layout(page,selector){
    const failures=await page.evaluate(selector=>{
      const issues=[]
      for(const b of document.querySelectorAll('#panel,'+selector)){
        const box=b.getBoundingClientRect()
        if(b.scrollWidth>b.clientWidth+2||box.left<0||box.right>innerWidth+1)issues.push(b.id||b.className)
      }
      return issues
    },selector)
    assert.deepEqual(failures,[])
  }
  async function invite(){
    const host=await open(1280,800),guest=await open(390,844,true)
    try{
      await host.goto(base+'?trial=hive')
      await host.click('#hiveHost')
      await host.waitForSelector('#roomCode')
      const code=await host.textContent('#roomCode')
      await guest.goto(base+'?room='+code)
      await guest.tap('#confirm')
      await guest.waitForSelector('#roomCode')
      for(const page of [host,guest]){
        assert.match(await page.textContent('#dialogTitle'),/蜂巢试炼/)
        assert.equal(await page.locator('#kitPick').count(),0)
        assert.equal(await page.textContent('#roomCode'),code)
      }
      await shot(host,'invitation')
    }finally{await guest.close();await host.close()}
  }
  async function run(touch,branch){
    const page=await open(touch?844:1440,touch?390:900,touch)
    const press=selector=>touch?page.tap(selector):page.click(selector)
    const trial=!!branch,name=branch||'standard',choices=[]
    let state,initial
    page.on('websocket',ws=>{
      ws.on('framereceived',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='state'){state=m;if(m.phase==='play')initial??=m.players[0]}
      })
      ws.on('framesent',({payload})=>{
        const m=JSON.parse(payload)
        if(m.type==='choice')choices.push(m)
      })
    })
    try{
      await page.goto(base+(trial&&!touch?'?trial=hive':''))
      if(touch){
        await press('#armory')
        await press('[data-gun="12"]')
        const draft=await page.locator('.qm-slots').textContent()
        await press('#hiveOpen')
        await press('#close')
        assert.equal(await page.locator('.qm-slots').textContent(),draft)
        await press('#hiveOpen')
      }
      if(trial){
        await page.waitForSelector('#hiveSolo:enabled')
        await layout(page,'.hivePaths article,.hiveLaunch button')
        await shot(page,name+'-rules')
      }
      await press(trial?'#hiveSolo':'#solo')
      await page.waitForSelector('#campNav:not([hidden])')
      assert.equal(state.phase,'forge')
      assert.equal(!!state.hiveTrial,trial)
      assert.deepEqual(initial.loadout,trial?[12,1,2]:personal)
      if(trial)assert.equal(initial.gun,0)
      if(touch)assert.ok(!state.players[0].loadout.includes(12))
      const blessing=()=>press('[data-camp="blessing"]')
      await blessing()
      await page.waitForSelector('#draftPage')
      if(trial){
        const selected=()=>page.locator('.hiveOptions [aria-pressed=true]').getAttribute('data-hive')
        assert.equal(await selected(),'swarm')
        if(touch)assert.match(await page.textContent('.hiveDetail'),/仅对蜂巢生效，重新装备后启用/)
        await page.waitForSelector('#toast',{state:'hidden'})
        await layout(page,'.hiveFork,.hiveOptions button,.gift')
        const pick='.hiveOptions [data-hive="'+branch+'"]'
        const unobstructed=await page.locator('.hiveOptions button').evaluateAll(buttons=>buttons.every(button=>{
          const r=button.getBoundingClientRect()
          return r.height>=44&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }))
        assert.ok(unobstructed,'all three trial choices must be reachable')
        await press(pick)
        assert.equal(await selected(),branch)
        await shot(page,name+'-choice')
        await press('#close')
        await press('[data-camp=smithy]')
        await page.waitForSelector('.qm-workbench')
        await press('#close')
        await blessing()
        assert.equal(await selected(),branch)
        const rev=state.players[0].offerRev
        await press('#reroll')
        await page.waitForSelector('#reroll[aria-busy=false]')
        assert.ok(state.players[0].offerRev>rev)
        assert.equal(await selected(),branch)
      }else assert.equal(await page.locator('.hiveFork').count(),0)
      if(branch==='drill')await press('#skipDraft')
      else{
        await press('#pick')
        if(await page.locator('#pick').filter({hasText:'再次确认'}).count())await press('#pick')
      }
      await page.waitForSelector('#campNav',{state:'hidden'})
      assert.equal(state.phase,'play')
      assert.equal(choices.length,1)
      assert.equal(choices[0].hive,branch)
      assert.equal(state.players[0].hive,branch==='swarm'?undefined:branch)
      assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).loadout,profile),personal)
      console.log(name,'OK',touch?'touch':'desktop')
    }catch(error){
      await shot(page,name+'-error')
      console.error(name,state?.phase,errors)
      throw error
    }finally{await page.close()}
  }
  try{
    if(out)await mkdir(out,{recursive:true})
    await buildSite({outdir:join(temp,'public'),git:()=>'? fixture'})
    server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{cwd:temp,stdio:['ignore','pipe','inherit']})
    const [banner]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    base='http://127.0.0.1:'+banner.toString().match(/port: (\d+)/)[1]+'/rift/'
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
      (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
      args:['--disable-background-networking','--disable-sync',...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
    await invite()
    await run(true,'drill')
    await run(false,'wire')
    await run(false,'swarm')
    await run(false)
    assert.deepEqual(errors,[])
    console.log('Trial invitation, three branches and ordinary expedition passed')
  }finally{
    server?.kill()
    await browser?.close()
    await rm(temp,{force:true,recursive:true})
  }
}
