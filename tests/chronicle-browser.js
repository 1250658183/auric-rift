// Fast-forward between actual intermissions on a private loopback fixture.
// The server in production never installs these hooks.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {watchCamp} from './camp-transition.js'
import {storySpawn} from '../server/chronicle.js'
import {tales} from '../src/tales.js'
import {resolution} from '../shared/chronicle.js'

if(process.argv[2]==='fixture'){
  const start=Run.prototype.start,step=Run.prototype.step
  Run.prototype.start=function(tier){
    this.firstStory=0
    start.call(this,tier)
  }
  Run.prototype.step=function(inputs){
    if(this.phase!=='play'||!this.solo)return step.call(this,inputs)
    if(this.paused)return
    const key=this.run+'-'+this.act
    if(this.stageKey!==key){
      this.stageKey=key;this.deadline=this.t+145
      this.enemies=[];this.queue=[];this.group=2;this.site=1
      const p=this.players[0]
      const e=this.spawn('guard',false,{x:p.x+1.8,z:p.z-13})
      e.phase='move';e.progress=0
      storySpawn(this,e)
    }
    this.time+=1/60;this.t++
    if(this.t<this.deadline)return
    this.story.mark=this.story.until=0
    this.story.done|=1<<this.zone;this.story.won|=1<<this.zone
    this.enemies=[]
    if(this.act<3)this.forge(true)
    else {this.ending='forge';this.phase='won'}
  }
  Object.assign(process.env,{PORT:'0',HOST:'127.0.0.1',PREFIX:'/rift/'})
  await import('../server/main.js')
}else{
  const touch=process.env.TOUCH==='1'
  const out=process.env.OUT||'proof/letters'+(touch?'-touch':'')
  mkdirSync(out,{recursive:true})
  const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [banner]=await once(server.stdout,'data',{signal:AbortSignal.timeout(12000)})
    const port=banner.toString().match(/port: (\d+)/)[1]
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:process.platform==='darwin'?
      ['--enable-gpu','--use-angle=metal']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
    const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1440,height:900},hasTouch:touch,isMobile:touch})
    page.setDefaultTimeout(22000)
    const errors=[]
    let state
    page.on('pageerror',e=>errors.push(e.message))
    const camp=watchCamp(page,touch,data=>{
      if(data.type==='state')state=data
    })
    const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:91})
    try{
      await page.goto('http://127.0.0.1:'+port+'/rift/')
      await page.evaluate(()=>localStorage.setItem('auric-profile-1',JSON.stringify({hero:1,loadout:[13,12,16],mute:true})))
      await page.reload()
      await page.click('#solo')
      await page.waitForSelector('#storyGoal:not(:empty)')
      await page.waitForSelector('#dispatch:not([hidden])')
      assert.match(await page.textContent('#speaker'),/借灯人/)
      await page.waitForTimeout(370)
      await shot('beacon')
      if(touch){
        const separate=await page.evaluate(()=>{
          const box=id=>document.getElementById(id).getBoundingClientRect()
          return box('pack').right<box('mission').left&&box('dispatch').bottom<box('announce').top
        })
        assert.ok(separate,'story and combat prompts must not cover other HUD controls')
      }
      const votes=[2,1,2]
      for(let i=0;i<3;i++){
        await page.waitForSelector('#campNav:not([hidden])')
        if(touch)await page.tap('[data-camp=blessing]')
        else await page.keyboard.press('h')
        await page.waitForSelector('#skipDraft')
        await page.click('#skipDraft')
        await page.waitForSelector('#routePage:not([hidden])')
        assert.equal(state.act,i)
        assert.deepEqual(state.story.choices,votes.slice(0,i))
        const choice=tales[0].decisions[i]
        assert.ok((await page.textContent('.ballot')).includes(choice.question))
        assert.equal(await page.locator('[data-route]').count(),2)
        await page.click('[data-route="'+votes[i]+'"]')
        assert.equal(await page.getAttribute('[data-route="'+votes[i]+'"]','aria-pressed'),'true')
        await shot('choice-'+i)
        await page.click('#pick')
        const ballot=await camp.claimed()
        assert.equal(ballot.route,votes[i])
        assert.equal(state.players[0].vote,votes[i])
        assert.equal(state.act,i)
        assert.equal(camp.choices.length,i+1)
        await camp.depart()
        assert.equal(state.act,i+1)
      }
      await page.waitForSelector('#resultArchive')
      assert.deepEqual(state.story.choices,votes)
      const ending=tales[0].endings[resolution(state.story)]
      assert.ok((await page.textContent('#panel')).includes(ending.text))
      await shot('ending')
      await page.click('.runInfo summary')
      const info=await page.inputValue('.runInfo textarea')
      assert.ok(info.includes('胜利')&&info.includes(touch?'触控':'键鼠'))
      assert.ok(!info.includes(state.code)&&!info.includes(state.players[0].name))
      assert.ok(await page.locator('#panel').evaluate(p=>p.scrollWidth<=p.clientWidth+1))
      await shot('run-info')
      await page.click('#resultArchive')
      await page.waitForSelector('.archiveLeaf')
      await page.click('.archiveLeaf summary')
      assert.ok((await page.textContent('.archiveLeaf[open]')).includes(ending.text))
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('auric-profile-1')).letters),4)
      await shot('archive')
      await page.click('#close')
      await page.click('#retry')
      await page.waitForFunction(()=>document.getElementById('storyGoal').textContent.includes('无声车队'))
      assert.equal(state.story.id,1)
      assert.deepEqual(errors,[])
      console.log('Story HUD → three votes → hidden ending → archive → new lead OK',touch?'touch':'desktop')
    }catch(error){
      await shot('error');console.error(state?.phase,state?.act,errors);throw error
    }
  }finally{server.kill();await browser?.close()}
}
