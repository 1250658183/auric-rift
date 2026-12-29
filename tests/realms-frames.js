// To compare a clean baseline, run this file and scene-capture.js in that
// archive's tests directory with BEFORE=1. No debug routes in the release.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {ground} from '../shared/terrain.js'
import {guns,angle} from '../shared/rules.js'
import {captureScenes} from './scene-capture.js'

const before=!!process.env.BEFORE
const views=[
  ['water',1,21.5,111.5,22,81,.27,12],
  ['water-hero',1,28,104,20,90,.29,12],
  ['bank',1,30,96,18,83,.175,0],
  ['canal',1,30,89,29,70,.105,12],
  ['pavilion',1,21.5,94,22,72,.16,12],
  ['foundry',2,-20,107,-29,84,.395,1],
  ['fire-hero',2,-33,104,-28,88,.41,1],
  ['kiln',2,-23,92,-30,85,.23,12],
  ['track',2,-37,97,-31,82,.195,0],
  ['gantry',2,-23,74,-27,91,.095,1],
  ['stars',3,24,110,24,87,.435,12],
  ['orbit',3,19,104,24,86,.47,12],
  ['sphere',3,12,104,24,87,.31,0],
  ['axis',3,24,99,24,82,.175,12],
  ['eclipse',3,12,86,25,84,.19,1],
  ['water-spawn',1,0,131,0,90,.12,12],
  ['fire-spawn',2,0,135,0,90,.12,12],
  ['star-spawn',3,0,142,0,90,.12,12]
]
const filter=process.env.SHOTS?.split(',')
const mobile=['water','foundry','stars','pavilion','gantry','eclipse']
function frame(zone,x,z,tx,tz,pitch,weapon){
  const r=new Run('REALMS',true,41),p=r.join('延风',0)
  r.start(0);r.act=zone;r.begin()
  Object.assign(r,{time:70+zone*120,group:1,visited:1,enemies:[],danger:[],queue:[],travel:[]})
  Object.assign(p,{x,z,y:ground(r.map,x,z),yaw:angle({x,z},{x:tx,z:tz}),pitch,vx:0,vz:0,inv:0,gun:0})
  p.loadout[0]=weapon;p.ammo[0]=guns[weapon].mag
  r.wave(1);r.events=[]
  return {s:r.snapshot(),id:p.id}
}
await captureScenes({views:views.filter(([n])=>!filter||filter.includes(n)),frame,mobile,
  out:before?'../before-frames':'proof/realms/frames',verify(samples,touch){
    if(!filter)for(const k of mobile)assert.ok(samples[k])
    if(before)return
    if(samples.pavilion)assert.match(samples.pavilion.location,/白鹭回廊/)
    if(samples.gantry)assert.match(samples.gantry.location,/炉脊/)
    if(samples.eclipse)assert.match(samples.eclipse.location,/外星环/)
  }
})
