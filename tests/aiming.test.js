import test from 'node:test'
import assert from 'node:assert/strict'
import {Kick} from '../src/motion.js'
import {guns} from '../shared/weapons.js'
import {adsFov,hipFov,monitorDistanceScale,reticleFade,touchGain} from '../src/aiming.js'

globalThis.matchMedia=()=>({matches:false})
globalThis.document={pointerLockElement:null}
const {Controls}=await import('../src/controls.js')
const near=(a,b,epsilon=1e-11)=>assert.ok(Math.abs(a-b)<epsilon,`${a} != ${b}`)
function controls(extra={}){
  const c=Object.create(Controls.prototype)
  c.game={yaw:.2,pitch:.1,opts:{sensitivity:100,fov:74,shake:.72,...extra},
    me:{gun:0,loadout:[0,1,2]},view:{here:{ads:0,catalog:0},cam:{aspect:16/9,fov:74}}}
  c.kick=new Kick();c.held={}
  return c
}
const fire=(c,gun=0,alt=false)=>c.kick.fire({gun:0,ads:!!c.held.ads,pitch:c.pitch,shots:1},guns[gun],alt)

test('catalog recoil replaces the obsolete amount argument and is independent of shake',()=>{
  for(const id of guns.map(g=>g.id)){
    const a=controls({shake:0}),b=controls({shake:1})
    fire(a,id);fire(b,id)
    assert.ok(a.kick.y>0)
    assert.deepEqual(a.kick,b.kick)
    a.update(.2);b.update(.2)
    near(a.pitch,b.pitch);near(a.yaw,b.yaw)
  }
})
test('every catalog has a finite, bounded and repeatable accumulated rhythm',()=>{
  const signatures=new Set()
  for(const g of guns){
    const a=new Kick(),b=new Kick(),trace=[]
    for(let i=0;i<500;i++){
      // Shot serials can skip or be corrected; only accepted calls count.
      a.fire({gun:0,shots:i*3,ads:false,pitch:0},g,i%7===0)
      b.fire({gun:2,shots:500-i,ads:false,pitch:0},g,i%7===0)
      assert.deepEqual(a,b)
      assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.y)&&a.y>=0&&a.y<=.14)
      assert.ok(Math.abs(a.x)<=.032&&a.phase<12)
      if(i<10)trace.push([a.x,a.y])
      a.update(.05);b.update(.05)
    }
    signatures.add(JSON.stringify(trace))
  }
  assert.equal(signatures.size,guns.length)
})
test('default fire resolves equipped catalog, and ADS/alternate gains are real aim',()=>{
  const p={gun:0,loadout:[7,1,2],pitch:0},a=new Kick(),b=new Kick(),ads=new Kick(),alt=new Kick()
  a.fire(p);b.fire(p,guns[7]);ads.fire({...p,ads:true});alt.fire(p,guns[7],true)
  assert.deepEqual(a,b)
  near(ads.y,a.y*.61);near(alt.y,a.y*1.32)
})
test('vertical compensation preserves the exact total-angle delta and never double-recovers',()=>{
  for(const fraction of [.25,1,1.5]){
    const c=controls(),baseline=c.pitch
    fire(c,1)
    const rise=c.kick.y,before=c.pitch,delta=-rise*fraction
    c.look(0,-delta/.00205)
    near(c.pitch,before+delta)
    near(c.game.pitch,baseline+Math.min(0,rise+delta))
    const compensated=c.pitch
    c.update(.1)
    near(c.pitch,compensated)
    for(let i=0;i<600;i++){
      const before=c.pitch;c.update(1/60)
      assert.ok(c.pitch<=before+1e-12&&c.pitch>=c.game.pitch-1e-12)
    }
    near(c.pitch,baseline+Math.min(0,rise+delta))
  }
})
test('horizontal counter-input, upward input and extra downward aim retain user intent',()=>{
  const c=controls(),baseYaw=c.yaw,basePitch=c.pitch
  fire(c,0)
  const x=c.kick.x,y=c.kick.y
  c.look(-x/.00205,-.012/.00205)
  near(c.yaw,baseYaw);near(c.pitch,basePitch+y+.012)
  const before=c.pitch
  c.look(0,(y+.025)/.00205)
  near(c.pitch,before-y-.025)
  c.update(4)
  near(c.yaw,baseYaw);near(c.pitch,basePitch+.012-.025)
})
test('active downward compensation and arrow counter-input withhold recovery',()=>{
  for(const hz of [30,60,144]){
    const c=controls();fire(c,1)
    for(let i=0;i<hz/2;i++){
      const before=c.pitch
      c.look(0,.004/hz/.00205);c.update(1/hz)
      near(c.pitch,before-.004/hz)
    }
    const arrows=controls();fire(arrows,1)
    arrows.held.ArrowDown=true
    const before=arrows.pitch
    arrows.update(1/hz)
    near(arrows.pitch,before-715/hz*.00205)
  }
})
test('recoil does not bank hidden pitch-limit credit or return below a clamped baseline',()=>{
  const c=controls();c.game.pitch=1.479
  fire(c,1)
  near(c.pitch,1.48);near(c.kick.y,.001)
  c.look(0,-100)
  near(c.pitch,1.48)
  c.look(0,.001/.00205)
  near(c.pitch,1.479)
  c.update(10);near(c.pitch,1.479)
  c.look(0,10000);near(c.pitch,-1.48)
  c.look(0,-10000);near(c.pitch,1.48)
})
test('switching catalogs cannot snap a still-uncompensated offset to a smaller cap',()=>{
  const k=new Kick()
  for(let i=0;i<20;i++)k.fire({gun:0,pitch:0},guns[5])
  const before=k.y
  k.fire({gun:0,pitch:0},guns[11])
  assert.ok(k.y>=before&&k.y<=.14)
})

function timeline(hz,id){
  const c=controls(),events=[
    [.0,()=>fire(c,id)],
    [.1,()=>fire(c,id)],
    [.2,()=>fire(c,id,true)],
    [.235,()=>c.look(-.001/.00205,.003/.00205)],
    [.29,()=>c.look(0,.002/.00205)],
    [.4,()=>fire(c,id)],
    [.55,()=>c.look(.005/.00205,-.004/.00205)]
  ]
  let t=0,index=0
  for(let frame=1;frame<=hz*3;frame++){
    const end=frame/hz
    while(index<events.length&&events[index][0]<=end+1e-12){
      const [at,action]=events[index++]
      c.update(Math.max(0,at-t));t=at;action()
    }
    c.update(Math.max(0,end-t));t=end
  }
  return [c.yaw,c.pitch,c.game.yaw,c.game.pitch,c.kick.x,c.kick.y]
}
test('actual accumulated aim and compensation/recovery agree at 30, 60 and 144 Hz',()=>{
  for(const g of guns){
    const ref=timeline(60,g.id)
    for(const hz of [30,144])timeline(hz,g.id).forEach((value,i)=>near(value,ref[i]))
  }
})
test('reset clears all recoil credit, holds and rhythm; invalid timesteps do not corrupt aim',()=>{
  const k=new Kick();k.fire({gun:0},guns[5])
  const before={...k}
  for(const dt of [NaN,Infinity,-1,0])k.update(dt)
  assert.deepEqual({...k},before)
  k.compensate(NaN,Infinity)
  assert.ok(Number.isFinite(k.x)&&Number.isFinite(k.y))
  k.reset();assert.deepEqual(k,new Kick())
  k.fire({gun:0},guns[5]);near(k.y,before.y)
})
test('all catalog zooms match shake-free renderer projection, including narrow aspect',()=>{
  for(const fov of [58,74,95])for(const aspect of [.45,.75,1.35,16/9])for(const g of guns){
    const hip=fov+Math.max(0,1.35-aspect)*12
    near(hipFov(fov,aspect),hip)
    for(const ads of [0,.1,.5,.9,1]){
      const current=fov*(1-(1-g.zoom)*ads)+Math.max(0,1.35-aspect)*12
      near(adsFov(fov,g.zoom,ads,aspect),current)
      near(monitorDistanceScale(fov,g.zoom,ads,aspect),Math.tan(current*Math.PI/360)/Math.tan(hip*Math.PI/360))
    }
  }
})
test('look uses the rendered smoothed ADS/catalog, not held ADS or decorative camera FOV',()=>{
  for(const id of guns.map(g=>g.id))for(const aspect of [.6,16/9])for(const ads of [0,.15,.5,1]){
    const a=controls({adsSensitivity:1.4,shake:0}),b=controls({adsSensitivity:1.4,shake:1})
    for(const c of [a,b]){
      c.game.view.here={ads,catalog:id};c.game.view.cam.aspect=aspect
    }
    b.held.ads=true;b.game.view.cam.fov=123
    a.look(10,4);b.look(10,4)
    const k=.00205*monitorDistanceScale(74,guns[id].zoom,ads,aspect)*(1+.4*ads)
    near(a.yaw,.2+10*k);near(a.pitch,.1-4*k)
    near(a.yaw,b.yaw);near(a.pitch,b.pitch)
  }
})
test('ADS multiplier defaults to one, never changes hip sensitivity, and fades smoothly',()=>{
  for(const ads of [0,.001,.1,.5,.999,1]){
    const a=controls(),b=controls({adsSensitivity:1})
    a.game.view.here.ads=b.game.view.here.ads=ads
    a.look(10,2);b.look(10,2)
    near(a.yaw,b.yaw);near(a.pitch,b.pitch)
    near(reticleFade(ads),1-ads)
  }
  const a=controls({adsSensitivity:.25}),b=controls({adsSensitivity:2})
  a.look(10,2);b.look(10,2);near(a.yaw,b.yaw)
  near(reticleFade(-1),1);near(reticleFade(2),0)
})
test('touch curve is opt-in, continuous, segmented, bounded and speed-based',()=>{
  for(const speed of [0,140,600,1400,100000]){
    assert.equal(touchGain(speed,false),1)
    assert.ok(touchGain(speed,true)>=1&&touchGain(speed,true)<=1.8)
  }
  for(const edge of [140,600,1400])near(touchGain(edge-1e-6,true),touchGain(edge+1e-6,true),1e-8)
  for(const hz of [30,60,144])near(touchGain((900/hz)/(1/hz),true),touchGain(900,true))
  assert.equal(touchGain(Infinity,true),1)
})
