import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {DT,angle,boons,IDLE,motor,place,point,dist,free,line,heroes,EYE} from '../shared/rules.js'

for(const m of maps){
  test(m.name+' has a sightline from the overlook and a sheltered approach underneath',()=>{
    assert.equal(m.trails.length,2)
    assert.deepEqual(m.trails.map(t=>t.site).sort(),[1,2])
    for(const t of m.trails){
      const centre=m.points[t.site]
      const sight=m.spawns.filter(v=>dist(v,centre)<24&&line(point(t,EYE),point(v,1.3),m))
      const height=t.y-ground(m,t.side*m.heart,t.z)
      if(t.high){
        assert.ok(sight.length>=4,t.name+' needs views over the outpost')
        assert.ok(height>4.5)
      }else{
        assert.ok(sight.length<2,t.name+' needs concealment')
        assert.ok(height< -3.8)
      }
    }
  })
  for(const t of m.trails)test(t.name+' connects back to the main map at both ends for each hero',()=>{
    const path=t.path.map(([x,z])=>({x,z,y:ground(m,x,z)}))
    for(const tip of [path[0],path.at(-1)])assert.ok(Math.abs(tip.x)<=m.heart-16)
    let length=0
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],span=dist(a,b),n=Math.ceil(span*10)
      length+=span
      for(let j=0;j<=n;j++){
        const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n
        assert.ok(free(x,z,1.8,m),t.name+' blocked at '+[x,z])
      }
    }
    assert.ok(length>155)
    for(const hero of heroes.keys())for(const route of [path,path.slice().reverse()]){
      const p={hero,gun:hero,mods:boons.map(()=>0)}
      place(p,m);Object.assign(p,route[0])
      let i=1
      for(let n=0;n*DT<31&&i<route.length;n++){
        const goal=route[i]
        motor(p,{...IDLE,yaw:angle(p,goal),f:1},m)
        assert.ok(!p.air,'a walk should not require jumping')
        assert.equal(p.flight,0)
        assert.ok(Math.abs(p.y-ground(m,p.x,p.z))<.002)
        if(dist(p,goal)<.33)i++
      }
      assert.equal(i,route.length)
    }
  })
}
