import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ailment,fireWeapon,harm,restore} from '../server/arsenal.js'
import {chargeUltimate,disciplineStep} from '../server/disciplines.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {build} from '../shared/buildcraft.js'
import {disciplines} from '../shared/disciplines.js'
import {boons,cycle,DT,EYE,FIRE,lifeMax,point} from '../shared/rules.js'
import {equippedGun,guns} from '../shared/weapons.js'
import {gearDamage,lootTuning} from '../shared/loot.js'
import {torsoHeight} from '../shared/guardians.js'
import {target,weak} from '../shared/target.js'

const center=e=>point(e,torsoHeight(e))
const roundedCharge=(damage,critical=false,stun=false)=>Math.round(
  (Math.min(420,damage)*(critical?1.2:1)/2400+(stun?.095:0))*1.2*10000)/10000
const stone=(x,z,w=1,d=.02)=>({x,z,w,d,h:4})
function aimAt(p,to){
  p.yaw=Math.atan2(to.x-p.x,p.z-to.z)
  p.pitch=Math.atan2(to.y-p.y-EYE,Math.hypot(to.x-p.x,to.z-p.z))
}
function arena(weapon=0,hero=0){
  const loadout=[weapon,...[0,1,2].filter(id=>id!==weapon).slice(0,2)]
  const r=new Run('RELICS',false,310),p=r.join('shooter',hero,loadout)
  r.start()
  Object.defineProperty(r,'map',{value:{w:64,d:160,blocks:[],pads:[]}})
  Object.assign(r,{enemies:[],events:[],queue:[],drops:[],danger:[],projectiles:[],weaponEffects:[],group:2,time:1,t:60})
  Object.assign(p,{x:0,y:0,z:0,yaw:0,pitch:0,hp:60,sh:0,rank:0,mods:boons.map(()=>0),runes:0,prime:false,
    gun:0,kit:0,swap:0,reload:0,refire:0,ult:0,weaponHeld:true,damage:0,hits:0,kills:0,crits:0,over:0,boost:0,flight:0})
  p.gear=loadout.map(gun=>({gun,level:0,rarity:0,affix:0}))
  r.hitRand=r.rand=()=>1
  r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
  const rewards=[],reward=r.rewardKill.bind(r)
  r.rewardKill=(q,e)=>{rewards.push({id:e.id,ammo:q.ammo[q.gun],shots:q.shots});reward(q,e)}
  const mob=(x=0,z=-6,attrs={})=>Object.assign(r.spawn('guard',false,{x,z}),
    {phase:'move',hp:5000,max:5000,sh:0,ar:0,ward:0,elite:false,affix:undefined,...attrs})
  const events=type=>r.events.filter(e=>e.type===type),hits=()=>events('hit')
  const select=(...keys)=>{for(const key of keys)p.mods[build[key]]=1}
  function fire(alt=false){
    p.refire=0
    const g=equippedGun(p),charged=!alt&&g.primary==='charge'
    if(charged){p.charging=true;p.weaponCharge=1}
    return cycle(p,alt?{alt:true}:charged?{release:true}:{fire:true},DT,
      (gun,isAlt,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},gun,isAlt,commit))
  }
  function step(n){while(n--){r.time+=DT;r.t++;stepWeaponActions(r)}}
  return {r,p,mob,hits,events,select,fire,step,rewards}
}

// Numeric IDs are persistence data: a missing shared edit must not silently
// turn a selection into mods.undefined and let the combat tests pass.
test('third-batch keys are append-only single picks and breaker discloses its exposed-target cost',()=>{
  for(const [offset,key] of ['hawkeye','chamber','heavy','pyre','crystal','blood','breaker','recovery','momentum','tempo','capacitor'].entries()){
    assert.equal(build[key],25+offset,key)
    assert.equal(boons[build[key]].max,1,key)
  }
  const info=boons[build.breaker].info
  assert.match(info,/护盾/);assert.match(info,/护甲/)
  assert.match(info,/裸露|无.*护盾.*护甲/)
  assert.match(info,/10\s*%|90\s*%/)
})

test('zero new selections retain exact legacy harm, splitting, shatter duration and charge',()=>{
  const {r,p,mob,hits}=arena()
  for(const [source,critical,amount,attrs,expected] of [
    ['gun',false,100,{},[100,0,0,100]],['gun',true,100,{},[185,0,0,185]],
    ['burn',false,8,{},[8,0,0,8]],['arc',false,100,{sh:30,ar:20},[100,30,20,50]]
  ]){
    const e=mob(0,-6,attrs)
    harm(r,p,e,amount,critical,source)
    const h=hits().at(-1)
    assert.deepEqual([h.d,h.shield||0,h.armor||0,h.health],expected)
  }
  const e=mob(0,-8,{status:{element:'frost',by:p.id,until:r.time+1}})
  harm(r,p,e,100,false,'arc',{element:'shock'})
  assert.equal(hits().at(-1).d,115);assert.equal(e.brittleUntil,r.time+1.85)
  assert.equal(chargeUltimate({mods:p.mods},240),.1)
  assert.equal(chargeUltimate({},240,true,true),.215)
  assert.equal(chargeUltimate({},420),.175)
})

test('hawkeye multiplies only direct gun weakpoints, retaining weapon identity and legacy weakpoint ranks',()=>{
  for(const weapon of [0,1,2,3]){
    const {r,p,mob,hits,select}=arena()
    select('hawkeye');p.mods[4]=2
    harm(r,p,mob(),100,true,'gun',{weapon,slot:2})
    assert.equal(hits().at(-1).d,Math.round(100*guns[weapon].crit*2*1.25))
  }
  for(const [source,critical,derivative,expected] of [
    ['gun',false,false,100],['gun',true,true,185],['arc',true,false,100],['burn',true,false,100]
  ]){
    const {r,p,mob,hits,select}=arena();select('hawkeye')
    harm(r,p,mob(),100,critical,source,{weapon:0,derivative})
    assert.equal(hits()[0].d,expected)
  }
})

test('chamber and heavy boost real primary and alternate shots without changing gearDamage',()=>{
  for(const [key,mult] of [['chamber',1.18],['heavy',1.2]])for(const [weapon,alt] of [[0,false],[1,true]]){
    const {p,mob,hits,select,fire}=arena(weapon),e=mob(0,-3),raw=gearDamage(p)
    select(key);assert.equal(gearDamage(p),raw)
    aimAt(p,weak(e));assert.equal(fire(alt)&FIRE,FIRE)
    const h=hits()[0],g=guns[weapon]
    assert.equal(h.crit,true)
    assert.equal(h.d,Math.round(raw*(alt?g.alt.mult:1)*g.crit*(weapon===0?.97:1.16)*mult))
    assert.equal(h.weapon,weapon);assert.equal(h.gun,0)
    assert.equal(gearDamage(p),raw)
  }
})

test('direct gun relics stack once and never boost secondary damage or stock shield piercing',()=>{
  const a=arena();a.select('hawkeye','chamber','heavy')
  harm(a.r,a.p,a.mob(),100,true)
  assert.equal(a.hits()[0].d,Math.round(100*1.85*1.25*1.18*1.2))
  for(const source of ['arc','blast','flashover','burn','pulse','tactic','ultimate']){
    const {r,p,mob,hits,select}=arena();select('hawkeye','chamber','heavy')
    harm(r,p,mob(),100,true,source)
    assert.equal(hits()[0].d,100,source);assert.equal(p.ult,0,source)
  }
  const {r,p,mob,hits,select}=arena(2);select('hawkeye','chamber','heavy')
  const e=mob(0,-6,{sh:1000,ar:400})
  harm(r,p,e,100,false,'gun',{weapon:2,element:'frost',mechanism:9,derivative:true})
  assert.deepEqual([hits()[0].d,hits()[0].health,e.sh,e.ar],[96,0,904,400])
  assert.equal(e.resonanceCD,undefined)
  // Stock hops already use source='gun'; preserve that legacy charge seam.
  assert.equal(p.ult,.04)
})

test('stock chain hops do not inherit direct relics or recursively launch a legendary',()=>{
  for(const picked of [false,true]){
    const {p,mob,hits,events,select,fire}=arena(4)
    p.gear[0]={gun:4,level:0,rarity:3,affix:6}
    if(picked)select('hawkeye','chamber','heavy')
    const root=mob(0,-10),hop=mob(7,-10),last=mob(12,-10),raw=gearDamage(p)
    aimAt(p,center(root));fire()
    assert.deepEqual(hits().map(h=>[h.mob,h.d]),[
      [root.id,Math.round(raw*.97*(picked?1.18*1.2:1))],
      [hop.id,Math.round(raw*.55*.97)],[last.id,Math.round(raw*.55**2*.97)]])
    assert.equal(events('bolt').filter(e=>e.mechanism===6).length,0)
  }
})

test('pyre doubles actual burn ticks, never direct ember or other sources, and never recharges',()=>{
  for(const [source,element,expected] of [['burn',undefined,200],['gun','ember',116],['arc','ember',116],['blast',undefined,100]]){
    const {r,p,mob,hits,select}=arena();select('pyre')
    harm(r,p,mob(),100,false,source,{element})
    assert.equal(hits()[0].d,expected,source)
  }
  const {r,p,mob,hits,select}=arena();select('pyre','capacitor')
  const e=mob()
  harm(r,p,e,10,false,'gun',{element:'ember'})
  const charged=p.ult
  assert.equal(charged,roundedCharge(12))
  for(let i=0;i<2;i++){
    r.time+=.61;ailment(r,e)
    assert.equal(hits().at(-1).source,'burn');assert.equal(hits().at(-1).d,16)
    const count=hits().length;ailment(r,e);assert.equal(hits().length,count)
    assert.equal(p.ult,charged)
  }
  assert.equal(e.hp,5000-12-32)
  p.mods[build.element]=2;r.time+=.61;ailment(r,e)
  assert.equal(hits().at(-1).d,20);assert.equal(p.ult,charged)
})

test('pyre cannot tick expired, dead, untouched-post or ownerless marks',()=>{
  for(const cause of ['expired','dead','post','ownerless','not ember','not due']){
    const {r,p,mob,hits,select}=arena();select('pyre','capacitor')
    const e=mob(0,-6,{status:{element:'ember',by:p.id,until:4,next:1}})
    if(cause==='expired')e.status.until=r.time
    if(cause==='dead')e.hp=0
    if(cause==='post')e.post=1
    if(cause==='ownerless')e.status.by=-1
    if(cause==='not ember')e.status.element='shock'
    if(cause==='not due')e.status.next=2
    ailment(r,e)
    assert.equal(hits().length,0,cause);assert.equal(p.ult,0,cause)
  }
})

test('crystal extends both real shatter directions to three seconds, not their initial damage',()=>{
  for(const picked of [false,true])for(const [old,element] of [['frost','shock'],['shock','frost']]){
    const {r,p,mob,hits,select}=arena()
    if(picked)select('crystal')
    const e=mob(0,-6,{status:{element:old,by:p.id,until:4}})
    harm(r,p,e,100,false,'arc',{element})
    assert.equal(hits()[0].reaction,'shatter')
    assert.equal(hits()[0].d,old==='shock'?125:115)
    assert.equal(e.brittleUntil,r.time+(picked?3:1.85))
    r.time+=2;harm(r,p,e,100,false,'arc')
    assert.equal(hits().at(-1).d,picked?112:100)
    r.time=4;harm(r,p,e,100,false,'arc');assert.equal(hits().at(-1).d,100)
  }
})

test('crystal does not extend same/expired/cooldown marks, other reactions, zero damage or dead targets',()=>{
  for(const cause of ['same','expired','cooldown','flashover','zero','lethal','dead']){
    const {r,p,mob,hits,select}=arena();select('crystal')
    const e=mob(0,-6,{status:{element:'frost',by:p.id,until:4}})
    let element='shock',amount=100
    if(cause==='same')element='frost'
    if(cause==='expired')e.status.until=r.time
    if(cause==='cooldown')e.reactionAt=2
    if(cause==='flashover')element='ember'
    if(cause==='zero')amount=0
    if(cause==='lethal')e.hp=1
    if(cause==='dead')e.hp=0
    harm(r,p,e,amount,false,'arc',{element})
    assert.equal(e.brittleUntil,undefined,cause)
    if(cause==='dead')assert.equal(hits().length,0)
  }
})

test('blood heals eight only on a real kill, and replaying a corpse cannot heal or reward twice',()=>{
  for(const source of ['gun','arc','burn','blast','flashover','ultimate']){
    const {r,p,mob,hits,events,select,rewards}=arena();select('blood')
    const e=mob(0,-6,{hp:10,elite:true})
    harm(r,p,e,1,false,source)
    assert.equal(p.hp,60);assert.equal(events('relic').length,0)
    harm(r,p,e,100,false,source)
    assert.equal(p.hp,68);assert.equal(p.kills,1);assert.equal(r.fallen,1)
    assert.deepEqual(events('relic').map(({by,boon,value})=>({by,boon,value})),[{by:p.id,boon:build.blood,value:8}])
    assert.equal(rewards.length,1);assert.equal(r.drops.filter(d=>d.mob===e.id).length,1)
    const count=r.events.length,damage=p.damage
    harm(r,p,e,100,false,source)
    assert.equal(r.events.length,count);assert.equal(p.hp,68);assert.equal(p.damage,damage)
    assert.equal(rewards.length,1);assert.equal(hits().filter(h=>h.kill).length,1)
  }
})

test('blood clamps real healing, cannot revive, and does not claim legacy healing or emit full-health spam',()=>{
  for(const [mode,delta,feedback] of [['clipped',3,[3]],['full',0,[]],['down',0,[]],['legacy full',3,[]],['legacy',13,[8]],['unpicked',5,[]]]){
    const {r,p,mob,events,select}=arena()
    if(mode!=='unpicked')select('blood')
    if(mode.startsWith('legacy')||mode==='unpicked'){p.mods[11]=1;p.mods[5]=1}
    p.hp=mode==='full'?lifeMax(p):mode==='down'?0:mode==='clipped'||mode==='legacy full'?lifeMax(p)-3:60
    const before=p.hp
    harm(r,p,mob(0,-6,{hp:1}),100,false,'arc')
    assert.equal(p.hp,before+delta,mode)
    assert.deepEqual(events('relic').map(e=>e.value),feedback,mode)
    if(mode.startsWith('legacy')||mode==='unpicked')assert.equal(p.sh,6)
  }
})

test('breaker multiplies shield/armor force after sunder, but reduces only initially fully exposed targets',()=>{
  for(const layer of ['sh','ar'])for(const sunder of [0,2]){
    const {r,p,mob,hits,select}=arena();select('breaker');p.mods[build.sunder]=sunder
    const e=mob(0,-6,{[layer]:1000})
    harm(r,p,e,100,false,'arc')
    const damage=Math.round(100*(1+.24*sunder)*1.35)
    assert.equal(hits()[0].d,damage);assert.equal(e[layer],1000-damage);assert.equal(e.hp,5000)
  }
  for(const source of ['gun','arc','burn','ultimate']){
    const {r,p,mob,hits,select}=arena();select('breaker');p.mods[build.sunder]=2
    harm(r,p,mob(),100,false,source)
    assert.deepEqual([hits()[0].layer,hits()[0].d,hits()[0].health],['flesh',90,90],source)
  }
  const {r,p,mob,hits,select}=arena();select('breaker')
  harm(r,p,mob(0,-6,{ward:1}),100,false,'arc')
  assert.deepEqual([hits()[0].layer,hits()[0].d],['shield',23])
})

test('breaker does not impose the flesh penalty midway through a shield/armor overflow hit',()=>{
  for(const layer of ['sh','ar']){
    const {r,p,mob,hits,select}=arena();select('breaker')
    const e=mob(0,-6,{[layer]:50})
    harm(r,p,e,100,false,'arc')
    assert.deepEqual([hits()[0].d,hits()[0].health,hits()[0].broken],[113,63,true])
    assert.equal(e[layer],0)
    harm(r,p,e,100,false,'arc');assert.equal(hits().at(-1).d,90)
  }
  const {r,p,mob,hits,select}=arena();select('breaker')
  harm(r,p,mob(0,-6,{sh:60,ar:20}),100,false,'arc')
  assert.deepEqual([hits()[0].shield,hits()[0].armor,hits()[0].health,hits()[0].d],[60,20,41,121])
})

test('breaker exposure cost also applies to a real naked ambush opening and consumed weakpoint bonus',()=>{
  for(const picked of [false,true]){
    const {r,p,mob,hits,select}=arena()
    if(picked)select('breaker')
    const e=mob(0,-40,{post:4,weaponMark:{until:4,bonus:58}}),waves=[]
    r.wave=(...args)=>waves.push(args)
    harm(r,p,e,100,true,'gun')
    const expected=Math.round((100*1.85+58)*(picked?.9:1))+Math.round(5000*.04*(picked?.9:1))
    assert.deepEqual(waves,[[4,p.id,'ambush']])
    assert.equal(hits()[0].d,expected);assert.equal(hits()[0].health,expected)
    assert.equal(e.hp,5000-expected);assert.equal(e.weaponMark,null)
  }
})

test('capacitor scales actual gain before 10000-precision rounding, preserving the 420 and full-meter caps',()=>{
  const mods=boons.map(()=>0);mods[build.capacitor]=1
  const charge=(amount,critical=false,stun=false)=>chargeUltimate({mods},amount,critical,stun)
  assert.equal(charge(240),.12);assert.equal(charge(240,true),.144)
  assert.equal(charge(0,false,true),.114)
  assert.equal(charge(3),.0015)
  assert.equal(charge(420),.21);assert.equal(charge(Number.MAX_VALUE),.21)
  assert.equal(charge(420,true,true),.366)
  assert.equal(charge(240,'true',1),.12)
  for(const amount of [undefined,null,NaN,Infinity,-Infinity,-1,'240',{},[]]){
    const p={mods,ult:.37}
    assert.equal(chargeUltimate(p,amount,true,true),.37)
  }
  assert.equal(chargeUltimate({mods,ult:.99},240),1)
  assert.equal(chargeUltimate({mods,ult:NaN},0),0)
})

test('capacitor credits resolved shield, mitigated and overkill damage, not requested raw damage',()=>{
  for(const [attrs,critical,expected] of [[{hp:7},true,7],[{sh:1000},false,100],[{kind:'titan',ward:1},false,16]]){
    const {r,p,mob,hits,select}=arena();select('capacitor')
    harm(r,p,mob(0,-6,attrs),100,critical,'gun')
    assert.equal(hits()[0].d,expected)
    assert.equal(p.ult,roundedCharge(expected,critical))
  }
  for(const source of ['burn','arc','blast','flashover','pulse','tactic','ultimate']){
    const {r,p,mob,select}=arena();select('capacitor','pyre');p.ult=.37
    harm(r,p,mob(),100,true,source)
    assert.equal(p.ult,.37,source)
  }
})

test('capacitor leaves legacy gun-derivative charge unchanged instead of multiplying it',()=>{
  const {r,p,mob,hits,select}=arena();select('capacitor')
  harm(r,p,mob(),100,false,'gun',{derivative:true})
  assert.equal(hits()[0].d,100);assert.equal(p.ult,.0417)
  p.ult=0
  harm(r,p,mob(),100,false,'gun')
  assert.equal(hits()[1].d,100);assert.equal(p.ult,.05)
})

test('ultimate noRefund still isolates real kill derivatives and synchronous charge callbacks for all heroes',()=>{
  for(const hero of [0,1,2]){
    const {r,p,mob,hits,select}=arena(0,hero);select('capacitor','pyre','blood')
    p.mods[1]=1;p.ult=1
    const root=mob(0,-6,{hp:1}),neighbor=mob(1,-6,{hp:1})
    aimAt(p,center(root))
    const ops={restore,harm(e,raw,source,element){
      harm(r,p,e,raw,false,source,{element})
      assert.equal(chargeUltimate(p,420,true,true),0)
    }}
    assert.equal(disciplineStep(r,p,{ultimate:true},ops),'ultimate')
    if(hero===2)for(let i=0;i<Math.ceil(disciplines[2].ultimate.wind/DT);i++){
      r.time+=DT;disciplineStep(r,p,{},ops)
    }
    assert.equal(root.hp,0);assert.equal(neighbor.hp,0)
    assert.equal(p.kills,2);assert.equal(p.ult,0)
    assert.ok(hits().some(h=>h.source==='blast'))
    harm(r,p,mob(0,-12),100,false,'gun')
    assert.equal(p.ult,.05)
  }
})

test('ultimate charge isolation is released even if its damage callback throws',()=>{
  const {r,p,mob,select}=arena();select('capacitor')
  const e=mob();aimAt(p,center(e));p.ult=1
  assert.throws(()=>disciplineStep(r,p,{ultimate:true},{harm(){
    assert.equal(chargeUltimate(p,420,true,true),0)
    throw new Error('damage callback')
  }}),/damage callback/)
  harm(r,p,e,100,false,'gun');assert.equal(p.ult,.05)
})

test('delayed direct and legendary payloads retain launch gear/element/slot/resonance, without boosted or recursive extras',()=>{
  const {r,p,mob,hits,events,select,fire,step}=arena(5)
  select('hawkeye','chamber','heavy','capacitor')
  p.loadout[2]=2
  p.gear=p.loadout.map(gun=>({gun,level:2,rarity:3,affix:0}))
  p.gear[0].affix=7;p.resonance={mode:'element',slots:[0,2]}
  const root=mob(2,-20),one=mob(4,-20),two=mob(4.7,-20)
  const covered=mob(2,-23.8),idle=mob(3.5,-20,{post:1}),high=mob(2,-20,{y:8})
  r.map.blocks.push(stone(2,-21.8))
  p.pitch=.3;const raw=gearDamage(p)
  fire();assert.equal(hits().length,0)
  p.gear[0]={gun:5,level:5,rarity:3,affix:10};p.gun=1;p.kit=8;p.resonance=null
  step(51)
  const direct=hits().filter(h=>h.source==='gun'),extras=hits().filter(h=>h.mechanism===7&&h.source==='blast')
  assert.equal(direct.length,1);assert.equal(direct[0].mob,root.id)
  assert.equal(direct[0].reaction,'flashover')
  assert.equal(direct[0].d,Math.round(raw*(1+lootTuning.elementDamage)*1.24*1.16*1.18*1.2))
  assert.deepEqual(extras.map(h=>[h.mob,h.d]),[[one.id,Math.round(raw*.2*1.16)],[two.id,Math.round(raw*.1*1.16)]])
  assert.equal(events('blast').filter(e=>e.mechanism===7).length,1)
  assert.ok(hits().filter(h=>h.activation).every(h=>h.weapon===5&&h.gun===0&&h.kit===0&&h.element==='ember'&&h.target===root.id))
  assert.equal(p.ult,roundedCharge(direct[0].d))
  for(const e of [covered,idle,high])assert.equal(e.hp,5000)
  assert.equal(r.weaponEffects.length,0)
})

test('a delayed plain launch cannot acquire changed quality, a legendary or resonance before impact',()=>{
  const {r,p,mob,hits,events,select,fire,step}=arena(5)
  select('chamber','heavy','capacitor')
  const root=mob(2,-20),extra=mob(4,-20),raw=gearDamage(p)
  p.pitch=.3;fire()
  p.gear=p.loadout.map(gun=>({gun,level:5,rarity:3,affix:0}))
  p.gear[0].affix=7;p.resonance={mode:'element',slots:[0,2]}
  step(51)
  assert.equal(hits().length,1);assert.equal(hits()[0].mob,root.id)
  assert.equal(hits()[0].d,Math.round(raw*1.16*1.18*1.2))
  assert.equal(hits()[0].reaction,undefined);assert.equal(root.resonanceCD,undefined)
  assert.equal(events('blast').filter(e=>e.mechanism===7).length,0)
  assert.equal(extra.hp,5000);assert.equal(p.ult,roundedCharge(hits()[0].d))
  assert.equal(r.weaponEffects.length,0)
})

test('relic-enhanced primary piercing still cannot hit, charge, heal or proc through solid cover',()=>{
  const {r,p,mob,hits,events,select,fire,rewards}=arena(2)
  select('hawkeye','chamber','heavy','breaker','blood','capacitor')
  p.gear[0]={gun:2,level:2,rarity:3,affix:9}
  const e=mob(0,-10,{hp:1,sh:1000,ar:1000})
  r.map.blocks.push(stone(0,-5));aimAt(p,weak(e));fire()
  assert.deepEqual([e.hp,e.sh,e.ar,p.ult,p.hp],[1,1000,1000,0,60])
  assert.equal(hits().length,0);assert.equal(rewards.length,0);assert.equal(events('relic').length,0)
})

test('real legendary kills heal and reward once per victim, but charge only the committed direct hit',()=>{
  const {r,p,mob,hits,events,select,fire,rewards}=arena()
  select('hawkeye','chamber','heavy','blood','capacitor')
  p.gear[0]={gun:0,level:0,rarity:3,affix:6};p.ammo[0]=1
  const victims=[mob(0,-10,{hp:1}),mob(2,-10,{hp:1}),mob(4,-10,{hp:1})]
  aimAt(p,center(victims[0]));assert.equal(fire()&FIRE,FIRE)
  assert.equal(p.ammo[0],0);assert.equal(p.shots,1);assert.equal(p.hits,1)
  assert.equal(p.hp,84);assert.equal(p.kills,3);assert.equal(r.fallen,3)
  assert.deepEqual(rewards.map(e=>e.id),victims.map(e=>e.id))
  assert.ok(rewards.every(e=>e.ammo===0&&e.shots===1))
  assert.equal(events('relic').length,3);assert.equal(hits().length,3)
  assert.equal(p.ult,.0005)
  const count=r.events.length
  for(const e of victims)harm(r,p,e,1000,false,'gun',{mechanism:6})
  assert.equal(r.events.length,count);assert.equal(p.hp,84);assert.equal(rewards.length,3)
})
