import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {runes,school} from '../shared/rules.js'
import {guns} from '../shared/weapons.js'
import {engraving,equippedEngravings} from '../src/engraving.js'

const cards=html=>html.match(/<button [^>]*data-rune="\d"[\s\S]*?<\/button>/g)||[]
const words=html=>html.replace(/<[^>]*>/g,'')
const chosen=html=>cards(html).map(c=>/ chosen" aria-pressed="true"/.test(c))

test('the highlighted element follows the equipped gun and a manual choice commits only on confirmation',()=>{
  const room=new Run('ETCH',false,47319),p=room.join('P',0,[13,17,15])
  room.start();weaponBench(room);room.forge(true)
  for(const slot of [0,1,2]){
    p.gun=slot
    const html=engraving(p)
    assert.deepEqual(chosen(html),p.blueprints.map(n=>n===room.validRune(p)))
    const active=cards(html)[[1,2,0][slot]]
    assert.ok(active.includes((slot+1)+'号 '+guns[p.loadout[slot]].name))
    assert.match(active,/推荐.*当前枪/)
  }
  const pick=p.blueprints[2],html=engraving(p,pick)
  assert.deepEqual(chosen(html),[false,false,true])
  assert.match(cards(html)[0],/推荐/)
  assert.deepEqual(equippedEngravings(p,1),[])
  room.choose(p,p.options[0],1,pick,false,undefined,undefined,true)
  assert.equal(p.campReady,false)
  assert.equal(equippedEngravings(p,1)[0].split(' · ')[0],runes[pick].name)
  assert.deepEqual(equippedEngravings(p,0),[])
})

test('mixed variants name each gun and distinguish starter-only triggers from element bonuses',()=>{
  const p={gun:1,loadout:[0,4,12],blueprints:[1,2,5]}
  const html=engraving(p)
  const [shock,ember,frost]=cards(html).map(words)
  assert.match(shock,/锁喉.*1号 风隼.*同一敌人.*0.84 秒.*12%.*48%/)
  assert.match(shock,/2号 鸣栅、3号 蜂巢.*护盾.*20%/)
  assert.match(ember,/未携带.*换上灼焰武器后生效.*熔脉.*98 点.*其他灼焰枪.*55 点/)
  assert.match(frost,/未携带.*星轨.*90%.*其他寒蚀枪.*22%/)
  assert.deepEqual(chosen(engraving(p,5,true)),[false,false,true])
  assert.doesNotMatch(engraving(p,5,true),/<kbd>/)
  assert.deepEqual(cards(html).map(c=>c.match(/<kbd>(.)<\/kbd>/)[1]),['Z','X','C'])
})

test('all 18 guns show the same two effects in the draft and the bag, by element rather than slot',()=>{
  const starter=[/4 发.*2 敌.*65 点/,/0.84 秒.*12%.*48%/,/10 米.*4 米.*98 点/,/开镜.*15%.*12 米.*24 米/,/弱点.*148 点/,/开镜.*0.8 秒.*90%/]
  const added=[/4 次.*2 敌.*45 点/,/护盾.*20%/,/10 米.*4 米.*4 名.*55 点/,/开镜.*15%/,/副射.*8 米.*65 点/,/超过 15 米.*22%/]
  for(const gun of guns){
    const i=school(gun),p={gun:1,loadout:[7,gun.id,16],runes:63}
    const active=equippedEngravings(p,1)
    assert.equal(active.length,2)
    for(const j of [0,1]){
      const n=2*i+j
      assert.match(active[j],(gun.id<3?starter:added)[n])
      p.blueprints=[j,2+j,4+j]
      const card=words(cards(engraving(p))[i])
      assert.ok(card.includes('2号 '+gun.name))
      assert.ok(card.includes(active[j].split(' · ')[1]))
      assert.ok(card.includes(runes[n].name))
    }
  }
})

test('an exhausted pair cannot be selected and no draft is shown between waves',()=>{
  const p={gun:0,loadout:[0,7,14],runes:3,blueprints:[-1,2,4]}
  const html=engraving(p,-1)
  assert.match(cards(html)[0],/disabled.*铭刻已满.*风隼/)
  assert.deepEqual(chosen(html),[false,true,false])
  assert.match(cards(html)[2],/推荐.*已携带/)
  p.blueprints.fill(-1)
  assert.deepEqual(chosen(engraving(p)),[false,false,false])
  assert.doesNotMatch(engraving(p),/推荐|选 1 项|<kbd>/)
  assert.deepEqual(equippedEngravings(p,3),[])
  p.blueprints=[]
  assert.equal(engraving(p),'')
})
