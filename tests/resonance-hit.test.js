import {weaponBench} from './weapon-bench.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Duplex} from 'node:stream'
import {constants,inflateRawSync} from 'node:zlib'
import {WebSocketServer} from 'ws'
import {Run} from '../server/run.js'
import {fireWeapon,harm} from '../server/arsenal.js'
import {stepWeaponActions} from '../server/weapon-actions.js'
import {smith} from '../server/loot.js'
import {broadcast,compression} from '../server/transport.js'
import {round} from '../server/inputs.js'
import {DT,EYE,cycle} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {target} from '../shared/target.js'
import {gearDamage,lootTuning} from '../shared/loot.js'

function arena(mode='element',loadout=[0,1,2],distance=10){
  const r=new Run('HITS',false,310),p=r.join('shooter',0,loadout),ally=r.join('partner',0)
  r.start();weaponBench(r)
  Object.defineProperty(r,'map',{value:{w:64,d:160,blocks:[],pads:[]}})
  Object.assign(r,{phase:'forge',enemies:[],events:[],group:2,time:1,t:60})
  Object.assign(p,{x:0,y:0,z:0,yaw:0,gun:0,coins:60,swap:0,reload:0})
  p.gear.forEach(item=>item.rarity=3)
  if(mode)assert.ok(smith(r,p,mode,0,1))
  r.phase='play'
  r.hitRand=()=>1
  r.targets=()=>r.enemies.filter(e=>e.hp>0).map(target)
  const enemy=(x=0,z=-10)=>Object.assign(r.spawn('guard',false,{x,z}),{hp:5000,max:5000,sh:0,ar:0})
  const e=enemy(0,-distance)
  p.pitch=Math.atan2(torsoHeight(e)-EYE,-e.z)
  function fire(time=1){
    r.time=time;r.t=Math.round(time/DT);p.refire=0
    cycle(p,{fire:true},DT,(g,alt,commit)=>fireWeapon(r,p,{at:r.t,n:p.shots+1},g,alt,commit))
  }
  const hits=()=>r.events.filter(h=>h.type==='hit'&&h.by===p.id)
  const mark=(mob,element)=>harm(r,ally,mob,10,false,'gun',{element,weapon:element==='ember'?1:2})
  return {r,p,e,enemy,fire,hits,mark}
}
const boosted=1+lootTuning.elementDamage

test('plain gunfire omits the flag and a boosted killing hit reports only real damage',()=>{
  const plain=arena(null)
  plain.fire()
  const [normal]=plain.hits()
  assert.equal(normal.d,Math.round(gearDamage(plain.p)*.97))
  assert.ok(!Object.hasOwn(normal,'resonated'))
  const {e,fire,hits}=arena()
  e.hp=1
  fire();fire(2.2)
  assert.deepEqual(hits().map(h=>[h.resonated,h.kill,h.d]),[[true,true,1]])
})

test('only the first borrow and the next eligible borrow report boosted damage',()=>{
  const {p,fire,hits}=arena()
  for(const t of [1,1.1,1.9,2.2])fire(t)
  const raw=gearDamage(p)*.97
  assert.deepEqual(hits().map(h=>h.resonated),[true,undefined,undefined,true])
  assert.deepEqual(hits().map(h=>h.d),[boosted*1.22,1,1.09,boosted*1.22].map(x=>Math.round(raw*x)))
})

test('a teammate mark can cause a normal reaction, a boosted reaction or a bonus without a reaction',()=>{
  for(const [mode,element,reaction,multiplier] of [
    [null,'ember','overload',1.22],['reload','ember','overload',1.22],
    ['element','frost','shatter',1.19],['element','ember','overload',1.22*boosted]
  ]){
    const {p,e,fire,hits,mark}=arena(mode)
    mark(e,element);fire()
    const [hit]=hits()
    assert.equal(hit.reaction,reaction)
    assert.equal(hit.d,Math.round(gearDamage(p)*multiplier*.97))
    if(mode==='element'&&element==='ember')assert.equal(hit.resonated,true)
    else assert.ok(!Object.hasOwn(hit,'resonated'))
  }
  const {p,e,fire,hits,mark}=arena()
  fire();mark(e,'ember');fire(1.2)
  const [,next]=hits()
  assert.equal(next.reaction,undefined)
  assert.equal(next.d,Math.round(gearDamage(p)*boosted*.97))
  assert.equal(next.resonated,true)
})

test('zero damage is silent even on a reaction, while positive shield damage counts',()=>{
  const {r,p,e,enemy,fire,hits}=arena()
  harm(r,p,enemy(3),0,false,'gun',{element:'shock',resonance:'ember',resonancePair:'test'})
  e.sh=1000;fire()
  const [zero,shield]=hits()
  assert.equal(zero.reaction,'overload')
  assert.equal(zero.d,0)
  assert.ok(!Object.hasOwn(zero,'resonated'))
  assert.ok(shield.shield>0&&shield.health===0)
  assert.equal(shield.resonated,true)
})

test('chain hits cannot borrow but can benefit independently from a real matching mark',()=>{
  const {p,enemy,mark,fire,hits}=arena()
  const marked=enemy(2),plain=enemy(4)
  mark(marked,'ember')
  p.gear[0].affix=6
  fire()
  assert.deepEqual(hits().map(h=>[h.source,h.resonated]),[['gun',true],['arc',true],['arc',undefined]])
  assert.equal(hits()[1].d,Math.round(gearDamage(p)*.2*boosted*1.22*.97))
  assert.equal(marked.resonanceCD,undefined)
  assert.equal(plain.resonanceCD,undefined)
})

test('a delayed hit retains its launch pair after swapping, but its flashover does not inherit the bonus',()=>{
  const {r,p,enemy,fire,hits}=arena('element',[5,2,0],20)
  enemy(3.5,-20)
  p.pitch=.3;fire();p.resonance=null;p.gun=1;p.kit++
  for(let i=0;i<51;i++){r.t++;r.time+=DT;stepWeaponActions(r)}
  assert.deepEqual(hits().map(h=>[h.source,h.resonated]),[['gun',true],['flashover',undefined]])
})

// Feed ws an in-memory stream. The real upgrade, broadcast and per-message
// deflater run without opening a port or depending on a deployed build.
test('the compressed state frame contains the bonus flag only on the boosted hit',async t=>{
  const {r,fire}=arena()
  fire();fire(1.1)
  const chunks=[]
  const socket=new Duplex({read(){},write(chunk,encoding,done){chunks.push(chunk);done()}})
  const server=new WebSocketServer({noServer:true,perMessageDeflate:compression})
  let ws
  t.after(()=>{ws?.terminate();server.close()})
  server.handleUpgrade({method:'GET',headers:{
    upgrade:'websocket','sec-websocket-version':'13',
    'sec-websocket-key':Buffer.alloc(16).toString('base64'),
    'sec-websocket-extensions':'permessage-deflate'
  }},socket,Buffer.alloc(0),client=>{ws=client})
  assert.equal(ws.extensions,'permessage-deflate')
  chunks.length=0
  broadcast([{ws}],JSON.stringify(r.snapshot(),round))
  // A subsequent ping is queued behind the async compressed state.
  await new Promise((resolve,reject)=>ws.ping('',false,err=>err?reject(err):resolve()))
  const frame=Buffer.concat(chunks)
  assert.equal(frame[0],0xc1,'single compressed text frame')
  assert.equal(frame[1],126,'unmasked 16-bit payload length')
  const payload=frame.subarray(4,4+frame.readUInt16BE(2))
  const json=inflateRawSync(Buffer.concat([payload,Buffer.from([0,0,255,255])]),{finishFlush:constants.Z_SYNC_FLUSH})
  const hits=JSON.parse(json).events.filter(e=>e.type==='hit')
  assert.equal(hits.length,2)
  assert.equal(hits[0].resonated,true)
  assert.ok(!Object.hasOwn(hits[1],'resonated'))
})
