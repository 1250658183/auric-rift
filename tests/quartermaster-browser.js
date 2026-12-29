// Isolated UI and server-transaction check. No browser focus, HTTP server,
// outside assets or public endpoint. This does not certify realtime sockets.
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {maps} from '../shared/maps.js'
import {boons,guns} from '../shared/rules.js'
import {replayArmory} from '../src/quartermaster.js'
import {initKit,beginLootZone,grantCoins,lootState,lootRevision,marketAction,smith} from '../server/loot.js'
import {acceptBoon} from '../server/confluence.js'
import {affixPool,smithPrice} from '../shared/loot.js'

const styles=await Promise.all(['game','quartermaster'].map(name=>readFile('src/'+name+'.css','utf8')))
const avatar=await readFile('media/squad-start.webp','base64')
const {outputFiles}=await build({entryPoints:['src/quartermaster.js'],write:false,bundle:true,
  globalName:'workshop',format:'iife',platform:'browser'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync']})
try{
  await mkdir('proof',{recursive:true})
  for(const [width,height] of [[1440,900],[1024,680],[844,390],[390,844],[320,610]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
    const errors=[]
    page.setDefaultTimeout(5000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>r.abort())
    await page.setContent('<style>'+styles.join('\n')+':root{--squad:url(data:image/webp;base64,'+avatar+')}</style><div id="curtain"><section id="panel" class="wide"></section></div>')
    await page.addScriptTag({content:outputFiles[0].text})
    const p={id:1,online:true,hero:1,mods:boons.map(()=>0),hp:81,sh:10,...maps[0].spawns[0],
      choice:null,options:[],runes:4,crits:7,rank:1,gun:0}
    const room={phase:'forge',players:[p],solo:false,run:1,act:0,zone:0,epoch:2,time:10,left:27,syncDraft(){},map:maps[0]}
    initKit(p,[0,1,2]);beginLootZone(room,p);grantCoins(p,200)
    p.gear[0]={gun:0,level:1,rarity:3,affix:affixPool(0,3)[0]}
    p.gear[1]={gun:1,level:1,rarity:2,affix:2}
    for(const i of [0,3,4,21,25])acceptBoon(p,i)
    p.shareable=[0]
    const sync=async()=>page.evaluate(({player,inventory})=>{
      menu.g.me=player;menu.g.inventory=inventory;menu.g.state.players=[player]
      workshop.refreshQuartermaster(menu)
    },{player:p,inventory:{...lootState(p),rev:lootRevision(p),run:room.run,epoch:room.epoch}})
    await page.evaluate(()=>{
      window.outbox=[]
      window.menu={mode:'',g:{online:true,opts:{records:{runs:3},tuning:1},save(){},send(body){outbox.push(body)},
        state:{phase:'forge',solo:false,zone:0,epoch:2,time:10,left:27,run:1}},
        open(mode,title){
          this.mode=mode
          const panel=document.getElementById('panel')
          panel.innerHTML='<button id="close">×</button><h2></h2>'
          panel.querySelector('h2').textContent=title
        }}
    })
    await sync()
    const action=async expected=>{
      const list=await page.evaluate(()=>outbox.splice(0))
      assert.equal(list.length,1)
      const [m]=list
      assert.equal(m.action,expected);assert.equal(m.kit,p.kit);assert.equal(m.epoch,room.epoch)
      assert.equal(m.type==='smith'?smith(room,p,m.action,m.slot,m.other):marketAction(room,p,m),true,expected)
      await sync()
    }
    const shot=async name=>{
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('#panel,.qm-slot,.qm-stock,.qm-choice,button')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className+': '+(n.scrollWidth-n.clientWidth)))
      assert.deepEqual(overflow,[],name+' '+width+' '+overflow)
      if(width===1440||width===390)await page.screenshot({path:'proof/quartermaster-'+width+'-'+name+'.png',animations:'disabled'})
    }
    await page.evaluate(()=>workshop.spoils(menu))
    await shot('pack')
    assert.equal(await page.locator('.qm-slot').count(),3)
    await page.getByText('换至 2 号位').click();await action('swap')
    await page.locator('.qm-slot').first().click()
    await page.getByText('换至 2 号位').click();await action('swap')
    await page.evaluate(()=>workshop.peddler(menu))
    assert.equal(await page.locator('.qm-stock').count(),6)
    await shot('peddler')
    const buy=page.locator('.qm-stock .qm-buy')
    await buy.nth(1).click()
    assert.equal(await page.evaluate(()=>outbox.length),0)
    await buy.nth(1).click();await action('buy')
    assert.match(await buy.nth(1).textContent(),/售罄/)
    await page.getByText('刷新货架').click();await action('refresh')
    await page.evaluate(()=>workshop.smithy(menu))
    await shot('smithy')
    // Eligibility, price, replacement and acknowledgement must agree with
    // the authority even after a player has claimed the camp reward.
    p.choice=0;p.campReady=true
    await sync()
    for(const mode of ['element','reload']){
      const balance=p.coins,button=page.locator('[data-action='+mode+']')
      await button.click()
      await action(mode)
      assert.equal(p.resonance.mode,mode)
      assert.deepEqual(p.resonance.slots,[0,1])
      assert.equal(p.coins,balance-smithPrice(p,mode))
      assert.equal(await button.isDisabled(),true)
      const active=page.locator('.qm-lesson[data-state=active]')
      assert.match(await active.innerText(),mode==='element'?/无需切枪/:/后台装满/)
      await shot(mode)
    }
    await page.getByText('重铸词缀').first().click()
    await action('recast');assert.equal(await page.locator('.qm-choice:visible').count(),2)
    await page.getByText('保留原词缀',{exact:true}).click();await action('keep')
    await page.getByText('重铸词缀').first().click();await action('recast')
    await page.getByText('替换为新词缀').click();await action('accept')
    await page.evaluate(()=>{menu.g.state.phase='lobby';workshop.talents(menu)})
    const stars=page.locator('.qm-star')
    assert.equal(await stars.count(),16)
    assert.equal(await stars.nth(1).getAttribute('aria-disabled'),'true')
    await stars.nth(3).evaluate(b=>b.click())
    assert.equal(await page.evaluate(()=>outbox.length),0)
    for(let i=0;i<4;i++)await stars.nth(i).click()
    assert.equal(await page.evaluate(()=>menu.g.opts.tree),4)
    assert.equal(await stars.nth(4).getAttribute('aria-disabled'),'true')
    await stars.nth(4).evaluate(b=>b.click())
    assert.deepEqual(await page.evaluate(()=>outbox.map(m=>[m.type,m.tree])),[['tree',1],['tree',2],['tree',3],['tree',4]])
    await shot('talents')
    await page.getByText('方案二').click()
    await stars.nth(4).click()
    await page.getByText('方案三').click()
    await stars.nth(12).click()
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.trees),[4,5,125])
    await page.getByText('方案一').click()
    assert.equal(await page.evaluate(()=>menu.g.opts.tree),4)
    await stars.nth(3).click()
    assert.equal(await page.evaluate(()=>menu.g.opts.tree),3)
    await page.getByText('重置本方案').click()
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.trees),[0,5,125])
    await page.locator('.qm-legacy summary').click()
    await page.getByText('重置为标准调校').click()
    assert.equal(await page.evaluate(()=>menu.g.opts.tuning),0)
    await page.evaluate(()=>{menu.g.state.phase='lobby';workshop.armory(menu)})
    assert.equal(await page.locator('.qm-slots button[data-start]').textContent(),'2 · 熔脉')
    await shot('catalog')
    const cards=page.locator('.qm-library button')
    assert.equal(await cards.count(),18)
    await cards.nth(11).click()
    await page.getByText('保存配装',{exact:true}).click()
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.loadout),[11,1,2])
    await page.getByText('2 · 熔脉',{exact:true}).click()
    await cards.nth(11).click()
    await page.getByText('保存配装',{exact:true}).click()
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.loadout),[1,11,2])
    await page.getByText('恢复初始武器').click()
    await page.getByText('保存配装',{exact:true}).click()
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.loadout),[0,1,2])
    const filters=page.locator('.qm-filters button')
    const active=()=>page.locator('.qm-library button:visible').evaluateAll(nodes=>nodes.map(n=>+n.dataset.gun))
    const selected=()=>page.locator('.qm-slots button').evaluateAll(nodes=>nodes.map(n=>n.textContent.split(' · ')[1]))
    const save=page.getByText('保存配装',{exact:true})
    await filters.nth(1).click()
    assert.deepEqual(await active(),[12,13,14,15,16,17])
    await cards.nth(14).click()
    const details=await page.locator('.qm-catalog .qm-weapon').textContent()
    assert.match(details,/0\.68 秒，松手发射/)
    assert.match(details,/V 副射 · 弯月/)
    await shot('new-weapons')
    await filters.nth(2).click()
    assert.deepEqual(await active(),[3,14])
    for(const [index,element] of ['shock','ember','frost'].entries()){
      await filters.nth(index+3).click()
      assert.deepEqual(await active(),guns.filter(g=>g.element===element).map(g=>g.id))
    }
    await page.getByText('霜线',{exact:true}).click()
    assert.deepEqual(await selected(),['风墙','弦月','双汐'])
    await page.getByText('蜂火',{exact:true}).click()
    assert.deepEqual(await selected(),['烽灯','蜂巢','蚀刻'])
    await save.click()
    assert.deepEqual(await page.evaluate(()=>outbox.at(-1)),{type:'loadout',loadout:[13,12,16]})
    const seed=page.getByLabel('六位武装挑战码'),roll=page.getByText('随机武装挑战',{exact:true})
    await roll.click()
    const first=await seed.inputValue(),initial=replayArmory(first)
    assert.match(first,/^\d{6}$/)
    assert.equal(await seed.getAttribute('data-matched'),'')
    assert.deepEqual(await selected(),initial.map(id=>guns[id].name))
    assert.ok(initial.every(id=>![13,12,16].includes(id)))
    await roll.click()
    const next=replayArmory(await seed.inputValue())
    assert.ok(next.every(id=>!initial.includes(id)))
    await seed.fill('13')
    assert.equal(await seed.getAttribute('data-matched'),null)
    await page.getByText('复现',{exact:true}).click()
    assert.match(await page.locator('.qm-save .qm-status').textContent(),/六位数字/)
    assert.deepEqual(await selected(),next.map(id=>guns[id].name))
    await seed.fill(first)
    await seed.press('Enter')
    assert.deepEqual(await selected(),initial.map(id=>guns[id].name))
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.loadout),[13,12,16])
    await save.click()
    assert.deepEqual(await page.evaluate(()=>outbox.at(-1)),{type:'loadout',loadout:initial})
    await seed.fill('000000')
    await page.getByText('复现',{exact:true}).click()
    assert.deepEqual(await selected(),replayArmory('000000').map(id=>guns[id].name))
    await page.evaluate(()=>{menu.mode='';workshop.armory(menu)})
    assert.equal(await seed.inputValue(),'000000')
    assert.deepEqual(await selected(),initial.map(id=>guns[id].name))
    await page.evaluate(()=>{menu.g.online=false;workshop.refreshQuartermaster(menu)})
    await roll.click()
    assert.equal(await save.getAttribute('aria-disabled'),'true')
    await save.evaluate(b=>b.click())
    assert.deepEqual(await page.evaluate(()=>menu.g.opts.loadout),initial)
    assert.deepEqual(errors,[])
    await page.close()
    console.log('OK',width,height)
  }
}finally{await browser.close()}
