// Reproduce a player holding one strafe direction with the view following
// the arena centre. There is no firing, jumping, sprinting, or casting.
// Damage includes the regular escort wave. This is not a win-rate test.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {angle,dist,free,DT,clamp} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'
import {guardians} from '../shared/guardians.js'

function trial(role,zone,i,radius,hard){
  const r=new Run('CIRCLE',true,928314+9*i)
  const p=r.join('飞羽',i%3)
  r.start(hard);r.act=zone;r.begin();r.resetScene()
  const m=r.map,origin=m.points[role==='level'?1:4]
  let placed=false
  for(let n=0,a=i*.316;n<20;n++,a+=.23){
    const x=origin.x+Math.cos(a)*radius,z=origin.z+Math.sin(a)*radius
    if(!free(x,z,.4,m))continue
    Object.assign(p,{x,z,y:ground(m,x,z),inv:0})
    placed=true;break
  }
  assert.ok(placed,'start inside cover')
  if(role==='boss'){r.group=4;r.wave(4)}
  else if(role==='level'){r.group=1;r.wave(1)}
  else{
    r.group=2;r.site=1
    let j=0
    for(const k of (role==='pack'?['hound','hound','guard','guard','wing','ray']:[role])){
      r.spawn(k,false,{x:origin.x+2*Math.cos(j*1.4),z:origin.z+2*Math.sin(j++*1.4)})
    }
  }
  r.events=[]
  let time=0,hits=0,first=30,metres=0,attacks=0
  for(let t=0;t<30*60&&p.hp;t++){
    const error=(dist(p,origin)-radius)/radius,x=p.x,z=p.z
    const cmd={yaw:angle(p,origin),r:i%2?1:-1,f:clamp(error*3.8,-.86,.86),gun:p.gun}
    r.step(new Map([[p.id,cmd]]))
    time+=DT;metres+=Math.hypot(p.x-x,p.z-z)
    for(const e of r.events){
      if(e.type==='hurt'){first=Math.min(first,time);hits++}
      if(e.type==='wind')attacks++
    }
    r.events=[]
  }
  return {hits,attacks,time,first,speed:metres/time,down:!p.hp}
}

const hard=process.argv.includes('--hard')
const roles=process.argv.includes('--full')?['hound','guard','wing','ray','pack','boss','level']:['boss']
const rings={near:[7.3,.89],middle:[11.5,1.8],far:[18.4,1.35]}
const seeds=Number(process.env.SEEDS||20),results=[]
for(const role of roles)for(const [ring,[start,step]] of Object.entries(rings))for(const m of maps){
  const data=Array.from({length:seeds},(_,i)=>trial(role,m.index,i,start+(i%4)*step,hard))
  const mean=k=>+(data.reduce((n,e)=>n+e[k],0)/seeds).toFixed(2)
  results.push({arena:role==='boss'?guardians[m.index].name:m.name,role,ring,seeds,
    down:data.filter(q=>q.down).length,firstHit:mean('first'),seconds:mean('time'),
    hits:mean('hits'),windups:mean('attacks'),speed:mean('speed')})
}
console.table(results)
