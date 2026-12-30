// Use a local build. Seed the last elite drop near the first chest. Only
// observe the client: all claims, swaps, choices and shots use real inputs.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {giveOffers} from '../server/loot.js'
import {campSites} from '../shared/camp.js'
import {ground} from '../shared/terrain.js'
import {arsenal as guns} from '../shared/weapons.js'

if(process.argv[2]==='fixture'){
  const {start,step}=Run.prototype
  Run.prototype.start=function(...args){
    this.marketRand=()=>.01 // Keep the test drop off the shop shelf.
    start.apply(this,args)
    const p=this.players[0],chest=campSites(p,this.map,1)[0]
    const x=chest.x+1,z=chest.z+2
    Object.assign(p,{x,y:ground(this.map,x,z),z,yaw:0,pitch:-.72})
  }
  Run.prototype.step=function(inputs){
    if(this.phase==='play'&&!this.wait&&this.t===30&&!this.fixture){
      this.fixture=true
      const p=this.players[0],roll=this.lootRand
      this.lootRand=()=>.999
      const [item]=giveOffers(this,p,'elite',{x:p.x,z:p.z-2,y:p.y})
      this.lootRand=roll
      assert.equal(item.gun,17)
      this.enemies=[];this.queue=[];this.site=1;this.group=2;this.visited=3
      this.forge(false)
      return
    }
    step.call(this,inputs)
  }
  Object.assign(process.env,{HOST:'127.0.0.1',PORT:'0',PREFIX:'/rift/',NODE_ENV:'test'})
  await import('../server/main.js')
}else{
  const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'fixture'],{stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const port=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('fixture startup timed out')),30000)
      server.once('exit',()=>{clearTimeout(timer);reject(Error('fixture exited'))})
      server.stdout.on('data',chunk=>{
        const port=chunk.toString().match(/port: (\d+)/)?.[1]
        if(port){clearTimeout(timer);resolve(port)}
      })
    })
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--enable-gpu','--no-proxy-server','--disable-background-networking']})
    for(const touch of [false,true]){
      const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch?{width:844,height:390}:{width:1280,height:800}})
      page.setDefaultTimeout(15000)
      const press=selector=>touch?page.tap(selector):page.click(selector)
      await page.addInitScript(()=>localStorage.setItem('auric-profile-1',JSON.stringify({mute:true,quality:'low',hero:0,loadout:[0,1,2]})))
      const errors=[]
      page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
      await page.route('**/game.js*',async route=>{
        const response=await route.fetch()
        const body=(await response.text()).replace(/new \w+;\s*$/,'window.qa=$&')
        await route.fulfill({response,body})
      })
      await page.goto('http://127.0.0.1:'+port+'/rift/')
      await press('#solo')
      await page.locator('#play').waitFor()
      await page.waitForFunction(()=>window.qa?.state?.phase==='forge'||document.querySelector('#ready:enabled'))
      if(await page.isVisible('#ready'))await press('#ready')
      await page.waitForFunction(()=>qa.state.phase==='forge'&&qa.view.loot.target?.gun===17)
      const equipped=async(slot,id)=>{
        await page.waitForFunction(([slot,id])=>{
          const p=qa.state.players[0],models=qa.view.arms.root.children.filter(c=>c.visible&&c.userData.catalog!=null)
          return !p.swap&&p.gun===slot&&p.loadout[slot]===id&&models.length===1&&models[0].userData.catalog===id&&
            Number(document.querySelector('#gun strong')?.textContent)===p.ammo[slot]
        },[slot,id])
        assert.ok((await page.textContent('#gun')).includes(guns[id].name))
      }
      await equipped(0,0)
      if(touch)await page.tap('[data-loot=take]')
      else await page.keyboard.press('e')
      await page.waitForFunction(()=>qa.me.loadout[1]===17)
      await equipped(0,0)
      if(touch)await press('[data-key=swap]')
      else await page.keyboard.press('2')
      await equipped(1,17)
      const fire=()=>touch?press('[data-key=fire]'):page.mouse.click(640,400)
      const full=await page.evaluate(()=>qa.state.players[0].ammo[1])
      await fire()
      await page.waitForFunction(full=>qa.view.here.ammo<full&&Number(document.querySelector('#gun strong').textContent)<full,full)
      await page.waitForFunction(full=>qa.state.players[0].shots>0&&qa.state.players[0].ammo[1]<full,full)
      if(touch)await press('[data-key=reload]')
      else await page.keyboard.press('r')
      await page.waitForFunction(()=>qa.view.here.reload>0)
      await page.waitForFunction(full=>qa.state.players[0].ammo[1]===full,full)
      await equipped(1,17)
      if(touch)await press('[data-key=swap]')
      else await page.mouse.wheel(0,100)
      await equipped(0,0)
      if(touch)await press('[data-key=sidearm]')
      else await page.keyboard.press('3')
      await equipped(2,18)
      assert.match(await page.textContent('#gun'),/∞/)
      if(!touch)await page.screenshot({path:'proof/sidearm.png'})
      await fire()
      await page.waitForFunction(()=>qa.state.players[0].ammo[2]<12)
      if(touch){
        await press('[data-key=swap]')
        await equipped(0,0)
        await press('[data-key=swap]')
      }else{
        await page.waitForTimeout(160) // wheel debounce is 135 ms
        await page.mouse.wheel(0,-100)
        await equipped(0,0)
        await page.mouse.click(640,400)
        await page.waitForTimeout(160)
        await page.mouse.wheel(0,-100)
      }
      await equipped(1,17)
      if(touch)await press('#campNav [data-camp=blessing]')
      else await page.keyboard.press('h')
      await press('#draftPage .gift[data-boon-kind=common]')
      await press('#pick')
      await page.locator('#campReady:visible').waitFor()
      if(touch)await press('[data-key=alt]')
      else await page.keyboard.press('v')
      await page.waitForFunction(()=>qa.view.here.alt&&qa.state.players[0].lastAlt)
      const before=await page.evaluate(()=>qa.state.players[0].shots)
      if(!touch)await page.mouse.down()
      if(touch)await press('#campReady')
      else await page.keyboard.press('p')
      await page.waitForFunction(()=>qa.state.phase==='play'&&qa.active()&&qa.state.players[0].swap===0)
      await equipped(1,17)
      await page.waitForTimeout(300)
      if(!touch)await page.mouse.up()
      const [shots,ammo]=await page.evaluate(()=>[qa.state.players[0].shots,qa.state.players[0].ammo[1]])
      assert.equal(shots,before)
      assert.equal(ammo,await page.evaluate(()=>qa.view.here.capacity))
      await fire()
      await page.waitForFunction(([shots,ammo])=>qa.state.players[0].shots>shots&&qa.state.players[0].ammo[1]<ammo,[shots,ammo])
      assert.deepEqual(errors,[])
      console.log(touch?'touch':'desktop','pickup, server-confirmed camp fire, reload, three rendered weapons, alt, camp exit and confirmed shot passed')
      await page.close()
    }
  }finally{await browser?.close();server.kill()}
}
