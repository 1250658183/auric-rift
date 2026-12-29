import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {maps,ground} from '../shared/maps.js'
import {angle,dist,free,line,point,EYE} from '../shared/rules.js'
import {campMove,campSites,nearCamp,focusStation} from '../shared/camp.js'

for(const map of maps)test(map.name+' camps have clear approaches on both routes and after the guardian',()=>{
  const r=new Run('CAMP',true,0),rider=r.join('A',0)
  r.start()
  assert.deepEqual(campSites(rider,map),campSites(rider,map,1))
  for(const [site,origin] of map.points.entries()){
    const stations=campSites(rider,map,site)
    assert.deepEqual(stations.map(q=>q.kind),['blessing','peddler','smithy'])
    assert.equal(nearCamp(origin,stations,map),false)
    if(site===1||site===2){
      const next=map.points[3-site]
      assert.ok(dist(stations[0],next)<dist(origin,next)-3,'exit points toward the other route')
    }
    for(const q of stations){
      const label=origin.name+' '+q.kind
      assert.ok(dist(origin,q)>=8&&dist(origin,q)<=14,label)
      assert.ok(stations.every(t=>t===q||dist(t,q)>=3),label)
      assert.ok(map.pads.every(t=>dist(t,q)>=4),label)
      assert.equal(q.y,ground(map,q.x,q.z))
      assert.ok(free(q.x,q.z,1.25,map,q.y),label)
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8,h=ground(map,q.x+.85*Math.cos(a),q.z+.85*Math.sin(a))
        assert.ok(Math.abs(h-q.y)<.3,label)
      }
      assert.ok(line(point(origin,EYE),point(q,1),map),label)
      const p={...rider,...origin,yaw:angle(origin,q)}
      for(let i=0;i<150&&dist(p,q)>1.6;i++)campMove(p,{yaw:p.yaw,f:1},map)
      assert.ok(dist(p,q)<=1.6,label)
      assert.equal(nearCamp(p,stations,map),true)
      assert.equal(focusStation(p,stations,map),q)
    }
  }
})

test('opening a camp keeps player positions and publishes the same stations to a late arrival',()=>{
  for(const site of [1,2,4]){
    const r=new Run('CAMP',false,0),a=r.join('A',0),b=r.join('B',1)
    r.start()
    Object.assign(a,r.map.points[site],{yaw:2})
    Object.assign(b,r.map.points[0],{yaw:-1})
    r.site=site
    const pose=({x,y,z,yaw})=>[x,y,z,yaw],before=r.players.map(pose)
    r.forge(site===4)
    assert.deepEqual(r.players.map(pose),before)
    const stations=campSites(a,r.map,site)
    Object.assign(a,point(stations[0]))
    r.join('C',2)
    const seats=r.snapshot().players
    assert.equal(seats.length,3)
    for(const p of seats)assert.deepEqual(p.stations,stations)
  }
})

test('camp proximity ignores heading but respects range, elevation and walls',()=>{
  const map={w:20,d:20,blocks:[]},stations=[{x:0,z:0,y:0}],p={x:0,z:4,y:0,yaw:Math.PI}
  assert.equal(nearCamp(p,undefined,map),false)
  assert.equal(nearCamp(p,stations,map),true)
  assert.equal(focusStation(p,stations,map),undefined)
  assert.equal(nearCamp({...p,z:4.01},stations,map),false)
  assert.equal(nearCamp({...p,y:1.61},stations,map),false)
  p.yaw=0
  assert.equal(focusStation(p,stations,map),stations[0])
  map.blocks.push({x:0,z:2,w:1,d:.5,h:3})
  assert.equal(nearCamp(p,stations,map),false)
  assert.equal(focusStation(p,stations,map),undefined)
})
