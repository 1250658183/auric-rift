import {seedSecond} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {guns} from '../shared/weapons.js'
import {affixPool,gearDamage,gearMechanism,gearCap,lootTuning} from '../shared/loot.js'
import {boons,cycle,DT,FIRE,ALT,SWAP,RELOAD,IDLE,loadTime} from '../shared/rules.js'
import {Run} from '../server/run.js'
import {lootState,smith} from '../server/loot.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`)
function player(){
  return {hero:0,gun:0,loadout:[0,1,2],gear:[0,1,2].map(gun=>({gun,level:0,rarity:0,affix:0})),
    mods:boons.map(()=>0),ammo:[30,7,10],refire:0,swap:0,reload:0,reloadSpan:0,shots:0,focus:0,
    resonance:null,ammoRescue:[0,0,0],backgroundReload:[0,0,0],backgroundSpan:[0,0,0]}
}
function linked(){
  const p=player()
  p.gear=p.gear.map(item=>({...item,rarity:2,affix:0}))
  p.resonance={mode:'reload',slots:[0,1]}
  return p
}

test('quality ledger is additive, bounded, and has eighteen effective legendary pools',()=>{
  const p=player(),expected=[0,.15,.30,.45]
  for(let rarity=0;rarity<4;rarity++)for(let level=0;level<=5;level++){
    p.gear[0]={gun:0,level,rarity,affix:0}
    near(gearDamage(p)/guns[0].dmg,1+level*.06+expected[rarity])
  }
  const pools=[[6,9,10],[7,10],[9,10],[9,10],[6,9,10],[7,10],
    [7,10],[9,10],[6,10],[8,10],[7,10],[11,10],
    [6,9,10],[7,10],[9,10],[6,10],[7,9,10],[6,7,10]]
  for(const g of guns){
    assert.deepEqual(affixPool(g.id,3),pools[g.id])
    assert.ok(Object.isFrozen(affixPool(g.id,3)))
    for(const affix of pools[g.id]){
      p.loadout[0]=g.id;p.gear[0]={gun:g.id,level:5,rarity:3,affix}
      assert.equal(gearMechanism(p),affix)
      near(gearDamage(p)/g.dmg,1.75)
    }
    p.gear[0].affix=g.id===9?11:8
    assert.equal(gearMechanism(p),0,'inapplicable catalog/affix pair is not effective gear')
  }
  assert.equal(lootTuning.levelDamage,.06)
})

test('empty continuation commits exactly once before impact and only on real exhaustion',()=>{
  const p=player();p.gear[0]={gun:0,level:0,rarity:3,affix:10};p.ammo[0]=1
  let impacts=0
  const flags=cycle(p,{fire:true},DT,(_gun,_alt,commit)=>{
    commit();impacts++
    assert.equal(p.ammo[0],9)
    assert.equal(p.shots,1)
    assert.equal(p.ammoRescue[0],3)
    return true
  })
  assert.equal(flags&FIRE,FIRE);assert.equal(impacts,1)
  p.refire=0;p.ammo[0]=1
  cycle(p,{fire:true})
  assert.equal(p.ammo[0],0,'cooldown prevents another continuation')
  const cooldown=p.ammoRescue[0]
  for(let i=0;i<6;i++)cycle(p,{fire:true})
  assert.equal(p.ammo[0],0,'dry trigger starts a real reload after existing fire recovery')
  assert.ok(p.reload>0);assert.ok(p.ammoRescue[0]<cooldown)
  p.reload=0;p.refire=0;p.ammo[0]=3;p.ammoRescue[0]=0
  const alt=cycle(p,{alt:true})
  assert.equal(alt&(FIRE|ALT),FIRE|ALT)
  assert.equal(p.ammo[0],9,'actual alternate ammo exhaustion is eligible')
})

test('invalid action, dry input, swaps, and nonlegendary gear never fabricate continuation',()=>{
  for(const input of [{fire:true},{alt:true},{reload:true},{gun:1}]){
    const p=player();p.gear[0]={gun:0,level:0,rarity:3,affix:10};p.ammo[0]=0
    cycle(p,input)
    assert.equal(p.ammo[0],0);assert.equal(p.ammoRescue[0],0)
  }
  const p=player();p.gear[0]={gun:0,level:0,rarity:3,affix:10};p.ammo[0]=1
  assert.equal(cycle(p,{fire:true},DT,()=>false)&FIRE,0)
  assert.equal(p.ammo[0],1);assert.equal(p.ammoRescue[0],0)
  p.gear[0].rarity=2
  cycle(p,{fire:true})
  assert.equal(p.ammo[0],0);assert.equal(p.ammoRescue[0],0)
})

test('linked holstering starts elapsed reload without instant swap ammunition',()=>{
  const p=linked();p.ammo=[0,0,10]
  const span=loadTime(p)
  assert.equal(cycle(p,{gun:1})&SWAP,SWAP)
  assert.deepEqual(p.ammo,[0,0,10])
  near(p.backgroundReload[0],span);near(p.backgroundSpan[0],span)
  let elapsed=0
  while(elapsed+DT<span-1e-7){
    cycle(p,IDLE);elapsed+=DT
    assert.equal(p.ammo[0],0)
  }
  cycle(p,IDLE)
  assert.equal(p.ammo[0],gearCap(p,0))
  assert.equal(p.backgroundReload[0],0)
})

test('repeated legal switching neither restarts nor accelerates background reload',()=>{
  const p=linked();p.ammo=[0,0,10]
  const span=loadTime(p)
  cycle(p,{gun:1})
  let elapsed=0,swaps=1
  for(let i=0;i<240;i++){
    const before=p.backgroundReload[0]
    const flags=cycle(p,{gun:p.gun===0?1:0})
    if(flags&SWAP)swaps++
    elapsed+=DT
    if(elapsed<span-1e-7){
      assert.equal(p.ammo[0],0)
      near(p.backgroundReload[0],Math.max(0,before-DT))
    }else assert.equal(p.ammo[0],gearCap(p,0))
  }
  assert.ok(swaps>12)
})

test('switching back adopts the remaining reload instead of a second timer',()=>{
  const p=linked();p.ammo[0]=0
  cycle(p,{gun:1})
  for(let i=0;i<15;i++)cycle(p,IDLE)
  assert.equal(cycle(p,{gun:0})&SWAP,SWAP)
  near(p.reload,p.backgroundReload[0]);near(p.reloadSpan,p.backgroundSpan[0])
  let completed=0
  while(p.backgroundReload[0]>0){
    const before=p.backgroundReload[0]
    cycle(p,{reload:true})
    if(before>DT+1e-7)assert.equal(p.ammo[0],0)
    if(!p.backgroundReload[0])completed++
  }
  assert.equal(completed,1);assert.equal(p.reload,0);assert.equal(p.ammo[0],gearCap(p,0))
  for(let i=0;i<60;i++)cycle(p,{reload:true})
  assert.equal(p.reload,0)
})

test('manual reload progress transfers once and external full refills cancel background work',()=>{
  const p=linked();p.ammo[0]=0
  assert.equal(cycle(p,{reload:true})&RELOAD,RELOAD)
  for(let i=0;i<20;i++)cycle(p,IDLE)
  const remaining=p.reload
  cycle(p,{gun:2})
  near(p.backgroundReload[0],remaining)
  p.ammo[0]=gearCap(p,0)
  cycle(p,IDLE)
  assert.equal(p.backgroundReload[0],0);assert.equal(p.backgroundSpan[0],0)
})

test('all weapon models use their own original reload time when holstered for an unrelated gun',()=>{
  for(const g of guns){
    const p=linked()
    p.loadout=p.loadout.map(i=>(g.id+i)%guns.length)
    p.gear=p.gear.map((item,i)=>({...item,gun:p.loadout[i]}))
    p.mods[2]=1
    const full=gearCap(p,0)
    for(const count of new Set([0,full-1,full])){
      const q=structuredClone(p)
      q.ammo[0]=count
      const duration=count===full?0:loadTime(q)
      assert.equal(cycle(q,{gun:2}),SWAP)
      assert.equal(q.ammo[0],count)
      assert.deepEqual(q.backgroundReload,[duration,0,0],g.name)
      assert.deepEqual(q.backgroundSpan,[duration,0,0])
    }
  }
})

test('cyclic touch swaps can leave both linked guns reloading, never the third one',()=>{
  for(let a=0;a<3;a++){
    const b=(a+1)%3,third=(a+2)%3,p=linked()
    p.resonance.slots=[a,b]
    p.gun=a;p.ammo=[2,2,2]
    const first=loadTime(p)
    cycle(p,{gun:b})
    for(let i=0;i<15;i++)cycle(p,IDLE)
    const second=loadTime(p)
    assert.equal(cycle(p,{gun:third}),SWAP)
    near(p.backgroundReload[a],first-16*DT)
    near(p.backgroundReload[b],second)
    assert.equal(p.reload,0)
    for(let i=0;i<15;i++)cycle(p,IDLE)
    assert.equal(cycle(p,{gun:a}),SWAP)
    near(p.reload,first-32*DT);near(p.reloadSpan,first)
    near(p.backgroundReload[b],second-16*DT)
    assert.equal(p.backgroundReload[third],0)
    assert.deepEqual(p.ammo,[2,2,2])
    for(let i=0;i<180;i++)cycle(p,IDLE)
    assert.equal(p.ammo[a],gearCap(p,a))
    assert.equal(p.ammo[b],gearCap(p,b))
    assert.equal(p.ammo[third],2)
    assert.deepEqual(p.backgroundReload,[0,0,0])
    assert.deepEqual(p.backgroundSpan,[0,0,0])
  }
})

test('losing a supply link while holding the third weapon cancels both pending loads without rewards',()=>{
  for(const lost of ['rarity','replaced']){
    const p=linked();p.ammo=[1,2,3]
    cycle(p,{gun:1})
    for(let i=0;i<15;i++)cycle(p,IDLE)
    cycle(p,{gun:2})
    assert.ok(p.backgroundReload[0]>0&&p.backgroundReload[1]>0)
    if(lost==='rarity')p.gear[1].rarity=1
    else p.resonance.mode='element'
    for(let i=0;i<180;i++)assert.equal(cycle(p,IDLE)&RELOADED,0)
    assert.deepEqual(p.backgroundReload,[0,0,0])
    assert.deepEqual(p.backgroundSpan,[0,0,0])
    assert.deepEqual(p.ammo,[1,2,3])
  }
})

test('server and client replay agree across a cyclic switch, a manual cancellation and a mid-load resync',()=>{
  const room=new Run('SUPPLY',true,42),p=room.join('tester',0)
  room.start(false)
  room.phase='forge';p.coins=60
  p.gear[0].rarity=2
  seedSecond(room,p,2,2)
  assert.ok(smith(room,p,'reload',0,1))
  room.phase='play';p.ammo=[3,0,2]
  const snapshot=()=>{
    const {gear,resonance}=lootState(p)
    return structuredClone({...room.snapshot().players[0],gear,resonance,
      ammoRescue:p.ammoRescue,backgroundReload:p.backgroundReload,backgroundSpan:p.backgroundSpan})
  }
  let predicted=snapshot()
  for(let i=0;i<210;i++){
    const gun=i<16?2:i<32?1:i<48?0:2
    const c={...IDLE,n:i+1,gun,reload:i===15,yaw:0,pitch:0}
    cycle(predicted,c)
    room.control(p,c)
    for(const key of ['gun','ammo','stock','reload','reloadSpan','swap','backgroundReload','backgroundSpan'])
      assert.deepEqual(predicted[key],p[key],key+' on tick '+i)
    if(i===15)assert.ok(p.reload>0)
    if(i===16)assert.equal(p.backgroundReload[2],0)
    if(i===48){
      assert.ok(p.backgroundReload[0]>0&&p.backgroundReload[1]>0)
      predicted=snapshot()
    }
  }
  assert.deepEqual(p.ammo,[gearCap(p,0),gearCap(p,1),2])
})

test('background reload follows elapsed simulation time at 30/60/144Hz and cooldown survives reload',()=>{
  for(const hz of [30,60,144]){
    const p=linked();p.ammo[0]=0
    const dt=1/hz,span=loadTime(p)
    cycle(p,{gun:1},dt)
    let elapsed=0
    while(!p.ammo[0]){cycle(p,IDLE,dt);elapsed+=dt;assert.ok(elapsed<span+dt+1e-7)}
    assert.ok(elapsed>=span-1e-7)
  }
  const p=player();p.gear[0]={gun:0,level:0,rarity:3,affix:10};p.ammo[0]=1
  cycle(p,{fire:true});const cooldown=p.ammoRescue[0]
  p.refire=0;cycle(p,{reload:true})
  assert.ok(p.ammoRescue[0]<cooldown&&p.ammoRescue[0]>0)
  p.ammo[0]=gearCap(p,0);cycle(p,IDLE)
  assert.ok(p.ammoRescue[0]>0,'an external refill does not reset the continuation cooldown')
})

import {build,buildThemes,activeAwakening,awakeningRank,draftable} from '../shared/buildcraft.js'
import {affixes,gearReload,gearAltAmmo} from '../shared/loot.js'
import {PROTOCOL,RELOADED,heroes,cap,lifeMax,shieldMax,shotTime,skillCD,motor,place} from '../shared/rules.js'
import {disciplines,dashStyle,tacticCD,tuningPresets} from '../shared/disciplines.js'

const legacyCaps=[2,2,3,2,2,3,2,2,1,2,2,2]
const routes=[[build.rail,build.relay],[build.bulwark,build.challenge],[build.execute,build.veil]]
const relicKeys=['hawkeye','chamber','heavy','pyre','crystal','blood','breaker','recovery','momentum','tempo','capacitor']
const flatMap={w:100,d:100,blocks:[],pads:[]}

function runner(hero=0){
  const p=player();p.hero=hero
  place(p,flatMap)
  p.ammo=[0,0,0]
  return p
}

test('third-batch build IDs preserve the legacy ledger and classify every added entry explicitly',()=>{
  assert.equal(PROTOCOL,36);assert.equal(RELOADED,16);assert.equal(boons.length,36)
  assert.deepEqual(boons.slice(0,25).map(b=>b.name),[
    '雷池','炽心','烈风','飞羽','星火','护心镜','日冕','逆流','拔刃','共振','破甲','丰饶',
    '吉兆','元素导体','同调','崩甲','碎镜过载','震膛','轻骨','贯天雷','联弧供弹','守誓壁垒','炉心挑战','断命','暗渡'
  ])
  assert.deepEqual(boons.slice(0,12).map(b=>b.max),legacyCaps)
  for(let i=0;i<16;i++)assert.equal(boons[i].kind,'boon')
  for(let i=16;i<19;i++){assert.equal(boons[i].kind,'relic');assert.equal(boons[i].max,1)}
  for(let i=19;i<25;i++){
    assert.equal(boons[i].kind,'awakening');assert.equal(boons[i].max,3)
    assert.equal(boons[i].hero,Math.floor((i-19)/2))
  }
  relicKeys.forEach((key,index)=>{
    const id=25+index,b=boons[id]
    assert.equal(build[key],id);assert.equal(b.kind,'relic');assert.equal(b.max,1)
    assert.equal(b.hero,undefined);assert.match(b.info,/。代价是.+[0-9].*。$/)
  })
})

test('draftable rejects invalid IDs and enforces legacy, common and relic caps independently',()=>{
  const p=player()
  for(const id of [-1,.5,NaN,Infinity,-Infinity,'0',null,undefined,36,1000])assert.equal(draftable(p,id),false)
  for(let id=0;id<boons.length;id++){
    if(boons[id].kind==='awakening')continue
    for(let rank=0;rank<=boons[id].max;rank++){
      p.mods[id]=rank
      assert.equal(draftable(p,id),rank<boons[id].max,`ID ${id}, rank ${rank}`)
    }
    p.mods[id]=0
  }
  p.mods[build.rail]=1
  for(const key of relicKeys)assert.equal(draftable(p,build[key]),true,'new relics are not hero routes')
})

test('all six awakening routes upgrade to rank three without unlocking their sibling or another hero',()=>{
  for(const [hero,pair] of routes.entries())for(const id of pair){
    const p=player();p.hero=hero
    assert.equal(awakeningRank(p),0);assert.equal(activeAwakening(p),undefined)
    for(const [otherHero,otherPair] of routes.entries())for(const other of otherPair)
      assert.equal(draftable(p,other),otherHero===hero)
    for(let rank=1;rank<=3;rank++){
      p.mods[id]=rank
      assert.equal(activeAwakening(p),id);assert.equal(awakeningRank(p),rank)
      for(const otherPair of routes)for(const other of otherPair)
        assert.equal(draftable(p,other),other===id&&rank<3)
    }
    p.mods[id]=99;assert.equal(awakeningRank(p),3);assert.equal(draftable(p,id),false)
    p.mods[id]=1.9;assert.equal(awakeningRank(p),1)
    p.mods[id]=0;assert.equal(awakeningRank(p),0)
  }
  assert.equal(awakeningRank({hero:0,mods:[]}),0)
  assert.equal(awakeningRank({hero:2,mods:{[build.rail]:3}}),0)
  assert.equal(awakeningRank({hero:0,mods:{undefined:3}}),0)
  assert.equal(awakeningRank({hero:0,mods:{[build.rail]:Infinity}}),0)
})

test('build themes retain their exact IDs while draftability still filters awakening heroes',()=>{
  assert.deepEqual(buildThemes,{
    shock:[0,13,14,19,20,35],ember:[1,17,27,28,31],
    frost:[4,13,23,25,29],supply:[3,7,20,26,32,33,34]
  })
  for(const [hero,pair] of routes.entries()){
    const p=player();p.hero=hero
    for(const theme of Object.values(buildThemes))for(const id of theme)
      if(boons[id].kind==='awakening')assert.equal(draftable(p,id),pair.includes(id))
  }
})

test('awakening descriptions expose the second and third rank benefits precisely',()=>{
  const patterns=[
    [build.rail,/二阶最多 5 名.*G 标定目标增伤 30%.*三阶最多 6 名.*G 冷却减少 3 秒.*30%/],
    [build.relay,/二阶每位受益者额外回复 12 护盾.*三阶.*每位受益者 G 冷却减少 3 秒/],
    [build.bulwark,/二阶.*36 生命、80 护盾.*1\.2 秒.*三阶.*G 冷却减少 4 秒.*25%/],
    [build.challenge,/二阶半径 15 米、最多 6 名、伤害 186、仇恨 4 秒.*三阶.*G 冷却减少 4 秒/],
    [build.execute,/二阶.*60%.*500 \/ 280.*三阶.*击杀后自身 G 立即就绪.*25%/],
    [build.veil,/二阶隐匿 3\.4 秒.*三阶.*每位受益者.*30%.*G 冷却减少 4 秒/]
  ]
  for(const [id,pattern] of patterns)assert.match(boons[id].info,pattern)
})

test('unselected new relics leave all legacy derived values exactly unchanged',()=>{
  for(let hero=0;hero<3;hero++)for(const gun of guns)for(let rank=0;rank<=2;rank++){
    const p=player();p.hero=hero;p.loadout[0]=gun.id;p.tuning=(hero+gun.id+rank)%tuningPresets.length
    const affix=rank===1?2:rank===2?3:0
    p.gear[0]={gun:gun.id,level:0,rarity:affix?1:0,affix}
    for(const id of [2,3,5,6,7,11])p.mods[id]=rank
    p.mods[build.overdrive]=rank>0?1:0;p.mods[build.shockReload]=rank===2?1:0;p.mods[build.lightframe]=rank===1?1:0
    const oldLife=(heroes[hero].life+45*rank)*(rank===1?.74:1)
    const oldShield=(heroes[hero].shield+42*rank)*(rank>0?.33:1)
    assert.equal(lifeMax(p),Math.round(oldLife));assert.equal(shieldMax(p),Math.round(oldShield))
    assert.equal(gearCap(p),Math.round((gun.mag+Math.ceil(gun.mag*(affixes[affix].mag??0)))*(1+.4*rank)))
    for(const empty of [false,true])assert.equal(loadTime(p,empty),gearReload(p)*(empty?1:.82)*(rank===2?1.19:1)/(1+.25*rank))
    assert.equal(shotTime(p),gun.period/(1+.2*rank));assert.equal(shotTime(p,true),gun.alt.period/(1+.2*rank))
    assert.equal(skillCD(p),heroes[hero].cd*.72**rank*(rank===1?.69:1))
    const kit=disciplines[hero],preset=tuningPresets[p.tuning]
    assert.deepEqual(dashStyle(p),{seconds:kit.dash.seconds,speed:kit.dash.speed,
      cd:kit.dash.cd*.7**rank*(preset.dashCD??1),immune:kit.dash.immune+(preset.dashImmune??0)})
    assert.equal(tacticCD(p),kit.tactic.cd*(preset.tacticCD??1))
  }
})

test('life and shield relic costs multiply existing bonuses before rounding only once',()=>{
  for(let hero=0;hero<3;hero++){
    const p=player();p.hero=hero;p.mods[11]=2;p.mods[5]=3;p.mods[build.lightframe]=1;p.mods[build.overdrive]=1
    p.mods[build.hawkeye]=1
    assert.equal(lifeMax(p),Math.round((heroes[hero].life+90)*.74*.85))
    for(const [pyre,blood] of [[1,0],[0,1],[1,1]]){
      p.mods[build.pyre]=pyre;p.mods[build.blood]=blood
      assert.equal(shieldMax(p),Math.round((heroes[hero].shield+126)*.33*(pyre?.8:1)*(blood?.8:1)))
    }
  }
})

test('new cooldown and shooting costs compose with existing reload boons and tuning',()=>{
  for(let hero=0;hero<3;hero++){
    const p=player();p.hero=hero;p.tuning=3;p.mods[2]=3;p.mods[6]=2;p.mods[build.shockReload]=1;p.mods[build.lightframe]=1
    const full=loadTime(p,true),partial=loadTime(p,false),primary=shotTime(p),alt=shotTime(p,true),f=skillCD(p),g=tacticCD(p),dash=dashStyle(p)
    p.mods[build.recovery]=1;p.mods[build.heavy]=1;p.mods[build.momentum]=1
    near(loadTime(p,true),full*1.2);near(loadTime(p,false),partial*1.2)
    near(shotTime(p),primary*1.18);near(shotTime(p,true),alt*1.18)
    assert.deepEqual(dashStyle(p),{...dash,cd:dash.cd*1.2})
    p.mods[build.crystal]=1;near(tacticCD(p),g*1.15);near(skillCD(p),f)
    p.mods[build.crystal]=0;p.mods[build.tempo]=1;near(tacticCD(p),g*.85);near(skillCD(p),f*1.15)
    p.mods[build.tempo]=0;p.mods[build.capacitor]=1;near(tacticCD(p),g*1.2);near(skillCD(p),f)
    p.mods[build.crystal]=p.mods[build.tempo]=1
    near(tacticCD(p),g*1.15*.85*1.2);near(skillCD(p),f*1.15)
  }
})

test('chamber scales final affix and reserve capacities in every slot without changing alt ammo costs',()=>{
  for(const gun of guns)for(let slot=0;slot<3;slot++)for(let reserve=0;reserve<=2;reserve++)for(const affix of [0,2,4]){
    const p=player();p.gun=slot;p.loadout[slot]=gun.id;p.mods[7]=reserve
    p.gear[slot]={gun:gun.id,level:0,rarity:affix===4?2:affix?1:0,affix}
    const before=gearCap(p,slot),altCost=gearAltAmmo(p,slot)
    p.mods[build.chamber]=1
    const expected=Math.max(1,Math.round(before*.75))
    assert.equal(gearCap(p,slot),expected);assert.equal(cap(p),expected);assert.ok(expected>=1)
    assert.equal(gearAltAmmo(p,slot),altCost)
  }
})

test('manual and automatic empty reloads flag completion once at 30/60/144 Hz and recover only then',()=>{
  for(const hz of [30,60,144])for(const ammo of [0,3]){
    const p=player();p.mods[build.recovery]=1;p.sh=0;p.ammo[0]=ammo
    const dt=1/hz,span=loadTime(p),start=cycle(p,ammo?{reload:true}:IDLE,dt)
    assert.equal(start&RELOAD,RELOAD);assert.equal(start&RELOADED,0);assert.equal(p.sh,0)
    let completions=0,elapsed=0
    for(let tick=0;tick<Math.ceil(span/dt)+2;tick++){
      const flags=cycle(p,IDLE,dt);elapsed+=dt
      if(flags&RELOADED){
        completions++;assert.ok(elapsed>=span-1e-7&&elapsed<span+dt+1e-7)
        assert.equal(p.ammo[0],cap(p));assert.equal(p.reloadSpan,0);assert.equal(p.sh,8)
      }else if(!completions){assert.equal(p.ammo[0],ammo);assert.equal(p.sh,0)}
    }
    assert.equal(completions,1);assert.equal(p.reload,0);assert.equal(p.sh,8)
  }
})

test('a real completion emits RELOADED even without recovery, but grants no shield',()=>{
  const p=player();p.sh=7;p.ammo[0]=0;p.reload=p.reloadSpan=DT/2
  assert.equal(cycle(p,IDLE)&RELOADED,RELOADED)
  assert.equal(p.ammo[0],cap(p));assert.equal(p.sh,7)
  assert.equal(cycle(p,IDLE)&RELOADED,0)
})

test('background completion and switching back never double count the active reload',()=>{
  for(const returnToWeapon of [false,true]){
    const p=linked();p.mods[build.recovery]=1;p.ammo[0]=0;p.sh=0
    assert.equal(cycle(p,{gun:1})&RELOADED,0)
    for(let tick=0;tick<20;tick++)assert.equal(cycle(p,IDLE)&RELOADED,0)
    if(returnToWeapon){
      assert.equal(cycle(p,{gun:0})&SWAP,SWAP)
      near(p.reload,p.backgroundReload[0])
    }
    let completions=0
    for(let tick=0;tick<Math.ceil(loadTime(p,true)/DT)+2;tick++)if(cycle(p,IDLE)&RELOADED)completions++
    assert.equal(completions,1);assert.equal(p.sh,8);assert.equal(p.ammo[0],cap(p,0))
    assert.equal(p.backgroundReload[0],0);assert.equal(p.backgroundSpan[0],0)
  }
})

test('simultaneous linked and manual completions recover only once per simulation step and clamp to max shield',()=>{
  for(let hero=0;hero<3;hero++)for(const almostFull of [false,true]){
    const p=linked();p.hero=hero;p.gun=2;p.mods[build.recovery]=1;p.mods[build.pyre]=1;p.mods[build.blood]=1
    p.ammo=[0,0,0];p.backgroundReload=[DT/2,DT/2,0];p.backgroundSpan=[1,1,0]
    p.reload=DT/2;p.reloadSpan=1;p.sh=almostFull?shieldMax(p)-3:5
    const before=p.sh
    assert.equal(cycle(p,IDLE)&RELOADED,RELOADED)
    assert.deepEqual(p.ammo,[0,1,2].map(slot=>cap(p,slot)))
    assert.equal(p.sh,Math.min(shieldMax(p),before+8))
    assert.deepEqual(p.backgroundReload,[0,0,0]);assert.deepEqual(p.backgroundSpan,[0,0,0]);assert.equal(p.reloadSpan,0)
    assert.equal(cycle(p,IDLE)&RELOADED,0);assert.equal(p.sh,Math.min(shieldMax(p),before+8))
  }
})

test('external fills, manual swap cancellation, skill cancellation and broken links never complete reloads',()=>{
  for(const cause of ['full','swap','skill']){
    const p=player();p.mods[build.recovery]=1;p.sh=0;p.ammo[0]=3;p.reload=p.reloadSpan=DT/2
    if(cause==='full')p.ammo[0]=cap(p)
    if(cause==='skill'){p.reload=p.reloadSpan=0;p.ammo[0]=cap(p)}
    const flags=cycle(p,cause==='swap'?{gun:1}:IDLE)
    assert.equal(flags&RELOADED,0);assert.equal(p.sh,0);assert.equal(p.reload,0);assert.equal(p.reloadSpan,0)
  }
  for(const cause of ['full','unlink']){
    const p=linked();p.mods[build.recovery]=1;p.sh=0;p.gun=1;p.ammo[0]=0
    p.backgroundReload[0]=DT/2;p.backgroundSpan[0]=1
    if(cause==='full')p.ammo[0]=cap(p,0)
    else p.resonance=null
    assert.equal(cycle(p,IDLE)&RELOADED,0);assert.equal(p.sh,0)
    assert.equal(p.backgroundReload[0],0);assert.equal(p.backgroundSpan[0],0)
    assert.equal(p.ammo[0],cause==='full'?cap(p,0):0)
  }
})

test('a linked manual transfer retains elapsed time and a completion during the swap animation still recovers',()=>{
  const p=linked();p.mods[build.recovery]=1;p.sh=0;p.ammo[0]=0;p.reload=DT/2;p.reloadSpan=1
  const switched=cycle(p,{gun:1})
  assert.equal(switched&SWAP,SWAP);assert.equal(switched&RELOADED,0);assert.equal(p.sh,0)
  assert.equal(p.backgroundReload[0],DT/2);assert.equal(p.backgroundSpan[0],1)
  assert.equal(cycle(p,IDLE)&RELOADED,RELOADED);assert.ok(p.swap>0);assert.equal(p.sh,8)
  assert.equal(cycle(p,IDLE)&RELOADED,0);assert.equal(p.sh,8)
})

test('recovery is not triggered by starting a reload, dry triggers, ammunition use or swaps',()=>{
  for(const input of [IDLE,{fire:true},{alt:true},{reload:true},{gun:1}])for(const ammo of [0,3]){
    const p=player();p.mods[build.recovery]=1;p.sh=0;p.ammo[0]=ammo
    assert.equal(cycle(p,input)&RELOADED,0);assert.equal(p.sh,0)
  }
})

test('momentum refills only the current magazine on a legal Shift edge and stacks with feather',()=>{
  for(let hero=0;hero<3;hero++)for(let slot=0;slot<3;slot++)for(const feather of [0,1,2]){
    const p=runner(hero);p.gun=slot;p.mods[build.momentum]=1;p.mods[build.chamber]=1;p.mods[3]=feather
    const size=cap(p),style=dashStyle(p)
    const expected=Math.min(size,Math.ceil(size*.15)+(feather?Math.ceil(size*.3):0))
    motor(p,{...IDLE,dash:true},flatMap)
    assert.equal(p.ammo[slot],expected);assert.equal(p.dash,style.cd)
    for(let other=0;other<3;other++)if(other!==slot)assert.equal(p.ammo[other],0)
    motor(p,{...IDLE,dash:true},flatMap)
    assert.equal(p.ammo[slot],expected,'held or cooling-down Shift cannot refill again')
  }
})

test('momentum never refills from F or scripted boosts or an unavailable dash',()=>{
  for(let hero=0;hero<3;hero++)for(const cause of ['script','cooldown','none']){
    const p=runner(hero);p.mods[build.momentum]=1
    if(cause==='script'){p.boost=.157;p.dashMode=0;p.dx=0;p.dz=1}
    if(cause==='cooldown')p.dash=1
    motor(p,cause==='cooldown'?{...IDLE,dash:true}:IDLE,flatMap)
    assert.deepEqual(p.ammo,[0,0,0])
  }
  const p=runner();p.mods[3]=1
  motor(p,{...IDLE,dash:true},flatMap)
  assert.equal(p.ammo[0],Math.ceil(cap(p)*.3),'unselected momentum preserves the original feather refill')
})
