import test from 'node:test'
import assert from 'node:assert/strict'
import {awakening} from '../server/awakening.js'
import {ability,harm,restore} from '../server/arsenal.js'
import {disciplineStep} from '../server/disciplines.js'
import {Run} from '../server/run.js'
import {build} from '../shared/buildcraft.js'
import {DT,EYE,IDLE,RELOADED,cap,cycle,lifeMax,point,shieldMax,skillCD} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'

const routes=[[build.rail,0],[build.relay,0],[build.bulwark,1],[build.challenge,1],[build.execute,2],[build.veil,2]]
const close=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-9,`${value} != ${expected}`)
const cover=()=>({x:0,z:-3,w:.5,d:.25,h:30})
const snapshot=p=>({hp:p.hp,sh:p.sh,inv:p.inv,hide:p.hide,dash:p.dash,tactic:p.tactic,
  ammo:[...p.ammo],reload:p.reload,skill:p.skill,ult:p.ult})

function arena(hero,path,rank){
  let serial=0
  const players=[],hits=[],restores=[]
  function ally(attrs={},classId=hero){
    const q={id:++serial,hero:classId,online:true,x:0,y:0,z:0,yaw:0,pitch:0,
      hp:20,sh:0,inv:0,hide:0,dash:7,tactic:9,skill:0,ult:.37,
      gun:0,ammo:[1,1,1],reload:.75,mods:Array(40).fill(0),...attrs}
    players.push(q);return q
  }
  const p=ally();p.mods[path]=rank
  const room={time:10,map:{w:100,d:100,blocks:[]},enemies:[],players,events:[],
    get alive(){return this.players.filter(q=>q.online&&q.hp>0)},
    event(type,body){this.events.push({type,...body})}}
  function enemy(x=0,z=-6,attrs={}){
    const e={id:++serial,kind:'guard',x,y:0,z,hp:5000,max:5000,sh:0,ar:0,...attrs}
    room.enemies.push(e);return e
  }
  const ops={harm(e,raw,source,element){
    assert.ok(e.hp>0&&!e.post,'damage must use a live, active target')
    hits.push({e,raw,source,element});e.hp=Math.max(0,e.hp-raw)
  },restore(q,h,s){restores.push({q,h,s});restore(q,h,s)}}
  const cast=()=>awakening(room,p,point(p,1.2),ops)
  return {p,room,hits,restores,ally,enemy,ops,cast}
}
function supplied(before,p,fraction){
  const expected=[...before.ammo]
  expected[p.gun]=Math.min(cap(p),expected[p.gun]+Math.ceil(cap(p)*fraction))
  assert.deepEqual(p.ammo,expected)
}

for(const rank of [1,2,3]){
  test(`rail R${rank}: bounded beam, real G mark, conditional current-mag supply`,()=>{
    const a=arena(0,build.rail,rank),{p,hits,enemy,cast,room}=a
    const enemies=Array.from({length:8},(_,i)=>enemy(0,-2-i*2))
    p.relayId=enemies[2].id;p.relayLeft=.01
    enemies[1].tag={p:p.id,t:room.time+20};enemies[1].status={element:'shock',until:room.time+20}
    const before=snapshot(p)
    assert.equal(cast(),true)
    assert.deepEqual(hits.map(h=>h.e),enemies.slice(0,rank+3))
    for(const h of hits){
      close(h.raw,235*(rank>=2&&h.e===enemies[2]?1.3:1))
      assert.equal(h.source,'arc');assert.equal(h.element,'shock')
    }
    assert.equal(p.tactic,rank===3?6:9)
    if(rank===3)supplied(before,p,.3)
    else assert.deepEqual(p.ammo,before.ammo)
    assert.equal(room.events.filter(e=>e.type==='bolt').length,1)
    assert.equal(p.reload,before.reload);assert.equal(p.dash,before.dash)
    assert.equal(p.ult,before.ult);assert.equal(p.skill,before.skill)
  })

  test(`relay R${rank}: all mags, unique arcs, shields and per-beneficiary G reduction`,()=>{
    const {p,ally,enemy,cast,hits,restores,room}=arena(0,build.relay,rank)
    const q=ally({x:2,gun:1})
    for(let i=0;i<8;i++)enemy(0,-4-i)
    assert.equal(cast(),true)
    for(const recipient of [p,q]){
      assert.deepEqual(recipient.ammo,[0,1,2].map(g=>cap(recipient,g)))
      assert.equal(recipient.reload,0)
      assert.equal(recipient.sh,rank>=2?12:0)
      assert.equal(recipient.tactic,rank===3?6:9)
      assert.equal(recipient.dash,7);assert.equal(recipient.hide,0);assert.equal(recipient.ult,.37)
    }
    assert.equal(hits.length,4);assert.equal(new Set(hits.map(h=>h.e.id)).size,4)
    assert.ok(hits.every(h=>h.raw===105&&h.source==='arc'&&h.element==='shock'))
    assert.deepEqual(restores.map(r=>[r.q.id,r.h,r.s]),rank>=2?[[p.id,0,12],[q.id,0,12]]:[])
    assert.equal(room.events.filter(e=>e.type==='bolt').length,5)
  })

  test(`bulwark R${rank}: exact restore and immunity, only R3 supplies current mags`,()=>{
    const {p,ally,enemy,cast,hits,restores}=arena(1,build.bulwark,rank)
    const q=ally({x:2,gun:1});p.gun=2
    p.mods[5]=q.mods[5]=3
    const before=[snapshot(p),snapshot(q)],e=enemy()
    assert.equal(cast(),true)
    assert.deepEqual(restores.map(r=>[r.q.id,r.h,r.s]),[p,q].map(r=>[r.id,rank>=2?36:26,rank>=2?80:66]))
    for(const [i,recipient] of [p,q].entries()){
      assert.equal(recipient.hp,rank>=2?56:46)
      assert.equal(recipient.sh,rank>=2?80:66)
      assert.equal(recipient.inv,rank>=2?1.2:.9)
      assert.equal(recipient.tactic,rank===3?5:9)
      if(rank===3)supplied(before[i],recipient,.25)
      else assert.deepEqual(recipient.ammo,before[i].ammo)
      assert.equal(recipient.hide,0);assert.equal(recipient.dash,7);assert.equal(recipient.ult,.37)
    }
    assert.equal(hits.length,0);assert.equal(e.hp,5000)
  })

  test(`challenge R${rank}: cone count, survivor taunt, hit-count shield and conditional G reduction`,()=>{
    const {p,enemy,cast,hits,restores,room}=arena(1,build.challenge,rank)
    p.mods[5]=3
    const enemies=Array.from({length:8},(_,i)=>enemy(0,-2-i))
    const outside=enemy(8,0),before=snapshot(p)
    assert.equal(cast(),true)
    const count=rank>=2?6:5
    assert.deepEqual(hits.map(h=>h.e),enemies.slice(0,count))
    assert.ok(hits.every(h=>h.raw===(rank>=2?186:166)&&h.source==='pulse'&&h.element==='ember'))
    for(const e of enemies.slice(0,count)){
      assert.equal(e.taunt,p.id);assert.equal(e.tauntUntil,room.time+(rank>=2?4:3))
    }
    assert.equal(enemies[count].taunt,undefined);assert.equal(outside.hp,5000)
    assert.deepEqual(restores.map(r=>[r.q.id,r.h,r.s]),[[p.id,0,18*count]])
    assert.equal(p.sh,18*count);assert.equal(p.tactic,rank===3?5:9)
    assert.deepEqual(p.ammo,before.ammo);assert.equal(p.dash,before.dash);assert.equal(p.ult,before.ult)
  })

  test(`execute R${rank}: exact inclusive threshold, one aimed victim, no non-kill refund`,()=>{
    const threshold=rank>=2?.6:.5
    for(const [hp,low] of [[1000*threshold,true],[1000*threshold+.01,false]]){
      const {p,enemy,cast,hits}=arena(2,build.execute,rank)
      const e=enemy(0,-6,{hp,max:1000}),other=enemy(0,-9),before=snapshot(p)
      assert.equal(cast(),true)
      assert.equal(hits.length,1);assert.equal(hits[0].e,e)
      assert.equal(hits[0].raw,low?(rank>=2?500:420):(rank>=2?280:250))
      assert.equal(hits[0].source,'blade');assert.equal(hits[0].element,'frost')
      assert.ok(e.hp>0);assert.equal(other.hp,5000)
      assert.equal(p.dash,before.dash);assert.equal(p.tactic,before.tactic)
      assert.deepEqual(p.ammo,before.ammo);assert.equal(p.hide,0);assert.equal(p.ult,before.ult)
    }
  })

  test(`execute R${rank}: real kill retains Shift reset; only R3 readies G and supplies`,()=>{
    const {p,enemy,cast}=arena(2,build.execute,rank)
    p.gun=1
    const e=enemy(0,-6,{hp:100,max:1000}),before=snapshot(p)
    assert.equal(cast(),true);assert.equal(e.hp,0);assert.equal(p.dash,0)
    assert.equal(p.tactic,rank===3?0:9)
    if(rank===3)supplied(before,p,.25)
    else assert.deepEqual(p.ammo,before.ammo)
    assert.equal(p.hide,0);assert.equal(p.inv,0);assert.equal(p.ult,before.ult)
  })

  test(`veil R${rank}: linked stealth and Shift, unchanged backstep motor, R3-only supplies`,()=>{
    const {p,ally,enemy,cast,hits,restores}=arena(2,build.veil,rank)
    const q=ally({x:2,gun:1}),e=enemy(),before=[snapshot(p),snapshot(q)]
    p.gun=2;p.dashMode=1
    assert.equal(cast(),true)
    for(const [i,recipient] of [p,q].entries()){
      assert.equal(recipient.hide,rank>=2?3.4:2.8);assert.equal(recipient.dash,0)
      assert.equal(recipient.tactic,rank===3?5:9)
      if(rank===3)supplied(before[i],recipient,.3)
      else assert.deepEqual(recipient.ammo,before[i].ammo)
      assert.equal(recipient.hp,before[i].hp);assert.equal(recipient.sh,before[i].sh)
      assert.equal(recipient.ult,before[i].ult)
    }
    assert.equal(p.boost,.157);assert.equal(p.dashMode,0);close(p.dx,0);close(p.dz,1)
    assert.equal(p.inv,.25);assert.equal(q.inv,0)
    assert.equal(e.hp,5000);assert.equal(hits.length,0);assert.equal(restores.length,0)
  })
}

for(const [path,hero] of [[build.rail,0],[build.challenge,1],[build.execute,2]]){
  for(const rank of [1,2,3]){
    test(`route ${path} R${rank}: no cover, upper-layer, range, dead, post or off-aim bypass`,()=>{
      for(const failure of ['empty','cover','height','deck','range','dead','post','away']){
        const {p,room,enemy,hits,restores,cast}=arena(hero,path,rank)
        if(failure!=='empty'){
          const e=enemy()
          if(failure==='cover')room.map.blocks.push(cover())
          if(failure==='height'){
            const rise=path===build.rail?12:6,origin=path===build.challenge?1.2:EYE
            e.y=origin+rise+.01-torsoHeight(e)
            p.pitch=Math.atan2(rise+.01,6)
          }
          if(failure==='deck'){
            room.map.bridge={x:0,w:5,y:4,lo:-10,hi:-1};e.y=4
            p.pitch=Math.atan2(e.y+torsoHeight(e)-EYE,6)
          }
          if(failure==='range')e.z=path===build.rail?-37:path===build.challenge?-16:-18
          if(failure==='dead')e.hp=0
          if(failure==='post')e.post=1
          if(failure==='away')p.yaw=Math.PI
          p.relayId=e.id;p.relayLeft=9
        }
        const before=snapshot(p)
        assert.equal(cast(),true,failure)
        assert.equal(hits.length,0,failure);assert.equal(restores.length,0,failure)
        assert.deepEqual(snapshot(p),before,failure)
      }
    })
  }
}

for(const rank of [1,2,3]){
  test(`challenge R${rank}: upgraded radius, killed targets are never taunted`,()=>{
    const a=arena(1,build.challenge,rank),distant=a.enemy(0,-14)
    a.cast();assert.equal(a.hits.length,rank>=2?1:0)
    assert.equal(distant.taunt,rank>=2?a.p.id:undefined)
    const b=arena(1,build.challenge,rank),dead=b.enemy(0,-6,{hp:1})
    b.cast();assert.equal(dead.hp,0);assert.equal(dead.taunt,undefined)
    assert.equal(b.restores[0].s,18);assert.equal(b.p.tactic,rank===3?5:9)
  })
}

for(const [path,hero] of [[build.relay,0],[build.bulwark,1],[build.veil,2]]){
  for(const rank of [1,2,3]){
    test(`route ${path} R${rank}: at most three nearest visible linked allies, not a global buff`,()=>{
      const {p,ally,enemy,cast,room,hits,restores}=arena(hero,path,rank)
      const nearest=[ally({x:1}),ally({x:2}),ally({x:3})]
      const excluded=[ally({x:4}),ally({z:-6}),ally({x:2,y:3.61}),ally({z:-20}),
        ally({x:-1,hp:0}),ally({x:-2,online:false})]
      const before=excluded.map(snapshot)
      room.map.blocks.push(cover())
      for(let i=0;i<20;i++)enemy(5,-4-i*.4)
      assert.equal(cast(),true)
      for(const [i,q] of excluded.entries())assert.deepEqual(snapshot(q),before[i])
      for(const q of [p,...nearest]){
        if(path===build.relay){
          assert.deepEqual(q.ammo,[0,1,2].map(g=>cap(q,g)))
          assert.equal(q.sh,rank>=2?12:0);assert.equal(q.tactic,rank===3?6:9)
        }else if(path===build.bulwark){
          assert.equal(q.hp,rank>=2?56:46);assert.equal(q.inv,rank>=2?1.2:.9)
          assert.equal(q.tactic,rank===3?5:9)
        }else{
          assert.equal(q.hide,rank>=2?3.4:2.8);assert.equal(q.dash,0)
          assert.equal(q.tactic,rank===3?5:9)
        }
      }
      if(path===build.relay){
        assert.equal(hits.length,8);assert.equal(new Set(hits.map(h=>h.e.id)).size,8)
        assert.equal(restores.length,rank>=2?4:0)
      }else assert.equal(hits.length,0)
    })
  }
}

test('support links keep their original inclusive radius and vertical band at every rank',()=>{
  for(const [path,hero,radius] of [[build.relay,0,14],[build.bulwark,1,11],[build.veil,2,12]])for(const rank of [1,2,3]){
    const a=arena(hero,path,rank),near=a.ally({x:radius}),far=a.ally({x:radius+.01})
    const high=a.ally({y:3.6}),tooHigh=a.ally({y:3.6001})
    const before=[near,high,far,tooHigh].map(snapshot)
    a.cast()
    assert.notDeepEqual(snapshot(near),before[0]);assert.notDeepEqual(snapshot(high),before[1])
    assert.deepEqual(snapshot(far),before[2]);assert.deepEqual(snapshot(tooHigh),before[3])
  }
})

test('R2/R3 rail bonuses require the matching unexpired G id, not shock or generic tags',()=>{
  for(const rank of [2,3])for(const mark of ['expired','other','none']){
    const a=arena(0,build.rail,rank),e=a.enemy()
    e.status={element:'shock',by:a.p.id,until:100};e.tag={p:a.p.id,t:100}
    a.p.relayId=mark==='other'?e.id+1:mark==='none'?0:e.id
    a.p.relayLeft=mark==='expired'?0:10
    a.cast();assert.equal(a.hits[0].raw,235)
  }
})

test('R3 hit bonuses require resolved damage, including shield-only hits',()=>{
  for(const [path,hero,seconds] of [[build.rail,0,3],[build.challenge,1,4]]){
    const a=arena(hero,path,3);a.enemy();a.ops.harm=()=>{}
    const before=snapshot(a.p)
    a.cast();assert.equal(a.p.tactic,before.tactic);assert.deepEqual(a.p.ammo,before.ammo)
    const b=arena(hero,path,3),e=b.enemy(0,-6,{sh:1000})
    b.ops.harm=(target,raw)=>{target.sh-=raw}
    b.cast();assert.equal(e.hp,5000);assert.equal(b.p.tactic,9-seconds)
  }
})

test('synchronous damage procs cannot spend a later dead target or multiply the R3 refund',()=>{
  for(const [path,hero,seconds] of [[build.rail,0,3],[build.challenge,1,4]]){
    const a=arena(hero,path,3),first=a.enemy(0,-4),second=a.enemy(0,-6),third=a.enemy(0,-8)
    const apply=a.ops.harm
    a.ops.harm=(e,...args)=>{apply(e,...args);if(e===first)second.hp=0}
    const before=snapshot(a.p)
    a.cast();assert.deepEqual(a.hits.map(h=>h.e),[first,third]);assert.equal(a.p.tactic,9-seconds)
    if(path===build.rail)supplied(before,a.p,.3)
    else assert.equal(a.restores[0].s,36)
  }
})

test('R3 supplies use final current-weapon capacity, round up, clamp, and do not finish a reload',()=>{
  for(const [path,hero,fraction] of [[build.rail,0,.3],[build.bulwark,1,.25],[build.execute,2,.25],[build.veil,2,.3]]){
    for(const gun of [0,1,2])for(const almostFull of [false,true]){
      const a=arena(hero,path,3),{p}=a
      p.gun=gun;p.mods[7]=1;p.tactic=1
      p.ammo[gun]=almostFull?cap(p)-1:0
      p.backgroundReload=[0,0,0];p.backgroundSpan=[0,0,0]
      p.backgroundReload[gun]=p.backgroundSpan[gun]=.01
      a.enemy(0,-6,{hp:path===build.execute?1:5000})
      const before=snapshot(p)
      a.cast();supplied(before,p,fraction);assert.equal(p.tactic,0)
      assert.equal(p.reload,almostFull?0:before.reload)
      if(almostFull){
        assert.equal(cycle(p,IDLE,DT)&RELOADED,0)
        assert.equal(p.backgroundReload[gun],0);assert.equal(p.reload,0)
      }
    }
  }
})

test('restore, existing immunity and stealth never exceed caps or shorten longer protection',()=>{
  for(const path of [build.relay,build.bulwark,build.veil]){
    const hero=path===build.relay?0:path===build.bulwark?1:2
    const a=arena(hero,path,3),{p}=a
    p.hp=lifeMax(p)-1;p.sh=shieldMax(p)-1;p.inv=8;p.hide=8
    p.ammo[p.gun]=cap(p);p.tactic=0
    a.cast()
    assert.ok(p.hp<=lifeMax(p));assert.ok(p.sh<=shieldMax(p));assert.equal(p.ammo[p.gun],cap(p))
    assert.equal(p.inv,8);assert.equal(p.hide,8);assert.equal(p.tactic,0)
  }
})

test('only the matching hero route can awaken, and no rank-zero route triggers effects',()=>{
  for(const hero of [0,1,2])for(const [path,owner] of routes){
    for(const rank of hero===owner?[0]:[1,2,3]){
      const a=arena(hero,path,rank);a.enemy();const before=snapshot(a.p)
      assert.equal(a.cast(),false);assert.deepEqual(snapshot(a.p),before)
      assert.equal(a.room.events.length,0);assert.equal(a.hits.length,0);assert.equal(a.restores.length,0)
    }
  }
})

class LiveArena extends Run{
  get map(){return {w:100,d:100,blocks:[],pads:[],bridge:{x:50,w:1,y:4,lo:50,hi:60},points:[{x:0,z:0}]}}
}
function liveRoom(hero,path,rank){
  const r=new LiveArena('RANKS',false,413)
  r.join('caster',hero);r.join('ally',0);r.start();r.queue=[];r.drops=[];r.time=1
  const [p,q]=r.players
  for(const [i,player] of r.players.entries()){
    Object.assign(player,{x:i*2,y:0,z:0,yaw:0,pitch:0,inv:0,over:0,hp:20,sh:0,
      healWait:100,gun:0,ammo:[1,1,1],reload:.5,skill:0,tactic:9,dash:7,ult:.37})
  }
  p.mods[path]=rank
  const e=Object.assign(r.spawn('guard',false,{x:0,z:-6}),{phase:'move',hp:5000,max:5000,sh:0,ar:0})
  let rewards=0;r.rewardKill=()=>{rewards++};r.rand=()=>.99
  return {r,p,q,e,rewards:()=>rewards}
}

for(const [path,hero] of routes)for(const rank of [1,2,3]){
  test(`authority route ${path} R${rank}: one F cost, no ultimate charge, critical or unearned reward`,()=>{
    const {r,p,q,e,rewards}=liveRoom(hero,path,rank)
    ability(r,p);const damage=p.damage
    ability(r,p)
    assert.equal(p.casts,1);assert.equal(p.skill,skillCD(p));assert.equal(p.damage,damage)
    assert.equal(r.events.filter(e=>e.type==='ability').length,1)
    assert.equal(p.ult,.37);assert.equal(q.ult,.37);assert.equal(p.crits,0)
    assert.equal(p.kills,0);assert.equal(r.fallen,0);assert.equal(rewards(),0)
    const hits=r.events.filter(e=>e.type==='hit')
    assert.ok(hits.every(h=>h.by===p.id&&!h.crit&&!h.kill&&h.source!=='eject'))
    assert.equal(q.damage,0);assert.equal(q.casts,0)
    if([build.rail,build.relay,build.challenge,build.execute].includes(path))assert.ok(e.hp<5000)
    else assert.equal(e.hp,5000)
  })
}

test('rail R2/R3 integrates the actual live G designation without refunding or consuming its mark',()=>{
  for(const rank of [2,3]){
    const {r,p,e}=liveRoom(0,build.rail,rank)
    p.tactic=0
    assert.equal(disciplineStep(r,p,{tactic:true},{harm:(e,raw,source,element)=>harm(r,p,e,raw,false,source,{element}),restore}),'tactic')
    assert.equal(p.relayId,e.id);assert.ok(p.relayLeft>0)
    const tactic=p.tactic,left=p.relayLeft
    ability(r,p)
    const hit=r.events.filter(e=>e.type==='hit').at(-1)
    assert.equal(hit.source,'arc');assert.equal(hit.d,Math.round(235*1.3*1.09*.97))
    assert.equal(p.tactic,rank===3?Math.max(0,tactic-3):tactic)
    assert.equal(p.relayId,e.id);assert.equal(p.relayLeft,left);assert.equal(p.ult,.37)
  }
})

test('execute R3 refunds only a resolved death, never predicted damage against shield or guardian mitigation',()=>{
  for(const mitigation of ['shield','guardian']){
    const {r,p,e,rewards}=liveRoom(2,build.execute,3)
    e.hp=mitigation==='shield'?100:450;e.max=1000
    if(mitigation==='shield')e.sh=2000
    else e.kind='titan'
    const before=snapshot(p)
    ability(r,p)
    assert.ok(e.hp>0);assert.equal(p.tactic,before.tactic);assert.equal(p.dash,before.dash)
    assert.deepEqual(p.ammo,before.ammo);assert.equal(p.kills,0);assert.equal(rewards(),0)
  }
  const {r,p,e,rewards}=liveRoom(2,build.execute,3)
  e.hp=100;e.max=1000
  ability(r,p);ability(r,p)
  assert.equal(e.hp,0);assert.equal(p.kills,1);assert.equal(r.fallen,1);assert.equal(rewards(),1)
  assert.equal(p.dash,0);assert.equal(p.tactic,0);assert.equal(p.casts,1);assert.equal(p.ult,.37)
  assert.equal(r.events.filter(e=>e.type==='hit'&&e.kill).length,1)
  assert.equal(p.ammo[p.gun],1+Math.ceil(cap(p)*.25))
})

test('skill supplies never trigger reload-shield boon 32 or shock-reload 17, including full background timers',()=>{
  for(const [path,hero,rank] of [[build.relay,0,1],[build.relay,0,2],[build.relay,0,3],
    [build.rail,0,3],[build.bulwark,1,3],[build.execute,2,3],[build.veil,2,3]]){
    const {r,p,q,e,rewards}=liveRoom(hero,path,rank)
    for(const player of [p,q]){
      player.mods[build.shockReload]=1;player.mods[32]=1
      player.ammo=player.ammo.map((_,g)=>cap(player,g)-1)
      player.reload=.01;player.backgroundReload=[.01,.01,.01];player.backgroundSpan=[.01,.01,.01]
    }
    if(path===build.execute){e.hp=100;e.max=1000}
    r.control(p,{...IDLE,skill:true})
    if([build.relay,build.bulwark,build.veil].includes(path))r.control(q,IDLE)
    assert.equal(p.ammo[p.gun],cap(p));assert.equal(p.reload,0)
    assert.equal(p.backgroundReload[p.gun],0)
    assert.equal(r.events.filter(e=>e.type==='hit'&&e.source==='eject').length,0)
    assert.equal(p.sh,path===build.relay?(rank>=2?12:0):path===build.bulwark?shieldMax(p):0)
    assert.equal(q.sh,path===build.relay?(rank>=2?12:0):path===build.bulwark?shieldMax(q):0)
    assert.equal(p.ult,.37);assert.equal(q.ult,.37);assert.equal(p.casts,1)
    assert.equal(rewards(),path===build.execute?1:0)
  }
})
