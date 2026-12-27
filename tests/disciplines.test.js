import test from 'node:test'
import assert from 'node:assert/strict'
import {DT,EYE,IDLE,boons,motor,place,shieldMax} from '../shared/rules.js'
import {maps} from '../shared/maps.js'
import {torsoHeight} from '../shared/guardians.js'
import {DASH_CUE_MAX,LEGACY_DASH_SECONDS,LEGACY_DASH_SPEED,TUNING_BUDGET,
  advanceDisciplineTimers,dashCue,dashStyle,disciplines,localTuning,metaProgress,
  resetDisciplines,sanitizeTuning,tacticCD,tuningPresets,ultimateLevel} from '../shared/disciplines.js'
import {chargeUltimate,disciplineStep} from '../server/disciplines.js'
import {harm} from '../server/arsenal.js'

function actor(id,hero,x=0,z=0,attrs={}){
  const p={id,hero,x,y:0,z,yaw:0,pitch:0,hp:90,sh:0,online:true,inv:0,hide:0,healWait:4,
    gun:hero,mods:boons.map(()=>0),rank:0,damage:0,boost:0,flight:0,dash:2,skill:3,over:0}
  resetDisciplines(p)
  return Object.assign(p,attrs)
}
function arena(hero){
  const p=actor(1,hero),room={phase:'play',time:12,map:{w:60,d:60,blocks:[]},enemies:[],players:[p],events:[],
    get alive(){return this.players.filter(q=>q.hp>0&&q.online)},
    event(type,body){this.events.push({type,...body})}}
  const enemy=(x,z,attrs={})=>{
    const e={id:room.enemies.length+10,kind:'guard',x,y:0,z,hp:1500,max:1500,phase:'move',ward:0,ar:0,sh:0,...attrs}
    room.enemies.push(e);return e
  }
  const ally=(x,z,attrs={})=>{
    const q=actor(room.players.length+1,0,x,z,attrs)
    room.players.push(q);return q
  }
  const hits=[],restores=[]
  const ops={harm(e,raw,source,element){hits.push({e,raw,source,element});e.hp=Math.max(0,e.hp-raw)},
    restore(q,h,s){restores.push({q,h,s});q.sh=Math.min(shieldMax(q),q.sh+s)}}
  const step=input=>{room.time+=DT;return disciplineStep(room,p,input,ops)}
  const advance=n=>{for(let i=0;i<n;i++)step()}
  return {p,room,enemy,ally,hits,restores,ops,step,advance}
}
const cover=(x,z)=>({x,z,w:.4,d:.4,h:4})

test('Shift styles differ without changing ordinary fixed-step or pad dodge distance much',()=>{
  const styles=disciplines.map((_,hero)=>dashStyle({hero}))
  const legacy=Math.ceil(LEGACY_DASH_SECONDS/DT)*LEGACY_DASH_SPEED*DT
  for(const {seconds,speed,cd,immune} of styles){
    const travel=Math.ceil(seconds/DT)*speed*DT
    assert.ok(Math.abs(travel-legacy)<.05)
    assert.ok(Math.abs(travel*5.3/LEGACY_DASH_SPEED-legacy*5.3/LEGACY_DASH_SPEED)<.01)
    assert.ok(immune>=seconds&&cd>=2)
  }
  for(const key of ['seconds','speed','cd','immune'])assert.equal(new Set(styles.map(s=>s[key])).size,3)
  assert.equal(dashCue({boost:DASH_CUE_MAX}),1)
  assert.ok(dashCue({boost:LEGACY_DASH_SECONDS})>dashCue({boost:.07}))
  assert.deepEqual(dashStyle({hero:'2',tuning:'1',mods:[0,0,0,NaN]}),styles[0])
  assert.equal(dashCue({boost:Infinity}),0)
  assert.equal(dashCue({boost:'0.1'}),0)
  assert.equal(dashStyle({hero:1,mods:[0,0,0,100]}).cd,styles[1].cd*.7**2)
})

test('first 24 metres on every map stay within 6% of vanilla travel time',()=>{
  const vanilla={seconds:LEGACY_DASH_SECONDS,speed:LEGACY_DASH_SPEED,cd:2.35}
  function travel(map,hero,style,refined=false){
    const p=actor(1,hero)
    place(p,map)
    const goal=p.z-24
    for(let tick=1;tick<=600;tick++){
      const dash=p.dash<=DT+1e-9
      // Preserve a flat legacy control; exercise the real Shift path for the refinement.
      if(dash&&!refined){
        p.boost=style.seconds+DT;p.dash=style.cd+DT;p.dashMode=0
        p.dx=0;p.dz=-style.speed/LEGACY_DASH_SPEED
      }
      motor(p,{...IDLE,f:1,dash:refined&&dash},map)
      if(p.z<=goal)return tick
    }
    assert.fail('starting lane was not traversable')
  }
  for(const map of maps)for(let hero=0;hero<disciplines.length;hero++){
    const before=travel(map,hero,vanilla),after=travel(map,hero,dashStyle({hero}),true)
    assert.ok(Math.abs(after/before-1)<.06,`${map.name}, hero ${hero}: ${before} → ${after} ticks`)
  }
})

test('local records unlock one preset, but no count, raw bonus or stack goes to the authority',()=>{
  for(const value of [undefined,null,NaN,Infinity,-1,1.7,'3',5,[],[1,2],{id:4,cost:0,runs:999,damage:2},'__proto__'])
    assert.equal(sanitizeTuning(value),0)
  for(const value of [undefined,-7,Infinity,NaN,'100',{}])assert.equal(metaProgress(value).runs,0)
  assert.equal(metaProgress(Number.MAX_VALUE).runs,Number.MAX_SAFE_INTEGER)
  assert.equal(metaProgress(2.9).runs,2)
  assert.equal(metaProgress(2).budget,TUNING_BUDGET)
  assert.deepEqual(metaProgress(2).presets.map(p=>[p.unlocked,p.remaining]),[[true,0],[true,0],[true,0],[false,2],[false,4]])
  for(const preset of tuningPresets){
    const {id,runs,cost}=preset
    assert.ok(cost<=TUNING_BUDGET)
    assert.equal(sanitizeTuning(id),id)
    assert.equal(localTuning(id,runs),id)
    assert.equal(localTuning(id,runs-1),0)
    const p={hero:2,tuning:id},a=dashStyle(p),base=dashStyle({hero:2})
    assert.equal(a.seconds,base.seconds);assert.equal(a.speed,base.speed)
    assert.ok(a.cd>=base.cd*.95&&a.cd<=base.cd)
    assert.ok(a.immune>=base.immune&&a.immune<=base.immune+.04)
    assert.ok(tacticCD(p)>=tacticCD({hero:2})*.92)
  }
  assert.ok(tacticCD({hero:1,tuning:3})<tacticCD({hero:1}))
  assert.deepEqual(dashStyle({hero:2,tuning:[1,2,3,4]}),dashStyle({hero:2}))
})

test('charge is finite, positive damage and actual breaks count, and each hit and meter are capped',()=>{
  const p={ult:.25}
  for(const amount of [undefined,null,NaN,Infinity,-Infinity,-1,'120',{},[]])
    assert.equal(chargeUltimate(p,amount,true,true),.25)
  assert.equal(chargeUltimate(p,0,'true',1),.25)
  assert.ok(chargeUltimate(p,0,false,true)>.25)
  const a=chargeUltimate({},240),b=chargeUltimate({},240,true),c=chargeUltimate({},240,true,true)
  assert.ok(a>0&&a<b&&b<c)
  const big=chargeUltimate({},Number.MAX_VALUE,true,true)
  assert.ok(big>0&&big<.5)
  for(let i=0;i<10;i++)chargeUltimate(p,420,true,true)
  assert.equal(p.ult,1)
  assert.equal(ultimateLevel({ult:'1'}),0)
  assert.equal(ultimateLevel({ult:Infinity}),0)
  assert.equal(ultimateLevel({ult:2}),1)
  assert.equal(chargeUltimate({ult:NaN},0),0)
})

test('confirmed timers are replay-safe and reset/reuse cannot leak IDs or unvalidated tuning',()=>{
  const p={tuning:4,ult:.6,tactic:2*DT,relayLeft:DT,relayId:11,ultWind:3*DT,ultTarget:12}
  advanceDisciplineTimers(p,NaN)
  assert.equal(p.tactic,2*DT)
  advanceDisciplineTimers(p,DT)
  assert.equal(p.tactic,DT);assert.equal(p.relayId,0);assert.equal(p.relayLeft,0)
  advanceDisciplineTimers(p,DT)
  assert.equal(p.tactic,0);assert.equal(p.ultTarget,12);assert.equal(p.ult,.6)
  resetDisciplines(p,true)
  assert.deepEqual(p,{tuning:4,ult:.6,tactic:0,relayLeft:0,relayId:0,ultWind:0,ultTarget:0})
  p.tuning={id:3};resetDisciplines(p)
  assert.equal(p.ult,0);assert.equal(p.tuning,0)
})

test('only authoritative G/X edges in live play can act; X needs a full meter',()=>{
  const {p,room,hits,enemy,step}=arena(0)
  enemy(0,-6)
  p.ult=.9999
  assert.equal(step({ultimate:true,raw:1e6,charge:1}),undefined)
  p.ult=1;p.tactic=2
  for(const state of [{phase:'forge'},{wait:true},{paused:true},{time:NaN}]){
    disciplineStep({...room,...state},p,{tactic:true,ultimate:true},{})
    assert.equal(p.tactic,2)
  }
  assert.equal(step({ultimate:1,tactic:'yes',alt:true,mark:true,use:true,skill:true}),undefined)
  p.hp=0
  assert.equal(step({ultimate:true,tactic:true}),undefined)
  assert.equal(p.ult,1);assert.equal(hits.length,0);assert.equal(room.events.length,0)
})

test('引雷标 uses the live aim and spends G cooldown only on a valid target',()=>{
  for(const failure of ['cover','range','height','post','away']){
    const {p,room,enemy,step,hits}=arena(0)
    const e=enemy(0,failure==='range'?-25:-8)
    if(failure==='cover')room.map.blocks.push(cover(0,-4))
    if(failure==='height'){e.y=EYE+6.2-torsoHeight(e);p.pitch=Math.atan2(6.2,8)}
    if(failure==='post')e.post=1
    if(failure==='away')p.yaw=Math.PI
    assert.equal(step({tactic:true,target:e.id,yaw:0,pitch:0}),undefined,failure)
    assert.equal(p.tactic,0);assert.equal(hits.length,0)
  }
  const {p,room,enemy,hits,step,advance}=arena(0)
  const e=enemy(0,-8);enemy(3,-4);p.tuning=3
  assert.equal(step({tactic:true,damage:1e6}),'tactic')
  assert.deepEqual(hits,[{e,raw:disciplines[0].tactic.damage,source:'tactic',element:'shock'}])
  assert.equal(p.relayId,e.id);assert.equal(p.relayLeft,disciplines[0].tactic.hold)
  assert.equal(p.tactic,tacticCD(p));assert.equal(p.skill,3)
  assert.deepEqual(room.events.map(e=>e.type),['ability','bolt'])
  assert.equal(step({tactic:true}),undefined)
  advance(Math.ceil(tacticCD(p)/DT)-2)
  assert.equal(p.relayId,0);assert.ok(p.tactic>0)
  assert.equal(step({tactic:true}),'tactic')
})

test('回路天雷 starts at a live mark, requires both sight lines, and has bounded unique hops',()=>{
  for(const wall of [cover(0,-8),cover(1.5,-4)]){
    const {p,room,enemy,hits,step}=arena(0)
    const mark=enemy(-3,-8);enemy(3,-8)
    room.map.blocks.push(wall)
    p.yaw=Math.atan2(-3,8);step({tactic:true})
    assert.equal(p.relayId,mark.id)
    p.yaw=Math.PI;p.ult=1
    assert.equal(step({ultimate:true,tactic:true}),'ultimate')
    assert.deepEqual(hits.map(h=>h.e),[mark,mark]);assert.equal(p.relayId,0)
  }
  const {p,room,enemy,hits,step,ops}=arena(0)
  const first=enemy(0,-6)
  for(let i=0;i<8;i++)enemy(2+i*.45,-7)
  enemy(.2,-8,{post:2})
  const apply=ops.harm
  ops.harm=(e,raw,source,element)=>{
    const hp=e.hp
    apply(e,raw,source,element)
    chargeUltimate(p,hp-e.hp,true,true)
  }
  p.ult=1;p.relayId=room.enemies.at(-1).id;p.relayLeft=DT
  assert.equal(step({ultimate:true}),'ultimate')
  assert.equal(hits.length,disciplines[0].ultimate.max)
  assert.equal(new Set(hits.map(h=>h.e)).size,hits.length)
  assert.equal(hits[0].e,first)
  assert.ok(hits.every(h=>!h.e.post&&h.source==='ultimate'))
  assert.equal(p.ult,0)
})

test('掩护令 restores shields and shortens regen delay only for nearby visible living allies',()=>{
  const {p,room,ally,hits,restores,step}=arena(1)
  room.map.blocks.push(cover(0,-3))
  const near=[ally(-2,-2,{inv:.9}),ally(-2,0),ally(3,0)]
  const excluded=[ally(0,-5),ally(-1,0,{y:4}),ally(11,0),ally(-1,0,{hp:0}),ally(1,0,{online:false}),ally(-5,-4)]
  assert.equal(step({tactic:true}),'tactic')
  const rule=disciplines[1].tactic
  assert.deepEqual(new Set(restores.map(r=>r.q)),new Set([p,...near]))
  assert.ok(restores.every(r=>r.h===0&&r.s===rule.shield))
  assert.ok([p,...near].every(q=>q.healWait===rule.healWait&&q.inv>=rule.immune))
  assert.equal(near[0].inv,.9)
  assert.ok(excluded.every(q=>q.sh===0&&q.healWait===4))
  assert.equal(hits.length,0);assert.equal(p.skill,3)
})

test('熔阵号令 uses a visible bounded AoE and taunts only its surviving unwarded adds',()=>{
  const {p,room,enemy,hits,restores,step}=arena(1)
  room.map.blocks.push(cover(0,-3))
  const ward=enemy(-2,0,{ward:1}),boss=enemy(0,-2,{kind:'titan'}),add=enemy(1,-3),dead=enemy(-1,-1,{hp:10})
  for(let i=0;i<7;i++)enemy(4+i*.5,0)
  const excluded=[enemy(0,-5),enemy(11,0),enemy(-1,-2,{y:5}),enemy(-1,0,{post:1})]
  p.ult=1
  assert.equal(step({ultimate:true}),'ultimate')
  const rule=disciplines[1].ultimate
  assert.equal(p.inv,rule.immune);assert.equal(p.ult,0);assert.equal(restores.length,0)
  assert.equal(hits.length,rule.max)
  assert.equal(add.taunt,p.id);assert.equal(add.tauntUntil,room.time+rule.taunt)
  assert.ok([ward,boss,dead].every(e=>hits.some(h=>h.e===e)&&e.taunt===undefined))
  assert.ok(excluded.every(e=>e.hp===1500&&e.taunt===undefined))
  assert.deepEqual(room.events.map(e=>e.type),['ability','blast'])
})

test('影幕 is a separate defensive G with no dash refresh, damage or displacement',()=>{
  const {p,room,hits,step}=arena(2)
  assert.equal(step({tactic:true}),'tactic')
  const rule=disciplines[2].tactic
  assert.equal(p.tactic,rule.cd);assert.equal(p.hide,rule.hide);assert.equal(p.inv,rule.immune)
  assert.deepEqual([p.x,p.y,p.z,p.boost,p.dash,p.over,p.skill],[0,0,0,0,2,0,3])
  assert.equal(step({tactic:true}),undefined)
  assert.equal(hits.length,0);assert.equal(room.events.length,1)
})

test('绝影裁决 spends on commitment, waits the fixed wind-up, and does not refund its hit',()=>{
  for(const low of [false,true]){
    const {p,enemy,hits,step,advance,ops}=arena(2),rule=disciplines[2].ultimate
    const e=enemy(0,-6,{hp:low?500:1500})
    p.ult=1
    assert.equal(step({ultimate:true}),'ultimate')
    assert.equal(p.ult,0);assert.equal(p.ultWind,rule.wind);assert.equal(p.ultTarget,e.id)
    assert.equal(p.inv,0);assert.equal(p.hide,0)
    const apply=ops.harm
    ops.harm=(...args)=>{apply(...args);chargeUltimate(p,420,true,true)}
    advance(Math.ceil(rule.wind/DT)-1)
    assert.equal(hits.length,0)
    const earned=chargeUltimate(p,80,true)
    step()
    assert.deepEqual(hits,[{e,raw:low?rule.finisher:rule.damage,source:'ultimate',element:undefined}])
    assert.equal(p.ultTarget,0);assert.equal(p.ultWind,0);assert.equal(p.ult,earned)
  }
})

test('execute rechecks its locked target and cannot escape a failed commitment by retargeting',()=>{
  for(const cause of ['cover','height','range','aim','dash','flight','down','target dead']){
    const {p,room,enemy,hits,step,advance}=arena(2),e=enemy(0,-6)
    enemy(2,-7) // Still in the aim cone, and visible even behind the test wall's corner.
    p.ult=1;assert.equal(step({ultimate:true}),'ultimate')
    if(cause==='cover')room.map.blocks.push(cover(0,-3))
    if(cause==='height')e.y=4
    if(cause==='range')e.z=-10
    if(cause==='aim')p.yaw=Math.PI
    if(cause==='dash')p.boost=LEGACY_DASH_SECONDS
    if(cause==='flight')p.flight=1
    if(cause==='down')p.hp=0
    if(cause==='target dead')e.hp=0
    advance(Math.ceil(disciplines[2].ultimate.wind/DT))
    assert.equal(hits.length,0,cause);assert.equal(p.ult,0);assert.equal(p.ultTarget,0)
  }
})

test('X damage goes through real harm and never treats a warded guardian as an exposed execute',()=>{
  const dealt=[]
  for(const ward of [0,1]){
    const {p,room,enemy,ops,step,advance}=arena(2)
    const e=enemy(0,-6,{kind:'titan',hp:2000,max:8000,ward})
    p.pitch=Math.atan2(torsoHeight(e)-EYE,6);p.ult=1
    ops.harm=(e,raw,source,element)=>harm(room,p,e,raw,false,source,{element})
    assert.equal(step({ultimate:true}),'ultimate')
    advance(Math.ceil(disciplines[2].ultimate.wind/DT))
    const hit=room.events.find(a=>a.type==='hit')
    assert.equal(hit.source,'ultimate');assert.equal(hit.stun,false)
    assert.equal(e.ward,ward);assert.equal(p.ult,0);assert.equal(2000-e.hp,hit.d)
    dealt.push(hit.d)
  }
  assert.ok(dealt[0]>0&&dealt[1]>0&&dealt[1]<dealt[0]*.23)
})
