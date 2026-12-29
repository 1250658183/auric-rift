import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {guns} from '../shared/weapons.js'
import {WeaponFields,turretBody} from '../src/weapon-fields.js'
import {Ballistics} from '../src/ballistics.js'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const viewer={id:1,x:0,y:0,z:0,hp:100}
const cam=new T.PerspectiveCamera()
cam.position.set(0,1.72,0)
const trace=(mode,args={})=>({by:1,id:4,mode,x:0,y:1.7,z:-6,yaw:0,life:.76,...args})
const stub={put(){}}
const scene=()=>({zone:0,expedition:{markers:[]},mobs:[],players:[],traces:[],shots:[],drops:[],hazards:[],travel:[]})
const world=new T.Scene()
function finite(fx){
  fx.flush()
  assert.ok(fx.vertices>0&&fx.vertices<=fx.capacity)
  assert.ok(fx.indices>0&&fx.indices<=fx.index.array.length)
  assert.ok(fx.index.array.subarray(0,fx.indices).every(n=>n<fx.vertices))
  assert.ok(fx.pos.array.subarray(0,fx.vertices*3).every(Number.isFinite))
  assert.ok(fx.rgba.array.subarray(0,fx.vertices*4).every(Number.isFinite))
  assert.equal(fx.mesh.geometry.drawRange.count,fx.indices)
}
const originalDocument=globalThis.document
globalThis.document={createElement(){return {getContext(){return {createRadialGradient(){return {addColorStop(){}}},fillRect(){}}}}}}
const {Effects}=await import('../src/fx.js')
if(originalDocument===undefined)delete globalThis.document
else globalThis.document=originalDocument

test('shield spans the collision plane on both axes, spends charges and persists on the low preset',()=>{
  const fx=new WeaponFields(world)
  for(const yaw of [0,1.38,Math.PI/2,-2.79]){
    for(const high of [false,true]){
      const draw=left=>{
        fx.begin();fx.field(trace('bulwark',{yaw,r:2.6,left}),viewer,cam,.2,high,stub);finite(fx)
        const sample=vec()
        for(let i=0;i<fx.vertices;i++){
          sample.fromBufferAttribute(fx.pos,i).sub(vec(0,1.7,-6))
          const x=sample.x*Math.cos(yaw)+sample.z*Math.sin(yaw)
          const d=sample.x*Math.sin(yaw)-sample.z*Math.cos(yaw)
          assert.ok(Math.abs(d)<1e-5)
          assert.ok(Math.abs(x)<=2.60001&&Math.abs(sample.y)<1.65001)
        }
        return fx.indices
      }
      assert.ok(draw(6)>draw(1))
    }
  }
})
test('local stacks, countdown stamps and stationary frost wire obey ownership and endpoints',()=>{
  const fx=new WeaponFields(world)
  function draw(q){
    fx.begin();fx.field(q,viewer,cam,.6,true,stub);fx.flush()
    return fx.vertices
  }
  for(const mode of ['sting','twin']){
    const one=draw(trace(mode,{r:1}))
    assert.ok(one>0)
    const full=draw(trace(mode,{r:6}))
    assert.ok(full>=6*one)
    assert.equal(draw(trace(mode,{r:1e8})),full)
    assert.equal(draw(trace(mode,{r:3,by:4})),0)
  }
  draw(trace('brand',{life:.9}))
  const ring=fx.pos.array.slice(0,fx.vertices*3)
  draw(trace('brand',{life:.05}));finite(fx)
  assert.notDeepEqual(fx.pos.array.slice(0,fx.vertices*3),ring)
  assert.equal(draw(trace('brand',{by:3})),0)
  const wire=trace('frost-wire',{to:vec(0,1.7,-32),by:3})
  draw(wire);finite(fx)
  for(let i=0;i<fx.vertices;i++)assert.ok(fx.pos.getZ(i)<=-6&&fx.pos.getZ(i)>=-32)
  assert.equal(draw({...wire,to:null}),0)
  assert.equal(draw({...wire,to:vec(0,NaN,-19)}),0)
})
test('sentry instances follow the authoritative firing axis, release on expiry and reuse buffers',()=>{
  const body=turretBody()
  assert.ok(body.attributes.position.count>100)
  assert.equal(body.attributes.position.count,body.attributes.color.count)
  const fx=new Effects(new T.Scene(),new T.Scene()),s=scene()
  const buffers=fx.fields.attributes.map(a=>a.array)
  s.traces=[trace('sentry',{gun:13,yaw:Math.PI/2,left:3})]
  fx.draw(s,viewer,cam,.016,.4,false)
  finite(fx.fields)
  assert.equal(fx.turrets.mesh.count,1)
  const matrix=new T.Matrix4()
  fx.turrets.mesh.getMatrixAt(0,matrix)
  assert.ok(vec(0,0,-1).transformDirection(matrix).distanceTo(vec(1,0,0))<1e-6)
  s.traces=[];fx.draw(s,viewer,cam,.016,.6,true)
  assert.equal(fx.turrets.mesh.count,0);assert.equal(fx.fields.indices,0)
  assert.equal(fx.fields.mesh.visible,false)
  assert.ok(fx.fields.attributes.every((a,i)=>a.array===buffers[i]))
})
test('new trigger styles and their confirmed pellet legs project from the barrel, respecting ADS',()=>{
  const fx=new Effects(new T.Scene(),new T.Scene()),state=scene()
  const from=vec(0,1.7,-.2),to=vec(0,1.6,-13)
  const pellets=[-1,1,-2,2].map(x=>vec(x,1.6,-13))
  for(const mode of ['sting','longbow','volley','fan','brand','twin']){
    const weapon=guns.find(g=>g.primary===mode||g.alt.mode===mode).id
    const multi=mode==='volley'||mode==='fan'
    fx.clear();fx.event({type:'shot',by:1,weapon,from,to,mode,hit:true,
      charge:1,hand:-1,pellets:multi?pellets:undefined},1)
    assert.equal(fx.entries.filter(e=>e.type==='ray').length,multi?5:1)
    const barrel=vec(mode==='twin'?-.28:.28,1.5,-1)
    fx.setBarrel(barrel,0,true,weapon)
    fx.draw(state,viewer,cam,.016,.32,true)
    finite(fx.ballistics)
    assert.equal(fx.transientRays.mesh.count,0)
    assert.ok(fx.entries[0].a.equals(barrel))
    assert.ok(fx.entries[0].b.equals(to))
    fx.setBarrel(barrel,1,false,weapon)
    fx.draw(state,viewer,cam,.016,.34,false)
    assert.equal(fx.ballistics.indices,0)
  }
})
test('remote bolts do not use a local muzzle, melee density and event spam cannot evict the shield',()=>{
  const fx=new Effects(new T.Scene(),new T.Scene())
  const s=scene(),from=vec(1,1.1,-3),to=vec(.8,3,-12)
  s.traces=[trace('bulwark',{gun:15,r:2.6,left:6})]
  for(const [gun,mode] of [[12,'swarm'],[13,'sentry'],[14,'frost-wire'],[16,'kindle']]){
    fx.clear();fx.event({type:'bolt',gun,mode,from,to,by:2},1)
    fx.setBarrel(vec(0,0,-2),1,false,12)
    fx.draw(s,viewer,cam,.016,.27,false)
    finite(fx.ballistics);finite(fx.fields)
    assert.ok(fx.entries[0].a.equals(from))
  }
  for(let i=0;i<600;i++)fx.event({type:'shot',weapon:14,from,to,mode:'volley',hit:true,by:2},1)
  fx.draw(s,viewer,cam,.016,.31,true)
  finite(fx.ballistics);finite(fx.fields)
  fx.clear()
  assert.equal(fx.fields.indices,0);assert.equal(fx.turrets.mesh.visible,false)
})
test('frozen, charged and spent markers remain bounded at high and low quality',()=>{
  const fx=new WeaponFields(world)
  for(const high of [false,true]){
    fx.begin()
    for(let i=0;i<96;i++){
      fx.field(trace('sting',{id:i,r:6}),viewer,cam,.2,high,stub)
      fx.field(trace('twin',{id:i+96,r:6}),viewer,cam,.2,high,stub)
      fx.field(trace('frost-wire',{id:i+192,to:vec(25,1.7,-10)}),viewer,cam,.2,high,stub)
    }
    finite(fx)
  }
  assert.ok(fx instanceof Ballistics)
})

test('all six server-side powers survive a JSON round trip into the live renderer and retire with the host',async()=>{
  const {weaponAction,weaponTraces,stepWeaponActions}=await import('../server/weapon-actions.js')
  const {target}=await import('../shared/target.js')
  const fx=new Effects(new T.Scene(),new T.Scene())
  for(const weapon of [12,13,14,15,16,17]){
    const player={...viewer,yaw:0,pitch:0,hero:0,online:true,gun:1,loadout:[0,weapon,2],shots:0,weaponCharge:1}
    const guard={id:2,x:0,y:0,z:-10,hp:1000,yaw:Math.PI,kind:'guard',phase:'move'}
    let id=3
    const room={players:[player],enemies:[guard],time:0,t:0,uid:()=>id++,events:[],map:{w:90,d:100,blocks:[]},
      targets:()=>[target(guard)],event(type,params){this.events.push({type,...params})}}
    const cast=alt=>weaponAction(room,player,{at:0},guns[weapon],alt,{
      shot(from,to,hit,visual){
        room.event('shot',{by:player.id,gun:player.gun,weapon,alt,from,to,hit,...visual,serial:++player.shots})
      },
      hit(target,damage){target.hp-=damage}
    })
    const draw=()=>{
      const state=scene()
      state.traces=JSON.parse(JSON.stringify(weaponTraces(room)))
      for(const event of JSON.parse(JSON.stringify(room.events)))fx.event(event,player.id)
      room.events=[]
      fx.draw(state,player,cam,.016,room.time,true)
      return state.traces
    }
    fx.clear();fx.setBarrel(vec(.2,1.56,-1),0,true,weapon)
    assert.equal(cast(weapon===15),true)
    const traces=draw()
    assert.equal(traces.length,1,guns[weapon].name)
    assert.equal(traces[0].gun,weapon)
    finite(fx.fields)
    room.time=.24
    stepWeaponActions(room)
    assert.equal(cast(weapon!==15),true)
    draw()
    if(fx.ballistics.vertices)finite(fx.ballistics)
    if(weapon===13)assert.ok(fx.composite.bursts.some(q=>q.active))
    player.online=false
    assert.equal(draw().length,0)
    assert.equal(fx.fields.mesh.visible,false)
  }
})

test('two pistol reports in one network packet still leave opposite sides of the camera',()=>{
  const fx=new Ballistics(world)
  fx.begin();fx.setBarrel(vec(.3,1.42,-1),0,true,17)
  const origins=[]
  for(const hand of [-1,1]){
    const f={weapon:17,mode:'twin',hand,color:0x91a6ff,local:true,a:vec(),b:vec(2,1.4,-11)}
    fx.ray(f,.96,1,cam,true)
    origins.push(f.a.x)
  }
  assert.deepEqual(origins,[-.3,.3]);finite(fx)
})
