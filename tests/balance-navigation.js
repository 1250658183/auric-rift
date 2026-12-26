// node tests/balance-navigation.js [file label]
// Drive the pathfinder to the actual destination even when AI would already
// have attacked. Includes the titan on every layout as a body-clearance test.
import {mkdirSync,writeFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import {maps,ground} from '../shared/maps.js'
import {beasts,DT,dist,free,HZ,line,point,RADIUS,slide} from '../shared/rules.js'
import {waypoint} from '../server/nav.js'
import {guardians} from '../shared/guardians.js'

const out='/private/tmp/auric-balance'
mkdirSync(out,{recursive:true})
const label=process.argv[2]||'current'
if(!/^[a-z0-9-]+$/.test(label))throw Error('invalid file label')
function positions(map){
  const space=RADIUS+.025,holds=[]
  for(const sx of [-1,1])for(const sz of [-1,1]){
    holds.push({name:'rim',x:sx*(map.w-space),y:0,z:sz*(map.d-space)})
  }
  for(const b of map.blocks.slice(0,4)){
    const sign=Math.sign(b.z)
    holds.push({name:'pier',x:b.x,y:0,z:b.z+sign*(b.d+space)})
    holds.push({name:'corner',x:b.x+Math.sign(b.x)*(b.w+space),y:0,z:b.z+sign*(b.d+space)})
  }
  for(const t of map.trails){
    const side=t.high?'ridge':'gully'
    for(const i of [2,5,7]){
      const [x,z]=t.path[i]
      holds.push({name:side+' path '+i,x,z})
    }
    holds.push({name:side+' pier',x:t.gate[1].x+t.side*(t.gate[1].w+space),z:t.bell.z})
    holds.push({name:side+' bell',x:t.bell.x,z:t.bell.z})
    holds.push({name:side+' rim',x:t.side*(map.w-space),z:t.z})
  }
  for(const road of map.pass.routes){
    for(const [i,[x,z]] of road.path.slice(1,-1).entries()){
      holds.push({name:road.name+' approach '+i,x,z})
    }
    for(const pillar of [...road.gate,road.mast])
      holds.push({name:road.name+' cover',x:pillar.x,z:pillar.z+pillar.d+space})
  }
  return holds.filter(p=>free(p.x,p.z,RADIUS,map)).map(p=>({...p,y:ground(map,p.x,p.z)}))
}
function follow(map,kind,spawn,hold){
  const {r,speed,h}=kind==='titan'?guardians[map.index]:beasts[kind]
  const body={...map.spawns[spawn]}
  let dest=null,elapsed=0
  const limit=(dist(body,hold)*1.7+18)/speed
  for(let t=0;t<limit*HZ;t++){
    const d=dist(body,hold)
    if(d<r+.27&&line({...body,y:ground(map,body.x,body.z)+.7*h},point(hold,1.03),map))return null
    if(!dest||elapsed<=0||dist(body,dest)<.37){
      dest=waypoint(body,hold,map,r);elapsed=14
    }
    elapsed--
    const step=Math.min(1,speed*DT/Math.max(.001,dist(body,dest)))
    slide(body,map,(dest.x-body.x)*step,(dest.z-body.z)*step,r,-1)
    body.y=ground(map,body.x,body.z)
    if(!Number.isFinite(body.x+body.z))throw Error('invalid waypoint')
  }
  return {spawn,hold,body,dest,distance:dist(body,hold)}
}
const queries=[]
for(const map of maps)for(const {r} of Object.values(beasts)){
  const holds=positions(map)
  map.spawns.forEach((p,i)=>queries.push([{...p,y:0},holds[i%holds.length],map,r]))
}
function batch(){
  let check=0
  const start=performance.now()
  for(const q of queries)check+=waypoint(...q).x
  if(!Number.isFinite(check))throw Error('invalid benchmark')
  return (performance.now()-start)*1000/queries.length
}
const coldUs=batch()
for(let i=0;i<8;i++)batch()
const samples=Array.from({length:25},batch).sort((a,b)=>a-b)
const benchmark={batch:queries.length,coldUs,medianUs:samples[12],p95Us:samples[23]}
console.log(benchmark)
const matrix=[]
const kinds=process.env.KINDS?.split(',')||Object.keys(beasts)
if(!kinds.every(k=>Object.hasOwn(beasts,k)))throw Error('Unknown monster')
for(const [zone,map] of maps.entries())for(const kind of kinds){
  const misses=[],holds=positions(map)
  const starts=map.spawns.map((s,i)=>i).filter(i=>process.env.FULL||i%13===0)
  for(const hold of holds)for(const spawn of starts){
    const failure=follow(map,kind,spawn,hold)
    if(failure)misses.push(failure)
  }
  matrix.push({zone,kind,total:holds.length*starts.length,misses})
}
console.table(matrix.map(({zone,kind,total,misses})=>({zone,kind,total,fail:misses.length})))
writeFileSync(out+'/navigation-'+label+'.json',JSON.stringify({benchmark,matrix},null,2)+'\n')
if(matrix.some(m=>m.misses.length))process.exitCode=1
