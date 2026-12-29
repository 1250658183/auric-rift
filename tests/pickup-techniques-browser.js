// Run from the checkout with node tests/pickup-techniques-browser.js.
// Real FieldCard + controls, isolated DOM. This exercises reading and input
// geometry, not whether a first-time player successfully triggers a combo.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const out=process.env.OUT||'proof/pickup-techniques'
await mkdir(out,{recursive:true})
const html=await readFile('src/index.html','utf8')
const play=html.match(/<section id="play" hidden>[\s\S]+?<\/section>/)[0].replace('id="play" hidden','id="play"')
const styles=await Promise.all(['game','quartermaster','field-card','sanctum'].map(file=>readFile('src/'+file+'.css','utf8')))
const source=await build({
  bundle:true,write:false,target:'es2022',
  stdin:{resolveDir:process.cwd(),contents:`
import {FieldCard} from './src/field-card.js'
import {Controls,touch} from './src/controls.js'
import {branches,branch} from './shared/forks.js'
import {fieldTechniques} from './src/field-techniques.js'
import {decorate} from './src/icons.js'
import {PerspectiveCamera,Vector3} from 'three'
import {maps} from './shared/maps.js'
import {boons,EYE} from './shared/rules.js'
import {guns} from './shared/weapons.js'
import {groundPosition} from './shared/ground-loot.js'
import {affixes,affixPool,rarities,weaponTrait,weaponTraitPool} from './shared/loot.js'

decorate()
document.querySelector('[data-key=mark]').hidden=false
const player={...maps[0].spawns[0],id:'local',kit:3,gun:0,loadout:[0,1,2],online:true,hp:100,
  mods:boons.map(()=>0),gear:[0,1,2].map(gun=>({gun,rarity:0,level:0,affix:0}))}
const ground=groundPosition(maps[0],{...player,y:player.y+.5,z:player.z-2})
const pin=new Vector3(ground.x,ground.y+.32,ground.z)
const cam=new PerspectiveCamera(70,innerWidth/innerHeight,.05,280)
cam.position.set(player.x,player.y+EYE,player.z)
const state={run:1,epoch:2,code:'local',time:2,phase:'play',zone:0,drops:[],players:[player]}
const item={ground,id:7,gun:12,level:1,affix:3,rarity:1,expires:60}
const inventory={run:1,epoch:2,kit:player.kit,offers:[item]}
const active=new FieldCard()
const sent=[],game={state,me:player,online:true,menu:{},inventory,view:{cam},send:m=>sent.push(m),
  gun:0,opts:{},active:()=>true,interactLoot:action=>active.interact(game,action)}
const inputs=new Controls(game)
const text=selector=>document.querySelector(selector)?.innerText
const box=el=>el.getBoundingClientRect()
const overlap=(a,b)=>a.left<b.right&&a.top<b.bottom&&a.right>b.left&&a.bottom>b.top
const check=(ok,msg)=>{if(!ok)throw Error([innerWidth,item.gun,item.rarity,item.affix,msg].join(' / '))}
const center={left:innerWidth/2-16,right:innerWidth/2+16,top:innerHeight/2-16,bottom:innerHeight/2+16}
const controls=[...document.querySelectorAll('#pad button,#stick,#pack,#menu,#campNav')]
function present({gun=12,rarity=1,affix=3,trait,hive,fork,slot=0,trial=false,old=false,dx=0,dy=0,rescue=false,forge=false}={}){
  Object.assign(item,{gun,rarity,affix,trait})
  player.gun=slot;player.hive=hive;state.hiveTrial=trial
  player.forks=fork?{[gun]:fork}:undefined
  state.phase=forge?'forge':'play'
  document.getElementById('campNav').hidden=!forge
  document.getElementById('campTime').textContent='准备 0/4'
  document.getElementById('campWallet').textContent='999 铸币'
  state.players=rescue?[player,{...player,id:'ally',hp:0}]:[player]
  cam.lookAt(pin);cam.rotateX(dy);cam.rotateY(dx);cam.updateMatrixWorld()
  active.present(game,0,[{item,pin}])
  // Archive the old affix-only composition for a visual control. No legacy
  // rendering branch or feature flag is shipped to players.
  if(old){
    const card=document.querySelector('.field-card')
    card.classList.remove('field-weapon')
    card.querySelector('.field-techniques').remove()
  }
}
function inspect(){
  const card=document.querySelector('.field-card:not([hidden])')
  check(card,'no card')
  const r=box(card),range=box(card.querySelector('.field-range'))
  check(!overlap(r,center)&&!overlap(range,center),'reticle covered')
  check(r.left>=0&&r.top>=0&&r.right<=innerWidth&&range.bottom<=innerHeight,'outside viewport')
  for(const el of controls){
    const b=box(el)
    if(!b.width)continue
    check(!overlap(r,b)&&!overlap(range,b),JSON.stringify([el.id||el.dataset.key,b,r]))
  }
  for(const el of card.querySelectorAll('.field-techniques>*,.field-detail,.field-actions button')){
    const b=box(el)
    check(b.left>=r.left&&b.top>=r.top&&b.right<=r.right&&b.bottom<=r.bottom,'clipped '+el.innerText)
    if(el.tagName==='BUTTON'&&touch){
      check(b.width>=44&&b.height>=44,'small button')
      check(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).closest('button')===el,'action covered')
    }
  }
  const id=player.forks?.[item.gun]
  const t=fieldTechniques(item,player.hive,id)
  const expected=branch(item.gun,item.gun===12&&player.hive||id)
  const mod=card.querySelector('.field-fork')
  check(!!mod===!!expected,'conversion leaked or missing')
  if(expected){
    check(text('.field-fork b')===expected.name,'wrong conversion')
    check(mod.innerText.includes(touch?expected.short:expected.tip),'missing instructions')
    const badge=box(mod)
    check(badge.left>=r.left&&badge.right<=r.right&&badge.top>=r.top&&badge.bottom<=r.bottom,'clipped conversion')
    for(const el of card.querySelectorAll('.field-heading>span,.field-name strong,.field-stat,.field-techniques,.field-detail,.field-actions')){
      check(!overlap(badge,box(el)),expected.id+' overlaps '+el.outerHTML.slice(0,64))
    }
  }
  check(text('.field-primary')===t.primary&&text('.field-secondary')===t.secondary,'missing move')
  check(text('.field-techniques kbd')===(touch?'副射':'V'),'wrong binding')
  check(text('.field-techniques small')==='耗 '+t.cost+' 发','wrong cost')
  check(text('.field-techniques').includes(t.name),'wrong move name')
  check(text('.field-detail b')===affixes[item.affix].name,'missing affix')
  if(item.affix)check(text('.field-detail').includes(affixes[item.affix].info),'missing effect')
  const trait=weaponTrait(item),held=weaponTrait(player.gear[player.gun])
  const label=text('.field-trait')
  if(trait)check(label?.includes(trait.name)&&label.includes(trait.short),'wrong fixed trait')
  else if(held)check(label?.includes('失去')&&label.includes(held.name),'lost trait not disclosed')
  else check(!label,'old item gained a trait')
  return {gun:item.gun,trait:item.trait,rarity:item.rarity,affix:item.affix,fork:id,text:card.innerText,bounds:[r.x,r.y,r.width,r.height]}
}
function matrix(){
  const results=[]
  let trialCount=0,traitCount=0
  for(const g of guns){
    for(const [rarity] of rarities.entries())for(const affix of affixPool(g.id,rarity)){
      for(const option of [undefined,...branches(g.id)]){
        const opts={gun:g.id,rarity,affix,fork:option?.id}
        present(opts);results.push(inspect())
        present({...opts,forge:true});inspect()
        for(const trait of weaponTraitPool(g.id,rarity))for(const forge of [false,true]){
          present({...opts,trait,forge});inspect();traitCount++
        }
      }
      const routes=g.id===12?['wire','drill',undefined]:[undefined]
      for(const hive of routes)for(const forge of [false,true]){
        present({gun:g.id,rarity,affix,trial:true,forge,hive});inspect()
        trialCount++
      }
    }
  }
  // Replace the same gun, changing just its fixed trait. Keep the current
  // slot and offer id fixed to exercise the incremental card cache.
  const original=player.gear[0]
  player.gear[0]={gun:0,level:1,rarity:3,affix:6,trait:1}
  for(const trait of [1,2,undefined,5]){
    present({gun:0,rarity:3,affix:6,trait,fork:'relay'});inspect()
    check(!!document.querySelector('[data-loot=take]')===(trait!==1),'wrong identical-gun guard')
  }
  player.gear[0]=original
  // The gear, its id and its location can survive a conversion or a reset.
  // A fork on the held weapon must not change an unrelated drop.
  present({gun:13,fork:'barrage'});inspect()
  player.forks={0:'battery',12:'wire'}
  active.present(game,0,[{item,pin}]);inspect()
  for(const [dx,dy] of [[.15,0],[-.15,0],[0,.15],[0,-.15]]){
    present({dx,dy});inspect()
  }
  present({fork:'drill'})
  const previous=text('.field-stat')
  present({slot:1,fork:'drill'});inspect()
  check(text('.field-stat').includes(guns[1].name)&&text('.field-stat')!==previous,'stale slot')
  present({rescue:true})
  check(!document.querySelector('.field-card:not([hidden])')&&!active.interact(game),'rescue lost')
  present()
  return {rows:results,trialCount,traitCount}
}
// Preserve the device's media queries while copying each rendered card into
// the same sheet. The full viewport screenshots below retain all controls.
function sheet(gun){
  document.querySelector('#sheet')?.remove()
  const root=document.createElement('div')
  root.id='sheet'
  for(const [rarity] of rarities.entries())for(const affix of affixPool(gun,rarity)){
    for(const option of [undefined,...branches(gun)]){
      present({gun,rarity,affix,fork:option?.id})
      root.append(document.querySelector('.field-card:not([hidden])').cloneNode(true))
    }
  }
  document.body.append(root)
  return {x:0,y:0,width:root.offsetWidth,height:root.offsetHeight,scale:1}
}
window.fixture={matrix,present,sent,sheet,reset:()=>active.clear(),command:()=>inputs.command(1)}
`}})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--disable-sync']})
try{
  for(const [width,height,hasTouch] of [[1440,900,false],[844,390,true],[390,844,true]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch,deviceScaleFactor:1})
    const failures=[]
    page.on('pageerror',e=>failures.push(String(e)))
    await page.route('**/*',route=>route.abort())
    await page.setContent(play)
    for(const content of styles)await page.addStyleTag({content})
    await page.addStyleTag({content:`
      #play{background:radial-gradient(ellipse at 80% 20%,#193344,#0c1b26 55%,#0a1520)}
      #play:after{pointer-events:none;content:"";position:absolute;left:50%;top:50%;translate:-50% -50%;
        border-radius:50%;border:1px solid #adfff2;width:14px;height:14px}
      #sheet{position:absolute;left:0;top:0;background:#0c1b26;padding:20px 20px 34px;z-index:1;
        display:grid;grid-template-columns:repeat(3,max-content);gap:32px 18px;width:max-content}
      #sheet .field-card{position:relative;transform:none!important;align-self:start}
      #sheet .field-guide{display:none}
    `})
    await page.addScriptTag({content:source.outputFiles[0].text})
    const prefix=out+'/'+width+'x'+height
    const {rows,trialCount,traitCount}=await page.evaluate(()=>fixture.matrix()).catch(async e=>{
      await page.screenshot({path:prefix+'-failed.png'});throw e
    })
    await writeFile(prefix+'.json',JSON.stringify(rows,null,2)+'\n')
    const card=page.locator('.field-card:not([hidden])')
    if(hasTouch){
      for(const key of ['fire','alt','swap'])await page.locator('[data-key='+key+']').tap()
      await card.locator('.field-secondary').tap({force:true})
    }else{
      await page.keyboard.press('v')
      await page.keyboard.press('2')
    }
    assert.deepEqual(await page.evaluate(()=>fixture.sent),[])
    const cmd=await page.evaluate(()=>fixture.command())
    assert.equal(cmd.gun,1)
    assert.equal(cmd.alt,true)
    if(hasTouch)assert.equal(cmd.fire,true)
    await page.evaluate(slot=>fixture.present({slot}),cmd.gun)
    assert.match(await card.locator('.field-stat').innerText(),/熔脉/)
    if(hasTouch)await card.locator('[data-loot=take]').tap()
    else await page.keyboard.press('e')
    assert.deepEqual(await page.evaluate(()=>fixture.sent.map(m=>[m.type,m.slot])),[['claim',1]])
    for(const gun of [12,13,14])for(const old of [true,false]){
      await page.evaluate(opts=>fixture.present(opts),{gun,old})
      assert.equal(await card.locator('.field-techniques').count(),old?0:1)
      await page.screenshot({path:prefix+'-'+gun+(old?'-control':'')+'.png'})
      if(old)await page.evaluate(()=>fixture.reset())
    }
    for(const [gun,fork] of [[0,'relay'],[13,'barrage'],[17,'undertow']]){
      await page.evaluate(opts=>fixture.present(opts),{gun,fork,rarity:3,affix:10,forge:true})
      await page.screenshot({path:prefix+'-'+gun+'-forge.png'})
    }
    await page.evaluate(()=>fixture.present({gun:0,fork:'relay',rarity:3,affix:6,trait:5}))
    await page.screenshot({path:prefix+'-fixed.png'})
    const session=await page.context().newCDPSession(page)
    await page.addStyleTag({content:'html,body{overflow:visible}'})
    for(const gun of new Set(rows.map(r=>r.gun))){
      const clip=await page.evaluate(g=>fixture.sheet(g),gun)
      const {data}=await session.send('Page.captureScreenshot',{clip,captureBeyondViewport:true})
      await writeFile(prefix+'-'+gun+'-all.png',Buffer.from(data,'base64'))
    }
    await session.detach()
    assert.deepEqual(failures,[])
    console.log(width+'×'+height,rows.length+' normal cards, '+(2*rows.length+trialCount)+' comparisons including forge and trials, '+traitCount+' fixed traits')
    await page.close()
  }
}finally{await browser.close()}
