import test from 'node:test'
import assert from 'node:assert/strict'
import {boons,heroes,cap,lifeMax,shieldMax,skillCD} from '../shared/rules.js'
import {build,constellations} from '../shared/buildcraft.js'
import {dashStyle,tacticCD} from '../shared/disciplines.js'
import {boonCard} from '../src/boon-card.js'

const player=()=>({hero:0,gun:0,loadout:[0,1,2],mods:boons.map(()=>0)})
const card=(n,p=player(),i=0)=>boonCard({n,p,i,selected:i===1})
const plain=html=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')
const round=v=>Number(v.toFixed(2))

test('all offered cards have a distinct silhouette, stable input hooks and an explicit class',()=>{
  const shapes=new Set()
  for(const [n,v] of boons.entries()){
    const html=card(n,player(),1)
    assert.match(html,/^<button type="button" class="gift boonCard chosen"/)
    assert.match(html,/data-choice="1"/)
    assert.match(html,/aria-pressed="true"/)
    const kind={awakening:'awakening',boon:'common',relic:'dual-edge'}[v.kind]
    assert.ok(html.includes('data-boon-kind="'+kind+'"'))
    assert.ok(html.includes(v.name)&&html.includes('class="synergy"'))
    assert.doesNotMatch(html,/共鸣/)
    assert.equal(plain(html).match(/套装/g)?.length,1)
    assert.equal(html.includes('class="bcCost"'),v.kind==='relic')
    const edge=html.match(/<path d="([^"]+)" fill="url\(#([^)]+)\)"/)
    assert.ok(edge&&html.includes('<linearGradient id="'+edge[2]+'"'),v.name)
    assert.ok(!shapes.has(edge[1]),'reused emblem for '+v.name)
    shapes.add(edge[1])
    assert.match(html,/<svg .*aria-hidden="true"/)
    assert.doesNotMatch(html,/https?:|NaN|undefined|Infinity|<image\b/)
  }
  assert.equal(shapes.size,boons.length)
  assert.match(card(0),/aria-pressed="false"/)
  assert.equal(card(-1),'')
  assert.equal(card(boons.length),'')
  assert.equal(card(3,player(),NaN),'')
})

test('every displayed progression is bounded to the offered step and never changes the player',()=>{
  for(const [n,v] of boons.entries()){
    const p=player(),steps=new Set()
    p.hero=v.hero??0
    for(let rank=0;rank<v.max;rank++){
      p.mods[n]=rank
      const before=structuredClone(p),html=card(n,p)
      assert.deepEqual(p,before)
      assert.ok(!html.includes('已满级'))
      const effect=html.match(/class="bcEffects"><strong>([^<]+)<\/strong>/)[1]
      steps.add(effect)
      if(v.kind==='awakening')assert.ok(html.includes('→ '+['Ⅰ','Ⅱ','Ⅲ'][rank]+' 阶'))
      else if(v.max>1)assert.ok(html.includes(rank+' → '+(rank+1)+' / '+v.max))
    }
    assert.equal(steps.size,v.max,v.name+' needs a different effect for each step')
    p.mods[n]=v.max
    assert.ok(card(n,p).includes('已满级'))
  }
})

test('before and after values use the same hero, tuning, slot and existing penalties as combat',()=>{
  const p=player()
  p.tuning=3
  p.loadout=[12,1,17]
  p.gear=[{gun:12,rarity:2,level:2,affix:0}]
  p.mods[3]=1;p.mods[5]=1;p.mods[6]=1;p.mods[7]=1
  p.mods[11]=1;p.mods[build.blood]=1;p.mods[build.crystal]=1
  for(const hero of heroes.keys())for(const slot of [0,1,2]){
    p.hero=hero;p.gun=slot
    for(const [n,read] of [[5,shieldMax],[11,lifeMax],[7,cap],[6,skillCD],[3,q=>dashStyle(q).cd],
      [build.hawkeye,lifeMax],[build.overdrive,shieldMax],[build.chamber,cap],
      [build.lightframe,lifeMax],[build.lightframe,skillCD],[build.tempo,tacticCD],[build.tempo,skillCD],
      [build.momentum,q=>dashStyle(q).cd],[build.capacitor,tacticCD]]){
      const after=structuredClone(p)
      after.mods[n]++
      const result=round(read(p))+' → '+round(read(after))
      assert.ok(plain(card(n,p)).includes(result),boons[n].name+' expected '+result)
    }
  }
})

test('set progress marks the second and fourth unique piece without counting rank upgrades',()=>{
  for(const set of Object.values(constellations)){
    const p=player(),[a,b,c,d,e]=set.pieces
    assert.ok(plain(card(a,p)).includes(set.name+'套装 1 / 2 件'))
    p.mods[a]=1
    assert.doesNotMatch(card(a,p),/data-trigger="true"/)
    assert.ok(plain(card(a,p)).includes(set.name+'套装 1 / 2 件'))
    assert.match(card(b,p),/data-trigger="true"/)
    assert.ok(plain(card(b,p)).includes(set.name+'套装 激活 2 件'))
    p.mods[b]=1
    assert.ok(plain(card(a,p)).includes(set.name+'套装 2 件生效'))
    assert.doesNotMatch(card(a,p),/data-trigger="true"/)
    assert.ok(plain(card(c,p)).includes(set.name+'套装 3 / 4 件'))
    p.mods[c]=1
    assert.doesNotMatch(card(a,p),/data-trigger="true"/)
    assert.match(card(d,p),/data-trigger="true"/)
    assert.ok(plain(card(d,p)).includes(set.name+'套装 激活 4 件'))
    p.mods[d]=1
    assert.ok(plain(card(a,p)).includes(set.name+'套装 4 件生效'))
    assert.ok(plain(card(e,p)).includes(set.name+'套装 4 件生效'))
    assert.doesNotMatch(card(e,p),/data-trigger="true"/)
  }
  const p=player()
  assert.match(card(0,p),/武器契合/)
  p.gun=1
  assert.doesNotMatch(card(0,p),/武器契合/)
  assert.match(card(1,p),/武器契合/)
})

test('cards pair the visible action with its cost, timing and upgrade',()=>{
  for(const [n,v] of boons.entries()){
    assert.doesNotMatch(v.info,/脚本|模拟步|合法|裸露|真实击杀|；|：/)
    if(v.kind==='relic'){
      assert.match(v.info,/。代价是.+[0-9].*。$/)
      assert.match(plain(card(n)),/代价 · [^ ]+/)
    }
    if(v.kind==='awakening'){
      assert.match(v.info,/^按 F .+一阶.+二阶.+三阶/)
      assert.doesNotMatch(plain(card(n)),/返还 G|阈值/)
    }
  }
  for(const [n,time] of [[7,'2.5 秒'],[9,'1.8 秒']]){
    assert.ok(plain(card(n)).includes(time))
    assert.ok(boons[n].info.includes(time))
  }
  assert.match(plain(card(build.breaker)),/无盾无甲.*10%/)
  assert.match(boons[build.recovery].info,/同时换完只回一次/)
  assert.match(boons[build.momentum].info,/技能位移不触发/)
})
