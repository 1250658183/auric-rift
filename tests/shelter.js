// Traverse the final arena with the slowest unmodified hero. Include wind-up
// reaction time and two-way transit in the budget. Any real cover suffices.
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {shadows,covered} from '../shared/eclipse.js'
import {ground} from '../shared/maps.js'
import {free,angle,dist,motor,moves} from '../shared/rules.js'
import {moveRate} from '../shared/guardians.js'
import {waypoint} from '../server/nav.js'
const r=new Run('SUN',true,24),p=r.join('P',1)
r.start(true);r.act=3;r.begin()
const m=r.map,center=m.points[4]
function reach(p,b,q,dash){
  p={...p}
  let to
  for(let j=0;j<330;j++){
    if(j%8===0||dist(p,to)<.38)to=waypoint(p,q,m,.43)
    const d=dist(p,to)
    motor(p,{f:1,r:0,yaw:angle(p,to),dash:dash&&!p.dash&&d>6},m)
    if(j%3===0&&covered(m,b,p))return (j+1)/60
  }
  return 99
}
for(const dash of [true,false]){
  const cases=[]
  for (const [dx,dz] of [[0,0],[5,6],[0,10],[9,-4],[-6,-12],[12,5],[-8,6],[4,5]]) {
    const x=center.x+dx,z=center.z+dz
    const b={x,z,y:ground(m,x,z)}
    const sites=shadows(m,b)
    for(let i=-30;i<=30;i+=3)for(let j=-24;j<=27;j+=3){
      const x=center.x+i,z=center.z+j
      const q={...p,x,z,y:ground(m,x,z)}
      if(!free(x,z,.47,m,q.y)||covered(m,b,q)||dist(b,q)>31)continue
      const nearest=sites.slice().sort((a,b)=>dist(a,q)-dist(b,q))[0]
      const secs=reach(q,b,nearest,dash)
      cases.push({x,z,dx,dz,secs})
    }
  }
  cases.sort((a,b)=>b.secs-a.secs)
  const budget=moves.eclipse.wind/moveRate(true,true)-.4
  const worst=cases[0],p95=cases[Math.round(.05*cases.length)].secs
  console.log({dash,n:cases.length,worst,p95,budget})
  assert.ok(cases.length>1500)
  assert.ok(worst.secs<=budget)
}
