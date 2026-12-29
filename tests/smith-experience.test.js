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
      assert.match(upgrade.textContent,/淬炼至 \+1/)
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
  assert.doesNotMatch(query('qm-status').textContent,/已淬炼/)
  sync()
  assert.match(query('qm-status').textContent,/熔脉 已淬炼至 \+1/)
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

test('recommended partner, reverse trigger lesson and engravings follow selected guns in the pack',t=>{
  const {menu,p,action,apply,query,sent,sync}=forge(t)
  p.runes=63
  for(const i of [0,2])p.gear[i].rarity=2
  sync();smithy(menu)
  assert.match(query('qm-twins').textContent,/推荐/)
  action('element').onclick()
  const m=apply('element')
  assert.equal(m.slot,0);assert.equal(m.other,2)
  action('element').onclick();assert.equal(sent.length,0)
  assert.match(query('qm-twins').textContent,/已生效/)
  action('reload').onclick();apply('reload')
  spoils(menu)
  for(const i of [0,2,1]){
    query('qm-picker').children[i].onclick()
    const effects=query('qm-effects').textContent,link=activeResonance(p,i)
    if(link){assert.ok(effects.includes(link.tip));assert.ok(effects.includes(link.benefit))}
    else assert.doesNotMatch(effects,/供弹共鸣/)
    for(const line of equippedEngravings(p,i))assert.ok(effects.includes(line))
  }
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
    action('upgrade').onclick();assert.equal(sent.length,0)
    quote.children[i].onclick();apply(decision)
    assert.equal(p.coins,coins-fee);assert.equal(quote.hidden,true)
    assert.equal(p.gear[0].affix===1,!i)
  }
  peddler(menu)
  const refresh=query('qm').find(n=>n.textContent.startsWith('刷新货架')&&n.onclick)
  assert.equal(refresh.getAttribute('aria-disabled'),'false')
  refresh.onclick();apply('refresh')
})

test('blood pact needs two deliberate presses, rechecks HP and locks for the area',t=>{
  const {p,menu,action,sent,apply,sync}=forge(t)
  p.hp=81;sync();smithy(menu)
  const risk=action('risk')
  risk.onclick();assert.equal(sent.length,0);assert.match(risk.textContent,/确认/)
  p.hp=55;sync();risk.onclick();assert.equal(sent.length,0)
  p.hp=81;sync();action('risk').onclick()
  assert.equal(sent.length,0);risk.onclick()
  apply('risk')
  assert.equal(p.hp,46);assert.equal(risk.getAttribute('aria-disabled'),'true')
  risk.onclick();assert.equal(sent.length,0)
})


test('the forge explains rarity without charging for an impossible pairing or blood pact',t=>{
  const {menu,p,sync,sent,action,query}=forge(t)
  smithy(menu)
  assert.match(query('qm-twins').textContent,/淬炼不改品质.*行商.*拾取/)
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
  assert.doesNotMatch(query('qm-status').textContent,/已淬炼/)
  assert.match(query('qm-level').textContent,/\+0 → \+1/)
})
