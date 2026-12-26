// Standalone diagnostics.  Run with node tests/balance-probes.js.
import {mkdirSync,writeFileSync} from 'node:fs'
import {Run} from '../server/run.js'
import {stepEnemy} from '../server/ai.js'
import {maps,ground} from '../shared/maps.js'
import {beasts} from '../shared/rules.js'
import {DT,HZ,dist,RADIUS,free} from '../shared/rules.js'

const out='/private/tmp/auric-balance'
mkdirSync(out,{recursive:true})

// The teammate is within 2 m in unobstructed spawn. Only vary when they press E.
function rescue(delay){
  const room=new Run('RESCUE',false,9027)
  const q=room.join('down',0),p=room.join('helper',1)
  room.start()
  room.queue=[];room.enemies=[];room.next=1e8
  room.revives=0;q.inv=0
  room.hurt(q,500,p)
  const input=new Map([[p.id,{f:0,r:0,use:true}]])
  const idle=new Map()
  let progress=0
  for(let i=0;i<(delay+2)*HZ&&!q.hp;i++){
    room.step(i>=delay*HZ?input:idle)
    progress=Math.max(progress,q.revive)
  }
  return {delay,hp:q.hp,saves:p.saves,progress:+progress.toFixed(2),timer:+q.down.toFixed(2),phase:room.phase}
}

// Isolate AI by removing other actors. A stationary, unarmed target holds a
// reachable position while each ordinary enemy pursues from each normal spawn.
// Clock stops at first attack wind-up. No attack != confirmed navigation fault.
function walk(zone,kind,spawn,hold){
  const room=new Run('WALK',true,2030+spawn)
  const p=room.join('target',0)
  room.start();room.zone=zone
  Object.assign(p,hold)
  room.spawn(kind,false,room.map.spawns[spawn])
  const e=room.enemies[0],initial=dist(e,p)
  let last={x:e.x,z:e.z},furthest=0
  const end=Math.ceil(HZ*(initial*1.72/beasts[kind].speed+10))
  for(let i=0;i<end;i++){
    room.time+=DT;room.t++
    stepEnemy(e,room)
    if(e.phase==='wind')return null
    if(i===end-4*HZ)last={x:e.x,z:e.z}
    if(i>=end-4*HZ)furthest=Math.max(furthest,dist(last,e))
  }
  const round=v=>+v.toFixed(2)
  return {zone,kind,spawn,hold,initial:round(initial),final:round(dist(e,p)),last4sRadius:round(furthest),
    x:round(e.x),z:round(e.z),path:e.path&&{x:round(e.path.x),z:round(e.path.z)}}
}
const rescues=[2,11,13].map(rescue)
console.table(rescues)
const cases=[]
const full=process.argv.includes('--full')
const kinds=process.env.KINDS?.split(',')||(full?Object.keys(beasts):['guard','hound','wing','ray','hawk'])
if(!kinds.every(k=>Object.hasOwn(beasts,k)))throw Error('Unknown monster')
for(const [zone,map] of maps.entries()){
  const low=map.blocks.find(b=>b.h<1.3)
  const holds={
    start:{x:0,z:map.d-4,y:0},
    center:{...map.points[2]},
    side:{x:-map.w+2,z:1,y:0},
    pier:{x:map.blocks[0].x,z:map.blocks[0].z+map.blocks[0].d+RADIUS+.025,y:0},
    ledge:{x:low.x,z:low.z,y:low.top}
  }
  if(full){
    const offset=RADIUS+.025
    for(const t of map.trails){
      const side=t.high?'ridge':'gully'
      holds[side]={x:t.x,z:t.z}
      holds[side+' bell']={x:t.bell.x,z:t.bell.z}
      holds[side+' pier']={x:t.gate[1].x+t.side*(t.gate[1].w+offset),z:t.bell.z}
      holds[side+' rim']={x:t.side*(map.w-offset),z:t.z}
      for(const i of [2,7]){
        const [x,z]=t.path[i]
        holds[side+' fork '+i]={x,z}
      }
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      holds['rim '+sx+' '+sz]={x:sx*(map.w-offset),z:sz*(map.d-offset),y:0}
    }
    for(const [i,b] of map.blocks.slice(0,4).entries()){
      holds['corner '+i]={x:b.x+Math.sign(b.x)*(b.w+offset),z:b.z+Math.sign(b.z)*(b.d+offset),y:0}
      holds['side '+i]={x:b.x+Math.sign(b.x)*(b.w+offset),z:b.z,y:0}
    }
  }
  for(const [name,hold] of Object.entries(holds)){
    if(name!=='ledge')hold.y=ground(map,hold.x,hold.z)
    if(!free(hold.x,hold.z,RADIUS,map,hold.y))throw Error('invalid hold '+zone+' '+name)
    const misses=[]
    const starts=map.spawns.map((s,i)=>i).filter(i=>full||i%7===0||dist(hold,map.spawns[i])<28)
    for(const kind of kinds)for(const spawn of starts){
      const miss=walk(zone,kind,spawn,hold)
      if(miss)misses.push(miss)
    }
    cases.push({zone,name,total:starts.length*kinds.length,misses})
  }
}
console.table(cases.map(({zone,name,total,misses})=>({zone,name,total,noAttack:misses.length,
  stationary:misses.filter(m=>m.last4sRadius<.4).length})))
writeFileSync(out+(full?'/probes-full.json':'/probes.json'),JSON.stringify({rescues,cases},null,2)+'\n')
if(rescues.some(r=>!r.hp||r.saves!==1)||cases.some(c=>c.misses.length))process.exitCode=1
