import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {smith,marketAction,lootState,grantCoins,initKit,beginLootZone} from '../server/loot.js'
import {gearDamage,affixPool,smithPrice,upgradeLimit} from '../shared/loot.js'
import {guns} from '../shared/weapons.js'
import {smithy,spoils,peddler,refreshQuartermaster} from '../src/quartermaster.js'
import {loadoutSheet} from '../src/loadout-sheet.js'
import {activeResonance} from '../src/resonance.js'
import {equippedEngravings} from '../src/engraving.js'

// Drive the same handlers used in the modal. Send and delivery are separate
// steps so repeated presses, late snapshots and stale quotes are observable.
class Element{
  children=[];dataset={};attrs={};isConnected=true;value='';label=''
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  set textContent(s){this.label=String(s);this.children=[]}
  get textContent(){return this.label+this.children.map(n=>n.textContent).join('')}
  setAttribute(key,value){this.attrs[key]=String(value)}
  getAttribute(key){return this.attrs[key]??null}
  addEventListener(){}
  focus(){}
  scrollIntoView(){}
  find(predicate){
    if(predicate(this))return this
    for(const n of this.children){const hit=n.find(predicate);if(hit)return hit}
  }
  querySelector(s){return this.find(n=>s[0]==='.'&&n.className?.split(' ').includes(s.slice(1)))}
}
function forge(t,{held=0,coins=120,loadout=[0,1,2],act=0}={}){
  const panel=new Element(),old=globalThis.document
  globalThis.document={createElement:()=>new Element(),getElementById:()=>panel}
  const room=new Run('FORGE',true,882),p=room.join('工匠',0)
  room.start();room.forge(false);room.act=act;room.epoch=2
  initKit(p,loadout);beginLootZone(room,p);grantCoins(p,coins)
  p.gun=held;p.choice=0
  const sent=[]
  const menu={mode:'',choosing:true,open(mode){this.mode=mode;panel.replaceChildren()},
    g:{me:p,state:room,online:true,send:body=>sent.push(body)}}
  const refresh=()=>refreshQuartermaster(menu)
  const sync=()=>{menu.g.inventory={...lootState(p),epoch:room.epoch,run:room.run};refresh()}
  t.after(()=>{menu.g.online=false;refresh();globalThis.document=old})
  sync()
  const query=cls=>panel.querySelector('.'+cls)
  const action=name=>panel.find(n=>n.dataset.action===name)
  function apply(expected){
    assert.equal(sent.length,1)
    const m=sent.shift()
    assert.equal(m.action,expected);assert.equal(m.epoch,room.epoch);assert.equal(m.kit,p.kit)
    assert.ok(m.type==='market'?marketAction(room,p,m):smith(room,p,m.action,m.slot,m.other))
    sync()
    return m
  }
  return {p,menu,room,query,action,sent,apply,sync,refresh}
}
const format=n=>String(Math.round(n*100)/100)

test('selected slot quotes actual raw damage and estimated DPS on every weapon, including affix bonuses',t=>{
  const {p,menu,query,action,sync}=forge(t,{held:2})
  smithy(menu)
  const upgrade=action('upgrade')
  for(const gun of guns){
    const loadout=guns.filter(g=>g!==gun).slice(0,2).map(g=>g.id).concat(gun.id)
    p.loadout=loadout
    for(const rarity of [0,1,2,3]){
      const affix=rarity===2?5:affixPool(gun.id,rarity)[0]
      p.gear=loadout.map((id,i)=>({gun:id,rarity:i===2?rarity:0,level:0,affix:i===2?affix:0}))
      sync()
      const next={...p,gear:p.gear.map((w,i)=>i===2?{...w,level:1}:w)}
      assert.equal(query('qm-name').textContent,gun.name)
      const values=query('qm-gains').textContent
      assert.ok(values.includes(format(gearDamage(p,2))+' → '+format(gearDamage(next,2))))
      assert.ok(values.includes(Math.round(loadoutSheet(p,2).dps)+' → '+Math.round(loadoutSheet(next,2).dps)))
      assert.equal(action('upgrade'),upgrade)
      assert.match(upgrade.textContent,/升级至 \+1/)
      assert.equal(p.gear[2].level,0)
    }
  }
})

test('after the blessing, upgrades wait for matching private kits, then the same button can be tapped again',t=>{
  const {menu,p,room,query,action,sent,apply,refresh,sync}=forge(t,{held:1,coins:32})
  smithy(menu)
  const upgrade=action('upgrade')
  assert.match(query('qm-balance').textContent,/32 → 20/)
  assert.equal(query('qm-picker').children[1].getAttribute('aria-pressed'),'true')
  upgrade.onclick();upgrade.onclick()
  assert.equal(sent.length,1);assert.equal(sent[0].slot,1)
  assert.equal(upgrade.getAttribute('aria-busy'),'true')
  assert.equal(p.gear[1].level,0)
  assert.ok(smith(room,p,sent.shift().action,1))
  refresh();upgrade.onclick()
  assert.equal(sent.length,0)
  assert.doesNotMatch(query('qm-status').textContent,/已升级/)
  sync()
  assert.match(query('qm-status').textContent,/熔脉 已升级至 \+1/)
  assert.equal(upgrade,action('upgrade'))
  assert.match(query('qm-level').textContent,/\+1 → \+2/)
  assert.match(query('qm-balance').textContent,/20 → 0/)
  upgrade.onclick();apply('upgrade')
  assert.equal(p.gear[1].level,upgradeLimit(room.act))
  assert.match(upgrade.textContent,/本区已满级/)
  upgrade.onclick();assert.equal(sent.length,0)
})

test('insufficient funds, pending blessing, stale quote and disconnected seat cannot spend',t=>{
  const {menu,p,query,action,sent,sync,refresh}=forge(t,{coins:5})
  smithy(menu)
  const upgrade=action('upgrade')
  assert.match(query('qm-balance').textContent,/还差 7 铸币/)
  upgrade.onclick();assert.equal(sent.length,0)
  grantCoins(p,10);sync()
  menu.forgePending='choice';refresh();upgrade.onclick()
  assert.equal(sent.length,0);assert.match(query('qm-status').textContent,/确认祝福/)
  menu.forgePending='';p.choice=-2;refresh()
  assert.equal(upgrade.getAttribute('aria-disabled'),'false')
  menu.g.inventory.coins++;upgrade.onclick();assert.equal(sent.length,0)
  menu.g.online=false;refresh();upgrade.onclick();assert.equal(sent.length,0)
  assert.equal(upgrade.getAttribute('aria-disabled'),'true')
})

test('automatic pairing, short pack receipt and engravings follow selected guns in the pack',t=>{
  const {menu,p,action,apply,query,sent,sync}=forge(t)
  p.runes=63
  for(const i of [0,2])p.gear[i].rarity=2
  sync();smithy(menu)
  assert.match(query('qm-pair-art').textContent,/风隼.*星轨/)
  action('element').onclick()
  const m=apply('element')
  assert.equal(m.slot,0);assert.equal(m.other,2)
  action('element').onclick();assert.equal(sent.length,0)
  assert.match(query('qm-twins').textContent,/已生效/)
  action('reload').onclick();assert.equal(sent.length,0)
  assert.match(action('reload').textContent,/确认替换/)
  action('reload').onclick();apply('reload')
  spoils(menu)
  for(const i of [0,2,1]){
    query('qm-picker').children[i].onclick()
    const effects=query('qm-effects').textContent,link=activeResonance(p,i)
    if(link)assert.ok(effects.includes(link.summary))
    else assert.doesNotMatch(effects,/共鸣/)
    for(const line of equippedEngravings(p,i))assert.ok(effects.includes(line))
  }
})

test('only a real pair is offered, including two reserves with the same element',t=>{
  const {menu,p,query,sent,action,apply,sync}=forge(t,{loadout:[1,0,4]})
  p.gear[1].rarity=3;sync();smithy(menu)
  assert.match(query('qm-pair-empty').textContent,/再装备 1 把/)
  assert.ok(query('qm-pair-options').hidden)
  p.gear[2].rarity=2;sync()
  assert.ok(query('qm-pair-empty').hidden)
  assert.ok(query('qm-pair-next').hidden)
  assert.ok(action('element').hidden)
  action('element').onclick();assert.equal(sent.length,0)
  action('reload').onclick();action('reload').onclick()
  const m=apply('reload')
  assert.deepEqual([m.slot,m.other],[1,2])
  assert.equal(p.coins,102)
})

test('cycling three pairs is free and changing the pair or wallet invalidates confirmation',t=>{
  const {menu,p,query,sent,action,apply,sync}=forge(t)
  p.gear.forEach(w=>w.rarity=2)
  sync();smithy(menu)
  const next=query('qm-pair-next')
  assert.equal(next.hidden,false)
  for(const names of ['风隼熔脉','风隼星轨','熔脉星轨']){
    assert.equal(query('qm-pair-art').textContent,names)
    next.onclick()
  }
  assert.equal(sent.length,0)
  action('reload').onclick();apply('reload')
  action('element').onclick()
  assert.match(action('element').textContent,/确认替换/)
  next.onclick()
  assert.doesNotMatch(action('element').textContent,/确认替换/)
  action('element').onclick()
  grantCoins(p,1);sync()
  action('element').onclick()
  assert.equal(sent.length,0)
  next.onclick();next.onclick()
  assert.match(query('qm-twins').textContent,/将替换 风隼 \+ 熔脉/)
  action('element').onclick()
  assert.equal(sent.length,0)
  action('element').onclick();apply('element')
  assert.equal(p.coins,85)
  assert.deepEqual(p.resonance,{mode:'element',slots:[1,2]})
  assert.equal(query('qm-pair-art').textContent,'熔脉星轨')
})

test('only one shortfall, no deduction during recast, disconnection or a stale quote',t=>{
  const {menu,p,query,sent,action,apply,sync,refresh}=forge(t,{coins:7})
  p.gear[0].rarity=p.gear[1].rarity=2
  sync();smithy(menu)
  assert.equal(query('qm-twins').textContent.match(/还差 11 铸币/g).length,1)
  action('reload').onclick()
  grantCoins(p,50);sync()
  action('recast').onclick();apply('recast')
  action('element').onclick()
  assert.equal(sent.length,0)
  action('keep').onclick();apply('keep')
  menu.g.online=false;refresh();action('reload').onclick()
  menu.g.online=true;refresh()
  menu.g.inventory.kit++;action('element').onclick()
  assert.equal(sent.length,0)
})

test('a trip to the merchant fills two different slots and returns to an eligible pair',t=>{
  const {menu,p,query,sent,action,apply}=forge(t)
  smithy(menu)
  const shop=query('qm-pair-empty').children[1]
  assert.equal(shop.hidden,false)
  shop.onclick()
  assert.equal(menu.mode,'peddler')
  const used=[]
  for(let i=0;i<2;i++){
    const item=query('qm-shelf').find(n=>n.dataset.suggested==='true')
    const buy=item.querySelector('.qm-buy')
    buy.onclick();assert.equal(sent.length,0)
    buy.onclick();const paid=apply('buy')
    assert.ok(!used.includes(paid.slot))
    used.push(paid.slot)
  }
  assert.ok(used.every(i=>p.gear[i].rarity>=2))
  assert.equal(query('qm-shelf').find(n=>n.dataset.suggested==='true'),undefined)
  query('qm-back-to-smith').onclick()
  assert.equal(menu.mode,'smithy')
  assert.equal(query('qm-pair-options').hidden,false)
  action('reload').onclick();apply('reload')
  assert.deepEqual(p.resonance.slots,used.sort())
})

test('after choosing a blessing paid recast still requires an explicit decision and blocks upgrades',t=>{
  const {menu,p,query,action,apply,sync,sent}=forge(t)
  p.gear[0].rarity=2;p.gear[0].affix=1;sync()
  smithy(menu)
  for(const [i,decision] of ['keep','accept'].entries()){
    const fee=smithPrice(p,'recast',0),coins=p.coins
    action('recast').onclick();apply('recast')
    const quote=query('qm-recast')
    assert.equal(quote.hidden,false)
    assert.match(quote.textContent,/已付 16 铸币 · 选择不再扣费/)
    assert.match(action('keep').textContent,/保留原属性/)
    assert.match(action('accept').textContent,/使用新属性/)
    assert.match(query('qm-roll-diff').textContent,/基础伤害 [0-9.]+ → [0-9.]+/)
    action('upgrade').onclick();assert.equal(sent.length,0)
    action(decision).onclick();apply(decision)
    assert.equal(p.coins,coins-fee);assert.equal(quote.hidden,true)
    assert.equal(p.gear[0].affix===1,!i)
  }
  peddler(menu)
  const refresh=query('qm').find(n=>n.textContent.startsWith('刷新货架')&&n.onclick)
  assert.equal(refresh.getAttribute('aria-disabled'),'false')
  refresh.onclick();apply('refresh')
})

test('blood pact needs two deliberate presses, rechecks HP and locks for the area',t=>{
  const {p,menu,action,sent,apply,sync,query}=forge(t)
  p.hp=81;sync();smithy(menu)
  const risk=action('risk')
  assert.match(query('qm-risk').textContent,/35 生命（81 → 46）和 18 铸币/)
  assert.equal(query('qm-collect').hidden,true)
  risk.onclick();assert.equal(sent.length,0);assert.match(risk.textContent,/确认/)
  p.hp=55;sync();risk.onclick();assert.equal(sent.length,0)
  p.hp=81;sync();action('risk').onclick()
  assert.equal(sent.length,0);risk.onclick()
  apply('risk')
  assert.equal(p.hp,46);assert.equal(risk.getAttribute('aria-disabled'),'true')
  risk.onclick();assert.equal(sent.length,0)
  assert.equal(query('qm-collect').hidden,false)
  query('qm-collect').onclick()
  assert.equal(menu.mode,'spoils')
  assert.equal(sent.length,0)
})


test('the forge explains rarity without charging for an impossible pairing or blood pact',t=>{
  const {menu,p,sync,sent,action,query}=forge(t)
  smithy(menu)
  assert.match(query('qm-pair-empty').textContent,/装备 2 把稀有或传说枪/)
  assert.ok(query('qm-pair-options').hidden)
  action('element').onclick();action('reload').onclick()
  assert.equal(sent.length,0)
  for(const w of p.gear){w.level=2;w.rarity=2}
  sync()
  const risk=action('risk')
  assert.match(risk.textContent,/暂无更优装备/)
  risk.onclick();risk.onclick();assert.equal(sent.length,0)
})

test('a different kit revision cannot produce an upgrade receipt',t=>{
  const {p,menu,query,action,sync}=forge(t)
  smithy(menu)
  action('upgrade').onclick()
  p.gear[1].level++;p.kit++
  sync()
  assert.doesNotMatch(query('qm-status').textContent,/已升级/)
  assert.match(query('qm-level').textContent,/\+0 → \+1/)
})
