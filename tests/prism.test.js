import test from 'node:test'
import assert from 'node:assert/strict'
import {stage} from './prism-stage.js'
import {Run} from '../server/run.js'
import {angle,dist,DT,motor,IDLE,point,EYE} from '../shared/rules.js'
import {clearLens,target} from '../shared/target.js'
import {cutLeft,firstLens,inCut,lensHit,prismWidth,prismCharge} from '../shared/prism.js'
import {ground} from '../shared/terrain.js'
import {stepThreats} from '../server/fields.js'
import {makePrism,drawPrism} from '../src/prism.js'

function untilLocked(h,next){
  for(let i=0;i<160&&!h.locked;i++)next()
  assert.ok(h.locked,'mirror did not lock before its first strike')
}
test('visible blades, the HUD arc and the lane receive finite progress on all three cuts',()=>{
  for(const hard of [false,true]){
    const {r,p,setup,next}=stage(1,hard)
    const [h]=setup(),mesh=makePrism()
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    const nope=()=>{},fx={line:nope,stars:{put:nope}}
    p.hp=960
    assert.equal(prismCharge(h),0)
    for(let i=0;h.cut<3&&i<410;i++){
      const cut=h.cut,u=prismCharge(h)
      assert.ok(u>=0&&u<=1)
      drawPrism(mesh,h,r.map,p,r.t*DT,fx,nope,nope,(_x,_z,_w,k)=>assert.equal(k,u))
      mesh.updateMatrix()
      assert.ok(mesh.matrix.elements.every(Number.isFinite))
      assert.equal(mesh.material.uniforms.charge.value,u)
      assert.equal(mesh.material.uniforms.alarm.value,h.locked?1:0)
      next()
      if(cut===h.cut)assert.ok(prismCharge(h)>=u)
      else assert.ok(u>.98)
    }
    assert.equal(h.cut,3)
    assert.equal(prismCharge({...h,cut:2,life:-.05}),1)
    assert.equal(prismCharge({...h,cut:0,life:h.span+1}),0)
    mesh.material.dispose()
  }
})

test('only the last transition at the altar summons mirrors, one per standing player',()=>{
  for(const hard of [false,true])for(const n of [1,2,3,4]){
    const {r,b}=stage(n,hard)
    r.bossStage=1;b.hp=Math.floor(b.max*.64)
    r.step(new Map())
    assert.ok(!r.danger.some(h=>h.type==='prism'))
    if(n===4){r.players[3].hp=0;r.players[3].down=9}
    b.hp=Math.floor(b.max*.31)
    r.step(new Map())
    const t=r.danger.filter(h=>h.type==='prism')
    assert.deepEqual(t.map(q=>q.to),r.alive.map(p=>p.id))
    assert.equal(r.events.filter(e=>e.type==='mirrors').length,1)
    const original=structuredClone(t[0].mark)
    r.step(new Map())
    assert.deepEqual(r.danger.find(h=>h.type==='prism').mark,original)
    assert.equal(r.events.filter(e=>e.type==='mirrors').length,1)
  }
  for(const zone of [0,1,2]){
    const r=new Run('TEST',true,606)
    r.join('player',1);r.start();r.act=zone;r.begin();r.group=4;r.wave(4)
    r.bossStage=2;r.enemies[0].hp*=.31
    r.step(new Map())
    assert.ok(!r.danger.some(q=>q.type==='prism'))
  }
})
for(const hard of [false,true]){
  const mode=hard?'hard':'normal'
  test(mode+' frozen marks are immutable, with a full warning before each of three impacts',()=>{
    const {r,p,setup,next}=stage(1,hard)
    p.hp=760
    const [h]=setup()
    for(let i=0;i<3;i++){
      const stop=r.t+160
      while(!h.locked&&r.t<stop)next()
      assert.ok(h.locked&&h.cut===i)
      assert.ok(Math.abs(h.wait-cutLeft(h))<DT+.00001)
      const locked=r.t,m=structuredClone(h.mark)
      p.x+=.23
      while(h.cut===i&&r.t<stop){assert.deepEqual(h.mark,m);next()}
      assert.equal(h.cut,i+1)
      assert.ok(Math.abs((r.t-locked)*DT-h.wait)<.02)
    }
    assert.equal(r.events.filter(e=>e.type==='fixed').length,3)
    assert.deepEqual(r.events.filter(e=>e.type==='sunline').map(e=>e.hit),[[1],[1],[1]])
    assert.ok(!r.danger.length)
  })
  test(mode+' each hero can step clear after a 350 ms delay without dash or jump',()=>{
    for(let i=0;i<3;i++)for(const sign of [-1,1]){
      const {r,p,setup,next}=stage(1,hard,i)
      const [h]=setup()
      untilLocked(h,next)
      const m=h.mark
      for(let n=0;n<60&&!h.cut;n++){
        motor(p,n<21?IDLE:{r:m.c*sign,f:-m.s*sign},r.map)
        next()
      }
      assert.equal(h.cut,1)
      assert.ok(!r.events.some(e=>e.type==='hurt'))
    }
  })
}
test('the second cut records a lead and then gives up tracking on lock',()=>{
  const {p,setup,next}=stage()
  const [h]=setup()
  h.cut=1;h.life=h.tempo+h.wait+.07
  p.vx=6
  next()
  assert.ok(h.mark.x>p.x+4)
  untilLocked(h,next)
  const fixed=structuredClone(h.mark)
  p.vx=-7;p.x-=.76;next()
  assert.deepEqual(h.mark,fixed)
})
test('rifle chips, close shotgun pellets and a teammate rail can cancel an already locked cut',()=>{
  for(const gun of [0,1,2]){
    const {p,r,setup,next,fire}=stage(2)
    const [h]=setup()
    untilLocked(h,next)
    if(!gun){
      fire(p,h,0);assert.equal(h.facets,2)
      fire(p,h,0);assert.equal(h.facets,1)
    }
    const by=gun===2?r.players[1]:p
    fire(by,h,gun)
    assert.equal(h.facets,0)
    assert.equal(by.breaks,1)
    const broken=r.events.find(e=>e.type==='shatter')
    assert.ok(broken.to===p.id&&broken.by===by.id)
    for(let j=0;j<70;j++)next()
    assert.ok(!r.danger.includes(h))
    assert.ok(!r.events.some(e=>e.type==='sunline'&&e.id===h.id))
  }
})
test('the first surface intercepts a shot, and the cut tests both height and lateral cover',()=>{
  const o={x:0,y:1,z:5},d={x:0,y:0,z:-1}
  const h={type:'prism',x:0,y:1,z:0,facets:3,mark:{x:0,y:0,z:5,s:0,c:-1}}
  assert.ok(lensHit(h,o,d,7)<4.4)
  assert.equal(lensHit(h,o,d,4),Infinity)
  assert.equal(firstLens([h,{...h,z:2}],o,d,10).h.z,2)
  const flat={w:10,d:10,blocks:[]},p={x:0,y:0,z:5}
  assert.equal(inCut(h,p,flat),true)
  assert.equal(inCut(h,{...p,x:prismWidth+.03},flat),false)
  assert.equal(inCut(h,{...p,y:1.75},flat),true)
  flat.blocks.push({x:0,z:2.5,h:3,w:1,d:.5})
  assert.equal(inCut(h,p,flat),false)
  const {r}=stage(),b=r.map.bridge
  const foot={x:b.x,z:(b.lo+b.hi)/2,y:ground(r.map,b.x,(b.lo+b.hi)/2)}
  const high={...h,x:foot.x,z:foot.z,y:b.y+8,mark:{...foot,s:0,c:1}}
  assert.equal(inCut(high,foot,r.map),false)
  assert.equal(inCut(high,{...foot,y:b.y},r.map),true)
})
test('overlapping lanes damage once, releasing a player before lock removes their mirror',()=>{
  const {r,p,setup}=stage(2)
  const [h,z]=setup()
  Object.assign(z,{x:h.x,y:h.y,z:h.z})
  for(const a of [h,z])Object.assign(a,{mark:h.mark,locked:true,life:2*a.tempo+DT*.5})
  stepThreats(r)
  assert.equal(r.events.filter(e=>e.type==='hurt'&&e.id===p.id).length,1)
  p.online=false
  stepThreats(r)
  assert.ok(!r.danger.includes(h))
})
test('late dash avoids an overlapping cut, an expired dash and jumping in place take damage',()=>{
  for(const timing of ['late','early','jump']){
    const {r,p,setup,next}=stage(4,true)
    const lenses=setup()
    untilLocked(lenses[0],next)
    for(const h of lenses){
      Object.assign(h,{x:p.x+5,y:p.y+5,z:p.z-12})
      h.mark={x:p.x,y:p.y,z:p.z,c:1,s:0}
    }
    const ticks=Math.ceil(cutLeft(lenses[0])/DT-1e-8)
    for(let i=0;i<ticks;i++){
      // Move directly along the strip. Only dash invulnerability can save
      // the player when the ground under both feet is still exposed.
      motor(p,{r:0,f:0,yaw:0,dash:timing==='late'?i===ticks-8:timing==='early'&&i===21,
        jump:timing==='jump'&&i===ticks-19},r.map)
      r.t++;r.time+=DT;stepThreats(r)
    }
    assert.equal(r.events.filter(e=>e.type==='sunline').length,4)
    const hits=r.events.filter(e=>e.type==='hurt'&&e.id===p.id)
    assert.equal(hits.length,timing==='late'?0:1)
    if(hits.length)assert.equal(hits[0].amount,97)
  }
})
test('mirror labels follow the same first impact as a shot during boss occlusion',()=>{
  const {r,p,b,setup}=stage()
  const [h]=setup(),o=point(p,EYE)
  const visible=()=>clearLens(o,h,r.map,[target(b)],r.danger)
  assert.ok(visible())
  b.x=(h.x+o.x)/2;b.z=(h.z+o.z)/2
  assert.equal(visible(),false)
  b.x+=9
  assert.ok(visible())
  r.danger.push({...h,id:450,x:(h.x+o.x)/2,z:(h.z+o.z)/2,y:(h.y+o.y)/2})
  assert.equal(visible(),false)
  r.danger[1].facets=0
  assert.ok(visible())
})
test('defeating the caster clears all upcoming cuts before they can kill the team',()=>{
  const {r,b,p,setup}=stage()
  const [h]=setup()
  b.hp=0;p.hp=1;p.sh=0
  h.life=0;h.cut=2;h.locked=true
  r.step(new Map())
  assert.equal(p.hp,1)
  assert.ok(!r.danger.length)
})
