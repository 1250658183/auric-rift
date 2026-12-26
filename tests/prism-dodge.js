// Physics audit of the first locked cut. Ignore enemies' attacks but keep
// each pillar, surface height, the other players' lanes and actual inertia.
// Compare walking 350 ms after lock with spending a single dash.
import assert from 'node:assert/strict'
import {stage} from './prism-stage.js'
import {rng} from '../server/run.js'
import {free,EYE,point,RADIUS,motor,DT,dist,angle} from '../shared/rules.js'
import {clearLens,target} from '../shared/target.js'
import {inCut,cutLeft} from '../shared/prism.js'

const count=Number(process.env.SAMPLES)||144
const delay=Number(process.env.DELAY||350)
const random=rng(140521)
const fresh=()=>({tested:0,missing:0,obscured:0,crossed:0,walk:0,dash:0,inv:0,trapped:0})
function trial(p,h,map,remaining,dash){
  // Each direction represents one of the eight movement keys or chords
  // while facing the mirror. The delayed input does not change aim.
  const left=Math.ceil(remaining/DT-1e-8)-Math.ceil(delay/1000/DT)
  if(left<1)return false
  for(const key of [2,-2,1,-1,3,-3,0,4]){
    const a=key*Math.PI/4
    const q={...p,ammo:p.ammo.slice()}
    const move={yaw:p.yaw,r:Math.sin(a),f:Math.cos(a)}
    for(let i=0;i<left;i++){
      move.dash=dash==='timed'?i===Math.max(0,left-8):!!dash&&!i
      motor(q,move,map)
    }
    if(!h.some(m=>inCut(m,q,map)))return 'clear'
    if(q.inv)return 'inv'
  }
  return false
}
let sum=0
for(const hard of [false,true])for(const size of [1,2,3,4]){
  const stats=fresh()
  for(let k=0;k<count;k++){
    const {r,b,place,setup}=stage(size,hard,k%3)
    const t=r.enemies.filter(e=>e.hp).map(target)
    const base=random()*Math.PI*2,rad=6+random()*12
    for(const p of r.players){
      for(let j=0;j<80;j++){
        const a=random()*Math.PI*2
        const spread=k%4===0?.8:k%4===1?2.4:k%4===2?5.8:19
        const d=spread*random()
        const x=b.x+Math.cos(base)*rad+Math.cos(a)*d
        const z=b.z+Math.sin(base)*rad+Math.sin(a)*d
        if(!free(x,z,RADIUS,r.map,b.y)||dist({x,z},b)<2.05)continue
        place(p,x,z)
        break
      }
    }
    const lenses=setup()
    for(const h of lenses){
      // Advance as many whole simulation ticks as the first wind-up.
      while(cutLeft(h)>h.wait+1e-8)h.life-=DT
      h.locked=true
    }
    for(const p of r.players){
      stats.tested++;sum++
      const h=lenses.find(q=>q.to===p.id)
      if(!h){stats.missing++;continue}
      if(!clearLens(point(p,EYE),h,r.map,t,lenses))stats.obscured++
      assert.ok(inCut(h,p,r.map))
      if(lenses.filter(m=>inCut(m,p,r.map)).length>1)stats.crossed++
      p.yaw=angle(p,h)
      if(trial(p,lenses,r.map,cutLeft(h),false))stats.walk++
      else{
        const ok=trial(p,lenses,r.map,cutLeft(h),true)
        if(ok==='clear')stats.dash++
        else if(ok==='inv'||trial(p,lenses,r.map,cutLeft(h),'timed'))stats.inv++
        else stats.trapped++
      }
    }
  }
  console.log(hard?'hard':'normal',size,JSON.stringify(stats))
  assert.equal(stats.missing+stats.obscured,0)
  if(delay<=350)assert.equal(stats.trapped,0)
}
console.log('Checked',sum,'positions at',delay,'ms')
