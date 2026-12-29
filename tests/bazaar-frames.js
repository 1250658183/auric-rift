import assert from 'node:assert/strict'
import {captureScenes} from './scene-capture.js'
import {Run} from '../server/run.js'
import {ground} from '../shared/terrain.js'
import {guns,angle} from '../shared/rules.js'

function frame(zone,x,z,tx,tz,pitch,weapon,pose){
  const r=new Run('BAZAAR',true,pose==='low'?0:pose==='slope'?1:43),p=r.join('云舟',0)
  r.start(0);r.act=zone;r.begin()
  Object.assign(r,{time:36,group:1,visited:1,enemies:[],danger:[],queue:[],travel:[]})
  Object.assign(p,{x,z,y:ground(r.map,x,z),yaw:angle({x,z},{x:tx,z:tz}),pitch,vx:0,vz:0,inv:0,gun:0})
  p.loadout[0]=weapon
  p.ammo[0]=pose==='last'?1:pose?Math.floor(guns[weapon].mag/2):guns[weapon].mag
  if(pose==='ads')p.ads=true
  if(pose==='reload'){p.reloadSpan=guns[weapon].reload;p.reload=p.reloadSpan*.51}
  r.wave(1);r.events=[]
  if(pose==='low'||pose==='slope'){
    // Real wind-up, using only a stationary input after approaching the gate.
    for(let tick=0;tick<180&&!r.danger.some(h=>h.partner);tick++)r.step(new Map())
    assert.equal(r.tempo.market,pose)
    assert.ok(r.danger.some(h=>h.partner))
    for(let tick=0;tick<22;tick++)r.step(new Map())
    p.yaw=angle(p,{x:tx,z:tz});p.pitch=pitch
  }
  return {s:r.snapshot(),id:p.id}
}

const views=[
  ['gate',0,-20.2,101.8,-20,74,.225,12],
  ['plaza',0,-23,92,-23,73,.125,12],
  ['street',0,-21,85,-28,68,.08,1],
  ['front',0,-33,84,-33,68,.08,12],
  ['shelter',0,-33,74,-31,63,.02,12],
  ['side',0,-35,68,-17,68,0,1],
  ['slope',0,-10,77,-30,70,.09,12],
  ['reverse',0,-21,68,-20.5,91,.06,1],
  ['ads',0,-21,80,-21,68,-.08,12,'ads'],
  ['crossfire',0,-21,90,-18,71,.045,12,'slope'],
  ['charge',0,-21,90,-24,75,-.065,1,'low'],
  ['water',1,29,84,27,54,-.06,12],
  ['fire',2,-27,80,-29,50,-.06,12],
  ['reload',1,29,84,27,54,-.06,1,'reload'],
  ['last',2,-27,80,-29,50,-.06,1,'last']
]
await captureScenes({views,frame,out:'proof/west/frames',mobile:['gate','shelter','side','ads','crossfire','charge'],
  verify(samples,touch){
    assert.ok(samples.shelter.shelter>.9&&samples.gate.shelter<.1)
    assert.match(samples.charge.objective,/低路诱冲/)
    assert.match(samples.shelter.location,/彩陶铺/)
    assert.match(samples.shelter.objective,/侧坡斜射/)
    if(!touch)assert.notEqual(samples.water.key,samples.fire.key)
  }
})
