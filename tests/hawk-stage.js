import {weaponBench} from './weapon-bench.js'
import {Run} from '../server/run.js'
import {angle,dist,EYE,IDLE} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {ground} from '../shared/terrain.js'

export function approach(zone=1,side=1,hard=false,hero=0,seed=4013){
  const room=new Run('SKY',true,seed)
  const p=room.join('Scout',hero)
  room.start(hard);weaponBench(room)
  room.act=zone;room.begin()
  const m=room.map
  p.x=0;p.z=m.d-11;p.y=ground(m,p.x,p.z);p.inv=0
  room.enemies=[];room.queue=[];room.total=1;room.events=[]
  const b=room.spawn('hawk',false,{x:1.2*side,z:p.z-17.75})
  Object.assign(b,{progress:.49,cool:.47,side:-side})
  const strikes=new Map(),hits=[],damage=[],impacts=[],path=[]
  function run(response=()=>({}),end=213){
    for(let i=0;i<end;i++){
      const w=weak(b)
      const c={...IDLE,n:i+1,yaw:angle(p,w),pitch:Math.atan2(w.y-p.y-EYE,dist(p,w)),...response(i,p,b,room)}
      room.step(new Map([[p.id,c]]))
      const found=room.danger.filter(h=>h.type==='feather')
      for(const h of found)if(!strikes.has(h.id))strikes.set(h.id,{...h,at:i})
      for(const e of room.events){
        if(e.type==='hit')hits.push({...e,i})
        if(e.type==='hurt')damage.push({...e,i})
        if(e.type==='ember')impacts.push({...e,i})
      }
      path.push({x:b.x,y:b.y,z:b.z,base:b.base,phase:b.phase,px:p.x,pz:p.z})
      room.events=[]
    }
    return {strikes:[...strikes.values()],impacts,hits,damage,path}
  }
  return {room,b,p,run}
}
