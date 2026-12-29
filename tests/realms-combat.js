// These are server-authored wind-ups. No manually placed enemies or hazards.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ground} from '../shared/terrain.js'
import {angle} from '../shared/rules.js'
import {tacticName} from '../shared/district-guide.js'
import {captureScenes} from './scene-capture.js'

const views=[
  ['gallery',1,30,101,0],['canal',1,30,101,1],
  ['high',2,-25,94,0],['low',2,-25,94,1],
  ['inner',3,25,99,0],['outer',3,25,99,1]
]
function frame(zone,x,z,variant){
  const run=new Run('ATLAS',true,100+(variant+1+zone)%2),p=run.join('行者',0)
  run.start();run.act=zone;run.begin()
  Object.assign(p,{x,z,y:ground(run.map,x,z),yaw:0})
  run.wave(run.map.district.site)
  for(let i=0;i<180;i++){
    run.step(new Map())
    const pair=run.danger.find(h=>h.district)
    if(!pair)continue
    const targets=run.enemies.filter(e=>[pair.owner,pair.partner].includes(e.id))
    assert.equal(targets.length,2)
    const [a,b]=targets
    p.yaw=angle(p,{x:(a.x+b.x)/2,z:(a.z+b.z)/2})
    p.pitch=-.12
    for(let j=0;j<10;j++)run.step(new Map())
    const s=run.snapshot()
    assert.ok(s.hazards.some(h=>h.partner&&h.district===pair.district))
    return {s,id:p.id}
  }
  throw Error('Missing formation '+zone+' / '+variant)
}
await captureScenes({views,frame,mobile:['gallery','low','outer'],out:'proof/realms/combat',
  verify(samples){
    for(const [key,zone] of views){
      const sample=samples[key]
      if(!sample)continue
      assert.ok(sample.marks>=2,key+' incomplete warning')
      assert.ok(sample.objective.includes(tacticName(zone,key)))
    }
  }
})
