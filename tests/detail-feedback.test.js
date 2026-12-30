import {weaponBench} from './weapon-bench.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene,PerspectiveCamera,Vector3} from 'three'
import {Feedback} from '../src/detail-feedback.js'
import {Sound} from '../src/sound.js'
import {WeaponFields} from '../src/weapon-fields.js'
import {createMonster} from '../src/monsters.js'
import {Run} from '../server/run.js'
import {angle,dist,EYE,IDLE} from '../shared/rules.js'
import {factions} from '../shared/factions.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {ground} from '../shared/terrain.js'
import {torsoHeight} from '../shared/guardians.js'

const pos={x:0,y:1.34,z:-8}
const hit={type:'hit',by:1,mob:2,d:21,source:'gun',weapon:12,pos}
const local={id:1,x:0,z:0,yaw:0}
const swarm={type:'bolt',mode:'swarm',serial:4,by:1,gun:12,from:{...pos,y:1.84},to:pos}

function scene(){
  const world=new Scene(),cam=new PerspectiveCamera(72,16/9,.05,280)
  cam.position.set(0,1.34,0)
  return {world,cam,actors:new Map(),opt:{},post:{basic:false}}
}
function valid(ink){
  assert.ok(ink.vertices>0&&ink.vertices<=ink.capacity)
  assert.ok(ink.indices>0&&ink.indices<=ink.index.array.length)
  assert.ok(ink.index.array.subarray(0,ink.indices).every(i=>i<ink.vertices))
  assert.ok(ink.pos.array.subarray(0,ink.vertices*3).every(Number.isFinite))
  assert.ok(ink.rgba.array.subarray(0,ink.vertices*4).every(Number.isFinite))
}

test('the four actual guns wait for server contact, preserve lethal/defense effects and stamp distinct shapes',()=>{
  const shapes=new Set()
  for(const weapon of [0,1,2,12]){
    const run=new Run('D',true,6),p=run.join('P',0,[weapon===12?12:0,1,2])
    run.start();weaponBench(run);run.resetScene()
    Object.assign(run,{events:[],time:.5,t:30,total:1,hitRand:()=>.95})
    Object.assign(p,{x:0,y:ground(run.map,0,118),z:118,gun:weapon===12?0:weapon,inv:0})
    const m=run.spawn('banner',false,{x:0,z:112.2})
    Object.assign(m,{phase:'move',yaw:angle(m,p),cool:5})
    const pitch=Math.atan2(m.y+torsoHeight(m)*.86-p.y-EYE,dist(p,m))
    run.control(p,{...IDLE,n:30,at:30,yaw:angle(p,m),pitch,fire:true})
    const shot=run.events.find(e=>e.type==='shot'),e=run.events.find(e=>e.type==='hit')
    assert.equal(e.weapon,weapon)
    const r=scene(),f=new Feedback(r)
    r.cam.position.copy(p);r.cam.position.y+=EYE
    for(const ev of [shot,{...shot,hit:false},{...e,by:42},{...e,d:0},{...e,source:'arc'}])
      assert.equal(f.event(ev,p.id),false)
    assert.equal(f.effects.length,0)
    assert.equal(f.event(e,p.id),!e.kill&&!e.broken)
    f.update(run.snapshot(),8100,1/60,p.id)
    valid(f.ink)
    shapes.add(f.ink.pos.array.subarray(0,f.ink.vertices*3).join())
    assert.equal(f.ink.mesh.material.depthTest,true)
    f.clear();assert.equal(f.ink.mesh.visible,false)
    f.dispose();assert.equal(r.world.children.length,0)
  }
  assert.equal(shapes.size,4)
})

test('hitstop rolls only decorative limbs on the 16 regional rigs and four common bodies',()=>{
  const roles=['guard','wing','ray','hound',...factions.flatMap(f=>f.roles)]
  for(const name of roles){
    const kind=enemyRoles[name]?.family??name,role=name===kind?undefined:name
    const r=scene(),f=new Feedback(r),a=createMonster(kind,undefined,role)
    const pose={kind,role,action:role,phase:'move',progress:0,x:0,y:0,z:-8,vx:0,vz:0,base:0,yaw:Math.PI,seed:0,hp:1}
    a.update(pose,1/60,.5)
    a.root.position.set(0,0,-8);a.root.rotation.y=-Math.PI
    r.actors.set(2,a)
    const eye=()=>a.root.getObjectByName('focus').getWorldPosition(new Vector3())
    const anchor=eye(),bones=a.root.children[0].skeleton.bones
    const angles=()=>bones.map(b=>b.quaternion.toArray())
    const original=angles()
    f.event({...hit,crit:true,stun:true,layer:'armor'},1,{},0)
    f.update({},.09,.09,1)
    assert.notDeepEqual(angles(),original,name)
    assert.ok(eye().distanceTo(anchor)<1e-8,name)
    f.restore()
    assert.deepEqual(angles(),original,name)
    r.opt.hitstop=false
    f.update({},.1,.01,1)
    assert.deepEqual(angles(),original,name)
    f.dispose();a.dispose()
  }
})

test('one local pin renderer on reconnect, quiet low tier and bounded geometry in a crowd',()=>{
  const r=scene()
  const fields=new WeaponFields(r.world);r.fx={fields}
  const f=new Feedback(r),q={...pos,mode:'sting',gun:12,id:5,r:6,life:1,by:1}
  const state={traces:[q,{...q,by:7,id:6}],players:[local]}
  fields.begin();fields.field(q,local,r.cam,0,true)
  assert.equal(fields.vertices,0)
  f.update(state,1,.016,1)
  assert.equal(f.pins.size,1)
  const full=f.ink.vertices
  r.post.basic=true;f.update(state,1.1,.05,1)
  assert.ok(f.ink.vertices<full)
  valid(f.ink)
  f.event({...hit,stun:true},1)
  for(let i=0;i<64;i++)f.event({...hit,weapon:i%3,mob:i+20},1)
  assert.equal(f.effects[0].kind,'break')
  f.update(state,1.2,.05,1)
  assert.equal(f.effects.length,24);valid(f.ink)
  assert.ok(f.ink.vertices<=1024)
  f.update({},2,.05,1)
  assert.equal(f.ink.vertices,0)
  f.dispose()
  fields.begin();fields.field(q,local,r.cam,0,true);valid(fields)
})

test('production contacts respect mixer ownership, rank, mute, grouping and clip reuse',()=>{
  const f=new Feedback(scene()),s=new Sound({vol:.75,mute:false},true)
  const samples=[],stock=[]
  s.ctx={state:'running',currentTime:0,sampleRate:48000,createBuffer(_,n){
    const data=new Float32Array(n)
    return {getChannelData:()=>data}
  }}
  s.sample=(name,volume,pitch)=>samples.push({name,volume,pitch,confirmed:s.voice.confirm})
  s.profile=layers=>stock.push(layers)
  s.feedback=f
  for(const [i,weapon] of [0,1,2,12].entries()){
    s.ctx.currentTime=i
    s.event({...hit,weapon,by:2},local,true)
    s.event({...hit,weapon},local,true)
    s.event({...hit,weapon,mob:9},local,true)
  }
  assert.deepEqual(samples.map(s=>s.name),['detail:spark','detail:scatter','detail:rail','detail:pin'])
  assert.ok(samples.every(s=>s.confirmed))
  const buffer=s.buffers['detail:pin']
  for(const extra of [{},{crit:true},{crit:true,stun:true},{kill:true},{broken:true}]){
    s.ctx.currentTime++
    s.event({...hit,...extra},local,true)
  }
  assert.equal(s.buffers['detail:pin'],buffer)
  assert.equal(stock.length,2)
  assert.deepEqual(samples.slice(-2).map(s=>s.name),['detail:weak','detail:break'])
  for(let i=0;i<6;i++){
    s.event(swarm,local,true)
    s.event({...hit,activation:'1:1:0:4',mob:i},local,true)
  }
  assert.equal(samples.length,8)
  assert.equal(samples.at(-1).name,'detail:return')
  for(const buffer of Object.values(s.buffers)){
    const data=buffer.getChannelData(0)
    assert.ok(data.every(n=>Math.abs(n)<.8)&&data.some(n=>Math.abs(n)>.08))
    assert.equal(data.at(-1),0)
  }
  s.opts.mute=true;s.ctx.currentTime++
  s.event(hit,local,true)
  assert.equal(samples.length,8)
})
