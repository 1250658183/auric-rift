import {coreForks} from '../shared/core-forks.js'
import {aim,line,point,tip,wall} from '../shared/rules.js'
import {cast,target,weak} from '../shared/target.js'
import {canHit,center,delta,distance,dot,near} from './weapon-geometry.js'
import {impulse} from './weapon-actions.js'

// Ownership comes from the server's equipped catalogue entry, never from a
// command, grip model or slot. A foreign or stale selection does nothing.
export function coreBranch(p,g){
  const id=p.forks?.[g.id]
  if(id&&coreForks[g.id]?.some(q=>q.id===id))return id
}

// Preserve ray zero for bells, outposts and the primary tracer. The legacy
// renderer samples odd pellet indices, so both outside rays live there.
const curtain=[0,-5,-4,5,4,-3,-2,3,2,1,-1]
export const curtainAim=(p,i)=>aim(p.yaw+curtain[i]*.056,p.pitch)

// This is intentionally separate from the legacy focus inscription. The
// same player may change item, room, target or shot sequence between rounds.
const cadence=new WeakMap()
function rifle(room,p,g,branch,e,h,o){
  const last=cadence.get(p),relay=branch==='relay',item=p.gear?.[p.gun]
  cadence.delete(p)
  if(!e||!line(o,center(e),room.map))return
  const age=last?room.time-last.time:Infinity
  const linked=last&&last.branch===branch&&last.item===item&&last.kit===p.kit&&
    last.serial+1===p.shots&&age>=0&&(relay?age<=.7+1e-8:age<1-1e-8)&&
    room.enemies.includes(last.foe)
  const count=!relay&&linked&&last.foe===e?last.count+1:1
  if(count<3)cadence.set(p,{branch,item,kit:p.kit,serial:p.shots,time:room.time,foe:e,count})
  if(relay){
    if(!linked||last.foe===e||!canHit(last.foe))return
    const pos=center(e),to=center(last.foe)
    if(distance(pos,to)<=8&&line(pos,to,room.map)&&line(o,to,room.map))
      return {pos,to,foe:last.foe,raw:g.dmg*.58}
  }else if(count===3&&h.critical){
    const pos=weak(e)
    if(line(o,pos,room.map))return {pos,foe:e,raw:g.dmg*.92,shield:4}
  }
}

// A ledge top, open sky, ground slope or range cap is not a backstop.
// Confirm the current body on the reflected path as well as the rewound hit.
function backstop(room,p,g,o,e){
  const d=aim(p.yaw,p.pitch),stop=wall(o,d,room.map),to=center(e)
  const gap=stop-dot(delta(o,to),d)
  if(gap<=0||gap>4||stop>g.primaryParams.range)return
  const q=tip(o,d,stop),pos=tip(o,d,stop-.025),eps=.0001
  const face=room.map.blocks.some(b=>{
    const x=Math.abs(q.x-b.x)-b.w,z=Math.abs(q.z-b.z)-b.d
    return q.y<(b.top??b.h)-eps&&x<=eps&&z<=eps&&(Math.abs(x)<eps||Math.abs(z)<eps)
  })
  if(face&&line(pos,to,room.map)&&cast(o,d,room.map,[target(e)]).id===e.id)
    return {pos,to,foe:e,raw:g.dmg*.64}
}

// Capture the original impact before proc damage, recoil or an outpost wake
// can change eligibility. Forks can never add a second direct activation.
export function planCore(room,p,g,branch,hits,o,blocked){
  const [e,h]=hits.entries().next().value??[]
  if(g.id===0)return rifle(room,p,g,branch,canHit(e)?e:null,h,o)
  if(!e||e.post)return
  if(branch==='broadside'){
    if(p.ads)return
    // Draw across the actual impacted rank only when there is no divider.
    const right=aim(p.yaw+Math.PI/2)
    let left=e,last=e,lo=Infinity,hi=-Infinity
    for(const enemy of hits.keys()){
      const offset=dot(right,enemy)
      if(offset<lo){lo=offset;left=enemy}
      if(offset>hi){hi=offset;last=enemy}
    }
    const pos=center(left),to=center(last)
    return left!==last&&line(pos,to,room.map)?{pos,to}:{pos}
  }
  if(branch==='vortex'){
    if(!p.ads)return
    for(const [foe,hit] of hits){
      if(hit.count>=6&&canHit(foe)&&line(o,center(foe),room.map))return {pos:center(foe),anchor:foe}
    }
    return
  }
  if(blocked||hits.size!==1||!line(o,center(e),room.map))return
  if(branch==='backstop')return backstop(room,p,g,o,e)
  if(!h.critical)return
  const pos=weak(e)
  if(!line(o,pos,room.map))return
  const other=near(room,pos,6,room.enemies.length,new Set([e.id])).find(t=>line(o,t.pos,room.map))
  if(other)return {pos,to:other.pos,foe:other.e,raw:g.dmg*.63}
}

export function resolveCore(room,p,branch,plan,spec,harm,restore){
  const {pos,to,foe,raw,anchor,shield}=plan
  const {weapon,element,slot,activation,kit,gearScale}=spec
  if(anchor){
    // Stop at the shoulder instead of stacking capsules in the anchor's
    // centre. Existing swept movement handles cover and protected phases.
    for(const e of room.enemies){
      if(e===anchor||!canHit(e)||e.elite||e.kind==='titan'||e.kind==='hawk'||distance(pos,center(e))>5)continue
      const step=Math.min(2.4,Math.hypot(e.x-pos.x,e.z-pos.z)-1.2)
      if(step>0)impulse(room,e,pos,-step)
    }
  }
  if(shield)restore(p,0,shield)
  if(foe&&canHit(foe)){
    // Scale with the gun, but never roll a second lucky hit, emit a second
    // inscription, advance the series or open another legendary proc.
    harm(room,p,foe,raw,false,'arc',{weapon,element,slot,activation,kit,gearScale,origin:pos,derivative:true})
  }else if(foe&&!shield)return
  room.event('fork',{by:p.id,weapon,branch,pos:point(pos),...(to?{to:point(to)}:{})})
}
