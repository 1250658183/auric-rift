// node tests/bazaar-sightlines.js [x z]    (world metres, JSON to stdout)
// Move exactly one screen in memory. Freeze both director openings before
// moving it: replanning the enemy positions would change a second variable.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {formationWind} from '../server/formations.js'
import {maps,ground} from '../shared/maps.js'
import {angle,arcPoint,dist,EYE,free,line,moves,point,RADIUS,rescueTarget} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {exposedToFormation} from '../shared/factions.js'

const args=process.argv.slice(2).map(Number)
assert.ok(!args.length||args.length===2&&args.every(Number.isFinite),'expected [x z]')
const [x=-18.4,z=81.25]=args
const map=maps[0],site=map.points[map.bazaar.site],{routes,doors}=map.bazaar
const rampart=m=>m.blocks.find(b=>b.part==='rampart')
const original={...rampart(map)},candidate=structuredClone(map),wall=rampart(candidate)
assert.ok(candidate.bazaar.blocks.includes(wall))
const base=ground(candidate,x,z)
Object.assign(wall,{x,z,base,top:base+wall.h})
const xyz=p=>[p.x,p.y,p.z].map(x=>+x.toFixed(3))
const at=(x,z)=>({x,y:ground(map,x,z),z})
const entries=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,fn(v,k)]))

// Interpolate by distance travelled, including the diagonal to the shop.
function samples(route,step){
  const path=[route[0]]
  let offset=step
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],d=dist(a,b)
    for(;offset<d;offset+=step)path.push(at(a.x+(b.x-a.x)*offset/d,a.z+(b.z-a.z)*offset/d))
    offset-=d
  }
  path.push(route.at(-1))
  return path
}

// Synthetic site activation, real solo director and warning-phase positions.
// Only the named pairs are probes. They come from separate encounters.
function opening(seed,entry){
  const r=new Run('SIGHT',true,seed),p=r.join('probe',0)
  r.start();r.enemies=[];r.queue=[];r.visited=1;r.depart();r.patrol=true
  Object.assign(p,entry,{inv:0,yaw:angle(entry,site)})
  for(let tick=0;tick<90;tick++){
    r.step(new Map())
    const pair=r.enemies.filter(e=>e.market)
    if(pair.length===2){
      assert.ok(pair.every(e=>e.phase==='spawn'))
      return Object.fromEntries(pair.map(e=>[e.role,e]))
    }
  }
  assert.fail('market pair missing for seed '+seed+' at '+xyz(entry))
}

const step=.25,metres=8,minGain=2
const probes=entries(routes,route=>{
  const path=samples(route,step),i=path.findIndex(p=>dist(p,site)<18.5)
  assert.ok(i>=0&&i+metres/step<path.length)
  const actors={...opening(42,path[i]),...opening(43,path[i])}
  for(const key of ['jackal','sapper','banner','kestrel'])assert.ok(actors[key],key)
  return {path:path.slice(i,i+1+metres/step),actors}
})

// Use the server's actual rush endpoint (including body clearance) and
// height/cover test, with a stationary target and no supporting attacks.
function rush(m,e,p){
  const room={map:m,zone:0,site:1,group:1,enemies:[],danger:[],uid:()=>1}
  formationWind(room,{...e,action:e.role,phase:'wind',duration:moves[e.role].wind},p)
  return exposedToFormation(room.danger[0],p,m)
}

function exposure(m,{path,actors:{jackal,kestrel,banner,sapper}}){
  const eye=e=>point(e,torsoHeight(e))
  const seen=(e,p)=>dist(e,p)<enemyRoles[e.role].range&&line(eye(e),point(p,1.13),m)
  const checks=path.map(p=>({
    sapperSight:line(eye(sapper),point(p,1.13),m),
    flag:line(point(p,EYE),eye(banner),m),
    charge:seen(jackal,p)&&rush(m,jackal,p),
    archer:seen(kestrel,p)
  }))
  const first=entries(checks[0],(_,key)=>{
    const i=checks.findIndex(q=>q[key])
    return i<0?null:i*step
  })
  const openSamples=entries(checks[0],(_,key)=>checks.filter(q=>q[key]).length)
  // Count only intervals with both endpoints clear. Comparing two seeds
  // measures geometry, not which actor would fire first in a live match.
  const clear=checks.slice(0,first.archer===null?checks.length:first.archer/step)
  let span=0,best=0
  for(let i=1;i<clear.length;i++){
    span=clear[i-1].charge&&clear[i].charge?span+step:0
    best=Math.max(best,span)
  }
  return {...first,chargeBeforeArcher:best,openSamples}
}

const paths={...routes,side:[at(-33,68),doors.side,at(-21,68)]}
function measure(m){
  const b=rampart(m),issues=[]
  if(b.x-b.w<-41||b.x+b.w>-6||b.z-b.d<59||b.z+b.d>98)issues.push('超出集市样区')
  for(const q of m.blocks)if(q!==b&&Math.abs(b.x-q.x)<=b.w+q.w&&Math.abs(b.z-q.z)<=b.d+q.d)
    issues.push('贴合或重叠 '+(q.part||[q.x,q.z]))
  const pad=m.pads[0],goal=m.pads[pad.to-1]
  for(let i=0;i<=pad.ticks*2;i++){
    const p=arcPoint(pad,goal,i/(pad.ticks*2))
    if(Math.abs(p.x-b.x)<b.w+2.45&&Math.abs(p.z-b.z)<b.d+2.45&&p.y+EYE-b.top<=.82){
      issues.push('侵入风跃净空');break
    }
  }
  const blocked=m.spawns.filter(p=>!free(p.x,p.z,2.1,m))
  for(const p of blocked)issues.push('出生点净空不足 '+xyz(p))
  const lanes=entries(paths,(route,name)=>{
    const path=samples(route,.05)
    const blocked=path.find(p=>!free(p.x,p.z,1.8,m))
    if(blocked)issues.push(name+' 路径 1.8m 余量不足 '+xyz(blocked))
    let ok=0,total=0
    for(let i=0;i+50<path.length;i+=5){
      const a={...path[i],id:1,hp:100},b={...path[i+50],id:2,hp:0,online:true}
      total++
      if(free(a.x,a.z,RADIUS,m)&&free(b.x,b.z,RADIUS,m)&&rescueTarget(a,[a,b],m)===b)ok++
    }
    if(ok<total)issues.push(name+' 救援点受阻')
    return {pass:!blocked,rescue:[ok,total]}
  })
  const firstMetres=entries(probes,(probe,name)=>{
    for(const e of Object.values(probe.actors))if(!free(e.x,e.z,.86,m,e.base))
      issues.push(name+' 预警站位受阻 '+e.role+' '+xyz(e))
    return exposure(m,probe)
  })
  return {rampart:[b.x,b.z],spawns:[m.spawns.length-blocked.length,m.spawns.length],lanes,firstMetres,issues}
}

const A=measure(map),B=measure(candidate)
assert.deepEqual(rampart(map),original)
assert.deepEqual(A.issues,[],'baseline geometry failed')
const gain=B.firstMetres.street.chargeBeforeArcher-A.firstMetres.street.chargeBeforeArcher
const reasons=[...B.issues]
if(gain<minGain)reasons.push('主街弩鹞见敌前的连续冲锋窗口增量不足 '+minGain+'m')
if((B.firstMetres.slope.flag??Infinity)>(A.firstMetres.slope.flag??Infinity))reasons.push('侧坡看见旗将推迟')
console.log(JSON.stringify({
  basis:'独立单人开局 42 豺蝎 / 43 旗弩。距各路激活点前进米数，null 为窗口内未见。只测静态几何，不代表实战先后。',
  step,metres,minGain,samplesPerRoute:metres/step+1,positions:entries(probes,p=>({entry:xyz(p.path[0]),...entries(p.actors,xyz)})),
  A,B,gain,verdict:reasons.length?'拒绝候选，保留原位':'仅建议后续试玩',reasons
},null,2))
