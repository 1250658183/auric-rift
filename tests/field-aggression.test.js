import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {stepEnemy,stepThreats} from '../server/ai.js'
import {harm} from '../server/arsenal.js'
import {impulse} from '../server/weapon-actions.js'
import {angle,DT,moves,point} from '../shared/rules.js'
import {inFormation} from '../shared/factions.js'

function arena(zone=1){
  const r=new Run('LANES',true,42),p=r.join('斥候',0)
  r.start(false)
  Object.defineProperty(r,'map',{value:{index:zone,w:42,d:42,blocks:[],pads:[],points:[{},{}]}})
  Object.assign(r,{zone,act:zone,group:2,site:1,queue:[],enemies:[],events:[],danger:[],drops:[],tempo:null})
  Object.assign(p,{x:0,y:0,z:0,vx:0,vz:0,inv:0,hide:0})
  const spawn=(key,x,z,elite=false)=>{
    const e=r.spawn(key,elite,{x,z})
    if(elite)e.affix='plated'
    return Object.assign(e,{phase:'move',yaw:angle(e,p),cool:0,squad:2,biome:zone})
  }
  const tick=()=>{
    r.time+=DT;r.t++
    for(const e of r.enemies)stepEnemy(e,r)
    stepThreats(r)
  }
  return {r,p,spawn,tick}
}

for(const [kind,d,action] of [['guard',10.6,'slash'],['hound',11.6,'pounce']]){
  test(kind+' elite commits once, shows its complete approach and misses a moving rider',()=>{
    for(const approach of ['stand','strafe','break','cover','change floor']){
      const {r,p,spawn,tick}=arena(),e=spawn(kind,0,-d,true)
      const total=p.hp+p.sh
      tick()
      assert.equal(e.phase,'wind')
      assert.equal(e.action,action)
      assert.ok(e.committed)
      assert.equal(e.duration,moves[action].wind)
      assert.ok(r.events.some(ev=>ev.type==='wind'&&ev.mob===e.id))
      const mob=r.snapshot().mobs.find(m=>m.id===e.id)
      assert.ok(mob.reach+moves[action].r>=d)
      if(approach==='break'){
        harm(r,p,e,e.max*.24,true)
        assert.equal(e.phase,'stun')
        assert.ok(e.hp>0)
      }
      if(approach==='change floor'){r.map.bridge={x:0,lo:-2,hi:2,w:2,y:2};p.y=2}
      if(approach==='cover')r.map.blocks.push({x:0,z:-5,w:1,d:.06,h:8,top:8})
      const yaw=e.yaw
      for(let i=0;i<100&&e.phase!=='move'&&e.phase!=='recover';i++){
        if(approach==='strafe')p.x+=7*DT
        tick()
        assert.equal(e.yaw,yaw)
        if(e.phase==='wind')assert.equal(e.z,-d)
        if(approach==='cover')assert.ok(e.z < -5)
        if(approach!=='stand'||i*DT<moves[action].wind)assert.equal(p.hp+p.sh,total,approach)
      }
      if(approach==='stand')assert.ok(p.hp+p.sh<total)
    }
  })
  test(kind+' gravity pull cannot extend the first warning or leave a phantom strike behind',()=>{
    const [outside,inside]=kind==='guard'?[3.8,2.5]:[2.8,1.6]
    for(const [sign,strafe,hit] of [[1,outside,false],[-1,inside,false],[1,0,true]]){
      const {r,p,spawn,tick}=arena(),e=spawn(kind,0,-d,true)
      const total=p.hp+p.sh
      tick()
      const end=e.z+e.lunge,source={x:4.4*sign,y:.45,z:e.z}
      const warning=()=>r.snapshot().mobs.find(m=>m.id===e.id).lockedEnd
      const lock={...warning()}
      assert.ok(Math.abs(lock.x)<1e-6&&Math.abs(lock.z-end)<1e-6)
      // A planted well applies the actual weapon impulse for its last .35s.
      for(let i=0;i<100&&(e.phase==='wind'||e.phase==='strike');i++){
        if(e.phase==='wind'&&e.duration*(1-e.progress)<=.35)impulse(r,e,source,-10*DT)
        p.x=Math.min(strafe,p.x+DT*6)
        tick()
        if(e.phase==='wind')assert.deepEqual(warning(),lock)
      }
      assert.equal(warning(),undefined)
      assert.ok(Math.abs(e.x)>1)
      const original=Math.hypot(p.x,p.z-end)<=moves[action].r
      const actual=Math.hypot(p.x-e.x,p.z-e.z)<=moves[action].r
      assert.equal(original,hit||sign<0)
      assert.equal(actual,hit||sign>0)
      assert.equal(p.hp+p.sh<total,hit)
    }
  })

  test(kind+' long opener yields to cover, rescue, original waves, hunts, bosses and deck transitions',()=>{
    for(const why of ['solid','curb','deck','down','flight','inv','teaching','hunt','boss','used','ordinary','far']){
      const {r,p,spawn,tick}=arena(),e=spawn(kind,0,why==='far'?-13:-d,why!=='ordinary')
      if(why==='solid'||why==='curb'){
        const h=why==='curb'?.65:8
        r.map.blocks.push({x:0,z:-5,w:2,d:.1,h,top:h})
      }
      if(why==='deck'){r.map.bridge={x:0,lo:-2,hi:2,w:2,y:2};p.y=2}
      if(why==='down')r.players.push({...p,id:77,hp:0})
      if(why==='flight')p.flight=1
      if(why==='inv')p.inv=1
      if(why==='teaching')Object.assign(r,{act:0,zone:0,site:0,group:1})
      if(why==='hunt')r.hunt={site:1,leader:e.id}
      if(why==='boss')r.site=4
      if(why==='used')e.pattern=1
      tick()
      assert.equal(e.phase,'move',why)
      assert.ok(!e.committed)
    }
  })
}

test('an elite waits its turn on a crowded rider, then spends the extended step just once',()=>{
  const {r,p,spawn,tick}=arena(),e=spawn('guard',0,-10,true)
  r.tempo={beat:'recover',seats:new Map()}
  const other=spawn('wing',5,-8)
  Object.assign(other,{phase:'wind',action:'shot',victim:p.id,progress:0,duration:1})
  tick()
  assert.equal(e.phase,'move')
  assert.equal(e.pattern,0)
  r.enemies.splice(1)
  tick()
  assert.ok(e.committed)
  for(let i=0;i<150&&e.phase!=='move';i++)tick()
  assert.equal(e.pattern,1)
  assert.equal(e.phase,'move')
  Object.assign(e,{z:-10,cool:0,vx:0,vz:0})
  tick()
  assert.equal(e.phase,'move')
  e.z=-5
  tick()
  assert.equal(e.phase,'wind')
  assert.equal(e.committed,false)
  assert.equal(e.duration,moves.slash.wind*.91)
})

const districts=[
  [1,'gallery','angler','crab',['disc']],[1,'canal','angler','jelly',['ring']],
  [2,'high','bellows','kiln',['disc','disc']],[2,'low','bellows','wheelhound',['lane']],
  [3,'inner','prismid','warden',['lane']],[3,'outer','prismid','dial',['disc']]
]
for(const [zone,district,lead,helper,shapes] of districts){
  test(district+' telegraphs fixed follow-ups and lets a rider escape or stun the helper',()=>{
    for(const response of ['dodge','interrupt','blocked','rescue']){
      const {r,p,spawn,tick}=arena(zone)
      const a=spawn(lead,0,-10),b=spawn(helper,8,-9)
      for(const e of [a,b])Object.assign(e,{district,pair:2})
      if(response==='blocked')r.map.blocks.push({x:4,z:-9.5,w:.5,d:.5,h:7,top:7})
      if(response==='rescue')r.players.push({...p,id:77,hp:0})
      p.vx=3
      tick()
      const [first,...follow]=r.danger.filter(h=>h.owner===a.id)
      assert.equal(first.district,undefined)
      if(response==='blocked'||response==='rescue'){
        assert.equal(follow.length,0)
        continue
      }
      assert.deepEqual(follow.map(h=>h.shape),shapes)
      assert.ok(follow.every(h=>h.district===district&&h.partner===b.id&&h.life-first.life>.24))
      assert.ok(b.cool>follow.at(-1).life)
      assert.equal(r.events.filter(e=>e.intent==='link').length,1)
      if(district==='canal'){
        const ring=follow[0]
        assert.ok(!inFormation(ring,ring))
        assert.ok(inFormation(ring,{x:ring.x+3,z:ring.z}))
      }
      if(response==='interrupt'){
        harm(r,p,b,b.max*.24,true)
        stepThreats(r)
        assert.equal(b.phase,'stun')
        assert.ok(!r.danger.some(h=>h.partner===b.id))
        assert.ok(r.events.some(e=>e.intent==='cancel'&&e.broken===b.id&&e.by===p.id&&e.reason==='stun'))
        continue
      }
      const geometry=()=>follow.map(h=>[point(h),h.end&&point(h.end)])
      const locked=geometry(),hp=p.hp+p.sh
      for(let i=0;i<150&&r.danger.includes(follow.at(-1));i++){
        p.x=Math.max(-7,p.x-7*DT)
        tick()
        assert.deepEqual(geometry(),locked)
      }
      assert.ok(follow.every(h=>r.events.some(e=>e.id===h.id&&e.intent==='impact')))
      assert.equal(p.hp+p.sh,hp)
    }
  })
}
