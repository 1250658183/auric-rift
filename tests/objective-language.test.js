import test from 'node:test'
import assert from 'node:assert/strict'
import {ballot,objective,storyArchive,tally} from '../src/chronicle.js'
import {mission,reward} from '../shared/chronicle.js'
import {expeditionMarkers,expeditionPrompt,expeditionRegions} from '../shared/expedition.js'
import {boons} from '../shared/rules.js'

test('story cues say when to hit or spare the marked enemy and who earns coins',()=>{
  for(const zone of [0,1,2,3])for(const id of [0,1,2]){
    const p={x:0,z:0},goal=mission(id,zone)
    const story={id,mark:0,progress:1,done:0,won:0}
    const s={phase:'play',group:2,site:1,zone,story,time:2,mobs:[{id:81,x:0,z:16.9}]}
    assert.match(objective(s,p),/下个据点/)
    story.mark=81
    if(goal.seconds)story.until=4.3
    const cue=objective(s,p)
    assert.doesNotMatch(cue,/下个据点/)
    if(goal.seconds)assert.ok(cue.includes('3 秒内击杀金标使者'))
    if(goal.guards)assert.ok(cue.includes('别杀金标，先杀其他敌人 1/'+goal.guards))
    if(goal.range)assert.ok(cue.includes('距金标至少'+goal.range+'米再击杀（现距16米）'))
    assert.ok(cue.length<=26,cue)
    story.done=1<<zone
    assert.match(objective(s,p),/继续前进/)
    story.won=story.done
    assert.ok(objective(s,p).includes('每人 +'+reward+' 铸币'))
    s.site=4
    assert.equal(objective(s,p),'')
  }
})

test('route choices describe shared revives, local effects and the final fight',()=>{
  const choices=act=>ballot({cleared:true,act,story:{id:1}},2)
  assert.match(choices(0),/全队多 1 次自动复起.*全员伤害加成 \+9\.5%/)
  assert.match(choices(1),/下一区每人首次破盾.*免伤 1\.2 秒.*前两名增援.*40%.*首领战除外/)
  assert.match(choices(2),/赫曜.*全队护盾和终式充能回满.*灵链护卫生命减半/)
  assert.match(storyArchive(0),/至少两次选左侧.*至少两次选右侧.*集齐四区线索/)
  const original=globalThis.document,line={}
  try{
    globalThis.document={getElementById:()=>line}
    tally({cleared:true,act:0,story:{id:1},players:[{online:true,vote:1},{online:false,vote:2}]})
    assert.match(line.textContent,/1 票.*0 票.*平票按房主选择，房主未投则选左侧/)
  }finally{if(original)globalThis.document=original;else delete globalThis.document}
})

test('touch interactions keep short reward summaries, the capped fallback and the hazard warning',()=>{
  assert.match(expeditionPrompt('mist-gauge',{},true),/起雾前亲自读完两台/)
  assert.match(expeditionMarkers['forge-vent'].hint,/2\.4 秒内退到 5\.8 米外或躲到柱后/)
  assert.match(expeditionPrompt('forge-vent',{},true),/躲开冲击得铸币 ×2/)
  for(const {markers,reward} of expeditionRegions){
    const id=markers.at(-1),b=boons[reward.boon]
    if(!b)continue
    const short=expeditionPrompt(id,{},true)
    assert.ok(short.length<=23&&short.includes(b.name),short)
    assert.ok(expeditionPrompt(id,{}).includes(b.info))
    assert.match(expeditionPrompt(id,{mods:{[reward.boon]:b.max}},true),/改领 5 铸币/)
  }
})
