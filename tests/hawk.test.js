import test from 'node:test'
import assert from 'node:assert/strict'
import {approach} from './hawk-stage.js'
import {maps,ground} from '../shared/maps.js'
import {featherPoint,burnsFeet} from '../shared/feather.js'
import {feather} from '../server/hawk.js'
import {ringCue,forecastHazards} from '../src/dodge.js'
import {dist,DT,free,IDLE,line,point} from '../shared/rules.js'
import {between,cast,target} from '../shared/target.js'
import {tip} from '../shared/flightpose.js'
import {createMonster} from '../src/monsters.js'
import * as T from 'three'
import {Run} from '../server/run.js'

function variants(fn){
  for(const zone of [0,1,2,3])for(const side of [-1,1])for(const hard of [false,true])for(const hero of [0,1,2])
    fn(approach(zone,side,hard,hero),hard?89:94,side,hard)
}
test('interpolated wing bones and rewind volumes agree throughout moving passes',()=>{
  for(const side of [-1,1]){
    const actor=createMonster('hawk'),{room,b}=approach(1,side)
    const out=new T.Vector3()
    let prev,checked=0
    for(let tick=0;tick<228;tick++){
      room.step(new Map())
      if(tick%3)continue
      room.remember()
      const next=room.snapshot().mobs[0]
      if(prev)for(const u of [1/3,2/3,1]){
        const q=between(prev,next,u)
        actor.root.position.set(q.x,q.y,q.z)
        actor.root.rotation.y=-q.yaw
        actor.update({...q,impact:tick%11?0:1},1/60,tick/60)
        actor.root.updateMatrixWorld(true)
        const aim=room.targets(room.t-3+3*u)[0]
        assert.deepEqual(aim.wings,target(q).wings)
        for(const [i,sign] of [-1,1].entries()){
          const bone=actor.root.getObjectByName('wrist'+sign)
          const anchors=[actor.root.getObjectByName('elbow'+sign).getWorldPosition(out).clone(),bone.getWorldPosition(out).clone(),
            bone.localToWorld(new T.Vector3(...tip(sign)))]
          for(const [index,v] of anchors.entries()){
            const p=aim.wings[i][index]
            assert.ok(v.distanceTo(p)<1e-6,'vertex '+index+' phase '+q.phase)
          }
          const far=anchors.at(-1)
          const o=far.clone().add(new T.Vector3(0,3,0))
          const hit=cast(o,{x:0,y:-1,z:0},{blocks:[]},[aim])
          assert.equal(hit.id,b.id)
          checked++
        }
      }
      prev=next
    }
    assert.equal(checked,450)
    actor.dispose()
  }
})
test('a committed side pass has exactly three immutable marks on a clear line',()=>{
  variants(({run,room},first,side,hard)=>{
    const {strikes,damage,path,impacts}=run()
    assert.equal(strikes.length,3)
    assert.equal(damage.length,3)
    assert.equal(strikes[0].at,first)
    assert.ok(damage.every(e=>e.amount===(hard?41:32)))
    const live=path.filter(q=>q.phase==='strike')
    assert.ok(dist(live.at(0),live.at(-1))>5)
    assert.ok(Math.max(...live.map(e=>e.y-e.base))-Math.min(...live.map(e=>e.y-e.base))>1.1)
    for(const q of live)assert.ok(free(q.x,q.z,.68,room.map))
    for(let i=0;i<3;i++){
      const h=strikes[i],end=featherPoint(h,1)
      assert.deepEqual(featherPoint(h,0),h.from)
      assert.ok(dist(end,impacts[i].pos)<1e-7&&Math.abs(end.y-impacts[i].pos.y)<1e-7)
      assert.ok(Math.abs((impacts[i].i-h.at)*DT-h.span)<=DT+.0001)
      const future=forecastHazards([h],.106)[0]
      assert.ok(dist(featherPoint(future),featherPoint(h,1-(h.life-.106)/h.span))<.00001)
      for(let j=0;j<12;j++)assert.ok(line(featherPoint(h,j/12),featherPoint(h,(j+1)/12),room.map))
    }
  })
})
test('the leading feather cuts off a continuous strafe but a right angle after the second mark clears the volley',()=>{
  let clipped=0
  variants(({run},first,side)=>{
    const {damage}=run(i=>({r:i-first>16?side:0,yaw:0}))
    if(damage.length)clipped++
  })
  assert.ok(clipped>=40)
  variants(({run},first,side)=>{
    const {strikes,damage}=run(i=>({f:i-first>40?1:0,r:i-first>16&&i-first<=40?side:0,yaw:0}))
    assert.equal(strikes.length,3)
    assert.equal(damage.length,0)
  })
})
test('precision hits cancel the tell or the remaining pass, never a feather already released',()=>{
  for(const late of [false,true])variants(({run,p},first)=>{
    p.gun=2
    const {strikes,damage,hits}=run(i=>({fire:i===(late?first+14:62)}))
    assert.equal(hits.length,1)
    assert.ok(hits[0].crit&&hits[0].stun)
    assert.equal(p.breaks,1)
    assert.equal(strikes.length,late?1:0)
    assert.equal(damage.length,late?1:0)
  })
})
test('pillars intercept flight, the blast respects height, cover and the bridge deck',()=>{
  for(const [zone,map] of maps.entries()){
    const {room,p,b}=approach(zone)
    const pier=map.blocks.find(q=>q.type==='pier')
    Object.assign(p,{x:pier.x,z:pier.z+pier.d+3})
    p.y=ground(map,p.x,p.z)
    Object.assign(b,{x:pier.x,z:pier.z-pier.d-3,y:p.y+1.8,phase:'strike',progress:.15,action:'strafe',contact:0})
    feather(room,b,p)
    assert.ok(!room.danger.length)
    const x=map.bridge.x,z=(map.bridge.lo+map.bridge.hi)/2,y=map.bridge.y,under=ground(map,x,z)
    assert.ok(y-under>3.2)
    const top={x,y,z,r:2.74},below={...top,y:under}
    assert.ok(burnsFeet(top,top,map)&&burnsFeet(below,below,map))
    assert.ok(!burnsFeet(top,below,map)&&!burnsFeet(below,top,map))
    assert.ok(!burnsFeet(top,point(top,1.1),map))
  }
})
test('footstep predictions suppress unnecessary jump prompts when running clear',()=>{
  const {room,p}=approach()
  const mark={type:'feather',x:p.x,y:p.y,z:p.z,r:2.74,life:.91,span:.96}
  room.danger=[mark]
  assert.equal(ringCue(room.snapshot(),p,50,IDLE)?.stage,'soon')
  assert.equal(ringCue(room.snapshot(),p,50,{...IDLE,r:1}),undefined)
  mark.life=.58
  assert.equal(ringCue(room.snapshot(),p,50,IDLE)?.stage,'jump')
  mark.life=.12
  assert.equal(ringCue(room.snapshot(),p,50,IDLE)?.stage,'dash')
  p.dash=1
  assert.equal(ringCue(room.snapshot(),p,50,IDLE)?.stage,'move')
})
test('new birds replace existing enemies without changing the opening map, elite or marksman counts',()=>{
  for(const n of [1,2,3,4])for(const act of [0,1,2,3])for(const hard of [false,true])for(const group of [1,2,3,4]){
    const room=new Run('AIR',n===1,21)
    for(let i=0;i<n;i++)room.join('p'+i,i%3)
    room.start(hard);room.act=act;room.begin()
    room.group=group-1;room.wave(group-1)
    const birds=room.queue.filter(k=>k==='hawk').length
    assert.equal(room.queue.length,6+2*group+act*2+Math.ceil((n-1)*(3+group*.69))+(group===1&&!act?0:2+act+Math.floor(n/2)))
    assert.equal(room.queue.filter(k=>k==='ray').length,+(group>1||act>0)+ +((hard||n>=3)&&group>1))
    assert.notEqual(room.queue.at(-4),'hawk')
    if(!act||n===1&&act<3)assert.equal(birds,0)
    if(n===4&&act===3)assert.ok(birds>=2)
  }
})
