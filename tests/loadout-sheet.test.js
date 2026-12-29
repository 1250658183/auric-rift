import test from 'node:test'
import assert from 'node:assert/strict'
import {boons,heroes} from '../shared/rules.js'
import {build} from '../shared/buildcraft.js'
import {gearDamage,weaponTrait} from '../shared/loot.js'
import {loadoutSheet,gunGlyph,traitPreview} from '../src/loadout-sheet.js'
import {guns} from '../shared/weapons.js'

function kit(){
  return {hero:0,rank:0,mods:boons.map(()=>0),gun:0,loadout:[0,1,2],
    gear:[0,1,2].map(gun=>({gun,affix:0,level:0,rarity:0}))}
}
test('loadout reference DPS accounts for all pellets and uses real shot timing',()=>{
  const p=kit(),a=loadoutSheet(p,1),w=guns[1]
  assert.equal(a.dps,w.dmg*w.pellets/w.period)
  assert.equal(a.scale,1)
  assert.equal(a.weak,w.crit)
  assert.equal(a.life,heroes[0].life)
  assert.equal(a.shield,heroes[0].shield)
  assert.equal(a.speed,heroes[0].speed)
  assert.equal(a.lucky,.12)
  assert.equal(p.gun,0)
})
test('reference stats include relic costs, modified defenses, level, rarity and luck',()=>{
  const p=kit()
  p.mods[2]=2;p.mods[build.heavy]=1;p.mods[build.chamber]=1
  p.mods[build.lucky]=2;p.mods[build.hawkeye]=1;p.mods[build.overdrive]=1
  p.mods[4]=2;p.gear[0]={gun:0,level:3,rarity:1,affix:1}
  const a=loadoutSheet(p,0)
  assert.ok(Math.abs(a.damage-gearDamage(p)*1.44*1.2*1.18)<1e-9)
  assert.ok(Math.abs(a.dps-a.damage/guns[0].period*1.4/1.18)<1e-9)
  assert.equal(a.cap,Math.round(guns[0].mag*.75))
  assert.equal(a.lucky,.36)
  assert.equal(a.weak,guns[0].crit*2*1.25)
  assert.equal(a.life,Math.round(heroes[0].life*.85))
  assert.equal(a.shield,Math.round(heroes[0].shield*.33))
})
test('charged preview includes draw time. All weapon profiles have distinct silhouettes and finite stats',()=>{
  const p=kit()
  for(const g of guns){
    p.loadout[0]=g.id
    const a=loadoutSheet(p,0)
    assert.ok(a.dps>0&&Number.isFinite(a.dps))
    if(g.primary==='charge')assert.equal(a.dps,g.dmg*g.primaryParams.maxMult/(g.period+g.primaryParams.chargeTime))
  }
  assert.equal(new Set(guns.map(g=>gunGlyph(g.id))).size,guns.length)
})

test('trait comparison discloses changed and lost effects without inventing legacy bonuses',()=>{
  const old={gun:0,rarity:3,affix:6,level:1},heavy={...old,trait:1},small={...old,trait:5}
  assert.equal(traitPreview(old,{...old,trait:0}),null)
  assert.equal(traitPreview({...old,trait:100}),null)
  assert.equal(traitPreview({...heavy,affix:10},heavy).label,'固定 · 重锤')
  assert.deepEqual(traitPreview(small,heavy),{
    label:'固定 · 重锤 → 短匣',effect:weaponTrait(small).short,lost:false
  })
  assert.deepEqual(traitPreview(old,small),{
    label:'失去固定属性 · 短匣',effect:weaponTrait(small).short,lost:true
  })
  const player=kit()
  player.gear[0]=old
  const stock=loadoutSheet(player,0)
  player.gear[0]=heavy
  const changed=loadoutSheet(player,0)
  assert.ok(changed.dps>stock.dps&&changed.load>stock.load)
})
