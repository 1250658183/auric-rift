import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {EYE,angle,dist,point,moves,DT,IDLE} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {Run} from '../server/run.js'
import {traceLance,exposed} from '../shared/lance.js'
import {shoot} from '../server/arsenal.js'

function range(map,hard=false){
  const r=new Run('DART',true,74)
  const p=r.join('弦',0)
  r.start(hard);r.act=map.index;r.begin();r.queue=[]
  const e=r.spawn('ray',false,{x:0,z:p.z-21})
  e.cool=.15;p.inv=0
  const step=(c=IDLE)=>r.step(new Map([[p.id,c]]))
  for(let i=0;i<180&&!e.beam?.locked;i++)step()
  assert.ok(e.beam?.locked)
  assert.ok(exposed(p,e.beam))
  assert.equal(r.events.filter(v=>v.type==='lock').length,1)
  return {r,p,e,step}
}
test('overhead beams and diagonal grazes use the full player capsule',()=>{
  const p={x:0,y:0,z:0}
  assert.equal(exposed(p,{from:{x:0,y:4,z:0},to:{x:0,y:0,z:0}}),true)
  assert.equal(exposed(p,{from:{x:0,y:4,z:0},to:{x:0,y:2.3,z:0}}),false)
  assert.equal(exposed(p,{from:{x:1,y:4,z:0},to:{x:1,y:-1,z:0}}),false)
  assert.equal(exposed(p,{from:{x:-3,y:5.8,z:0},to:{x:3,y:-1.2,z:0}}),true)
})
for(const map of maps){
  test(map.name+' stationary fire lane hits once and the warning stays locked',()=>{
    for(const hard of [false,true]){
      const {r,p,e,step}=range(map,hard)
      const before=p.sh+p.hp,lock=structuredClone(e.beam)
      const t=r.time
      for(let i=0;i<56&&e.phase!=='recover';i++)step()
      const beams=r.events.filter(b=>b.type==='lance')
      assert.equal(beams.length,1)
      assert.deepEqual(beams[0].from,lock.from)
      assert.deepEqual(beams[0].to,lock.to)
      assert.ok(r.time-t>.4)
      assert.equal(before-p.sh-p.hp,Math.round(moves.lance.dmg*(hard?1.28:1)))
    }
  })
  test(map.name+' a sideways move after a 200 ms reaction delay clears a locked beam',()=>{
    for(const sign of [1,-1]){
      const {p,r,step}=range(map,true)
      const before=p.hp+p.sh
      for(let j=0;j<57;j++)step({f:0,r:j*DT>=.2?sign:0})
      assert.equal(r.events.filter(v=>v.type==='lance').length,1)
      assert.equal(p.hp+p.sh,before)
    }
  })
  test(map.name+' head shots interrupt the warning before the beam can fire',()=>{
    const {p,e,r,step}=range(map)
    for(let i=1;i<7&&e.phase==='wind';i++){
      const w=weak(e),o=point(p,EYE)
      p.yaw=angle(o,w);p.pitch=Math.atan2(w.y-o.y,dist(w,o))
      shoot(r,p,{n:i})
    }
    assert.equal(e.phase,'stun')
    assert.equal(p.breaks,1)
    for(let j=0;j<42;j++)step()
    assert.equal(r.events.filter(v=>v.type==='lance').length,0)
  })
  test(map.name+' locked fire cannot pass through a bridge or a stone column',()=>{
    const b=map.bridge,z=(b.lo+b.hi)/2
    const below={x:b.x,z,y:ground(map,b.x,z)}
    const beam=traceLance(map,{x:b.x+1,y:b.y+2.9,z},point(below,1.06))
    assert.equal(exposed(below,beam),false)
    assert.ok(beam.to.y>=b.y)
    const post=map.blocks[0]
    const q={x:post.x+post.w+1,y:post.base,z:post.z}
    assert.equal(exposed(q,traceLance(map,{x:post.x-post.w-8,y:post.base+3.4,z:post.z},point(q,1))),false)
  })
}
