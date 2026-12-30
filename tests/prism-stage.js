import {weaponBench} from './weapon-bench.js'
import {Run} from '../server/run.js'
import {mirrors} from '../server/prism.js'
import {ground} from '../shared/terrain.js'
import {dist,EYE,angle,point} from '../shared/rules.js'
import {shoot} from '../server/arsenal.js'
import {stepThreats} from '../server/fields.js'

export function stage(n=1,hard=false,hero=0,seed=601){
  const r=new Run('LENS',n===1,seed)
  for(let i=0;i<n;i++)r.join('Scout'+i,(hero+i)%3)
  r.start(hard);weaponBench(r);r.act=3;r.begin()
  const site=r.map.points[4]
  function place(p,x,z){
    Object.assign(p,{x,z,y:ground(r.map,x,z),vx:0,vz:0,inv:0,yaw:0,pitch:0})
  }
  r.players.forEach((p,i)=>place(p,site.x+(i-(n-1)*.5)*3.6,site.z+13))
  r.group=4;r.wave(4)
  const b=r.enemies[0],p=r.players[0]
  r.queue=[];r.events=[];r.bossStage=2
  Object.assign(b,{eclipseUsed:true,cool:.7,pattern:4,phase:'move',hp:Math.round(b.max*.39)})
  function setup(){
    r.bossStage=3;b.hp=Math.round(b.max*.33)
    return mirrors(r,b)
  }
  function fire(who,mark,gun){
    const o=point(who,EYE)
    Object.assign(who,{gun,yaw:angle(o,mark),pitch:Math.atan2(mark.y-o.y,dist(o,mark)),ads:true})
    who.shots++
    shoot(r,who,{n:who.shots})
  }
  function next(){
    for(const p of r.players)p.inv=Math.max(0,p.inv-1/60)
    r.t++;r.time+=1/60
    stepThreats(r)
  }
  return {r,b,p,site,place,setup,fire,next}
}
