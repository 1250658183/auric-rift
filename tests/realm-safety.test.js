import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Ray,Triangle,Vector3} from 'three'
import {guardians} from '../shared/guardians.js'
import {weak} from '../shared/target.js'
import {maps,ground} from '../shared/maps.js'
import {angle,beasts,boons,dist,EYE,free,IDLE,line,motor,PAD_GRACE,PAD_RADIUS,place,point,RADIUS} from '../shared/rules.js'
import {expeditionRegions,nearbyExpedition} from '../shared/expedition.js'
import {openExpedition,expeditionState,useExpedition} from '../server/expedition.js'
import {landmark} from '../src/scenery/landmarks.js'

const xyz=p=>[p.x,p.y,p.z].map(n=>n.toFixed(2)).join(',')
const floor=(m,x,z)=>({x,y:ground(m,x,z),z})

// Bucket indexed faces in world metres. Bounds only cull candidates: test
// real triangles, including spans whose vertices are all outside a doorway.
function scenery(map){
  const grid=new Map(),key=(x,z)=>x+1024*z
  function cells({min,max},check){
    for(let x=Math.floor(min.x/2);x<=Math.floor(max.x/2);x++)
      for(let z=Math.floor(min.z/2);z<=Math.floor(max.z/2);z++)check(key(x,z))
  }
  const {shell,fine}=landmark(map)
  for(const [name,batch] of Object.entries({shell,fine})){
    const {coords,uv,triangles}=batch
    assert.ok(triangles.length>0&&triangles.length%3===0,name)
    const pos=new Float32Array(coords),vertex=i=>new Vector3().fromArray(pos,i*3)
    for(const [attr,values] of Object.entries({pos,uv,normals:batch.normals,tint:batch.tint})){
      const invalid=values.findIndex(v=>!Number.isFinite(v))
      assert.equal(invalid,-1,name+' non-finite '+attr+'['+invalid+']')
    }
    assert.ok(triangles.every(j=>Number.isInteger(j)&&j>=0&&j<pos.length/3),name)
    for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
      const tri=new Triangle(vertex(a),vertex(b),vertex(c))
      // Worst-case displacement of each axis in scenery/materials.js.
      const wind=Math.max(...[a,b,c].map(j=>Math.abs(uv[4*j+3])))
      const gust=new Vector3(.49,.11,.38).multiplyScalar(wind)
      const box=new Box3().setFromPoints([tri.a,tri.b,tri.c]).expandByVector(gust)
      const face={tri,box,gust,name,i:i/3}
      cells(box,k=>{
        if(!grid.has(k))grid.set(k,[])
        grid.get(k).push(face)
      })
    }
  }
  const body=new Box3(),expanded=new Box3(),ray=new Ray(),hit=new Vector3()
  function volume(label,p,q,r,lo,hi){
    body.min.set(Math.min(p.x,q.x)-r,Math.min(p.y,q.y)+lo,Math.min(p.z,q.z)-r)
    body.max.set(Math.max(p.x,q.x)+r,Math.max(p.y,q.y)+hi,Math.max(p.z,q.z)+r)
    cells(body,k=>{
      for(const {box,tri,gust,name,i} of grid.get(k)??[]){
        if(body.intersectsBox(box)&&expanded.copy(body).expandByVector(gust).intersectsTriangle(tri))
          assert.fail(label+' at '+xyz(p)+' intersects '+name+' #'+i+' near '+xyz(tri.a))
      }
    })
  }
  function first(a,b,low=false){
    ray.origin.copy(a)
    let length=ray.direction.subVectors(b,a).length(),obstacle
    assert.ok(Number.isFinite(length)&&length>0)
    ray.direction.normalize()
    body.setFromPoints([a,b])
    cells(body,k=>{
      for(const {box,tri,name,i} of grid.get(k)??[]){
        if((low&&name==='fine')||!body.intersectsBox(box))continue
        if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))continue
        const d=hit.distanceTo(ray.origin)
        if(d<length){
          length=d
          obstacle={d,name,i,hit:hit.clone()}
        }
      }
    })
    return obstacle
  }
  function visible(label,a,b){
    const f=first(a,b)
    if(f)assert.fail(label+' '+xyz(a)+' → '+xyz(b)+' blocked by '+f.name+' #'+f.i+' at '+xyz(f.hit))
  }
  return {volume,visible,first}
}

function walk(map,route,side,check){
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],d=dist(a,b),n=Math.ceil(d*5)
    assert.ok(d>0)
    let prev
    for(let j=0;j<=n;j++){
      const p=floor(map,a.x+(b.x-a.x)*j/n+(b.z-a.z)*side/d,a.z+(b.z-a.z)*j/n-(b.x-a.x)*side/d)
      check(prev??p,p)
      prev=p
    }
  }
}

for(const map of maps.slice(1,4))test(map.name+' · rendered clearance',async t=>{
  const {volume,visible,first}=scenery(map)
  const {routes}=map.district
  assert.equal(Object.keys(routes).length,3)
  for(const [name,route] of Object.entries(routes))await t.test(name+' keeps the middle and both shoulders clear',()=>{
    for(const side of [-1,0,1])walk(map,route,side,(a,b)=>{
      // Grounded guards, normal jump and full moving hover envelopes (ai.js).
      // The central lane also admits a hawk winding up for a dive (hawk.js).
      volume(name+' guard',a,b,beasts.guard.r,.12,beasts.guard.h)
      volume(name+' jump',a,b,RADIUS,.12,EYE+.21+1.6)
      volume(name+' wing',a,b,beasts.wing.r,1.64-.37,1.64+.37+beasts.wing.h)
      volume(name+' ray',a,b,beasts.ray.r,1.83,3.14+beasts.ray.h)
      if(!side)volume(name+' hawk',a,b,beasts.hawk.r,1.23,3.92+beasts.hawk.h)
    })
  })

  await t.test('every collision footprint has a visible shell from all four sides on low quality',()=>{
    for(const b of map.district.blocks)for(const height of [.45,.78]){
      const center={x:b.x,y:b.base+b.h*height,z:b.z}
      for(const s of [-1,1])for(const axis of ['x','z']){
        const a={...center}
        a[axis]+=s*((axis==='x'?b.w:b.d)+.5)
        const hit=first(a,center,true)
        assert.ok(hit&&hit.d<=.75,b.part+' invisible from '+xyz(a))
      }
    }
  })

  await t.test('clear firing lines across entrances and towards the objective remain visible',()=>{
    for(const [name,route] of Object.entries(routes)){
      let siteViews=0,shots=0
      const site=map.points[map.district.site]
      for(const a of route)for(const b of [...route,site]){
        if(dist(a,b)<2)continue
        const eye=point(a,EYE),chest=point(b,beasts.guard.h*.61)
        if(!line(eye,chest,map))continue
        visible(name,eye,chest)
        if(b===site)siteViews++
        else shots++
      }
      assert.ok(siteViews>0&&shots>=route.length,name+' too few testable sightlines')
    }
  })

  await t.test('wind jumps clear the roofs from both pads, even with steering and dash',()=>{
    const p={hero:2,gun:0,mods:boons.map(()=>0)}
    for(const pad of map.pads)for(let i=-1;i<16;i++)for(const dash of i<0?[0]:[0,26]){
      // An unsteered centre launch and sixteen outward edge launches with
      // either an immediate dash or a delayed dash under the first tower.
      const yaw=i*Math.PI/8,r=i<0?0:PAD_RADIUS+PAD_GRACE-.001
      place(p,map)
      Object.assign(p,floor(map,pad.x+r*Math.sin(yaw),pad.z-r*Math.cos(yaw)))
      let tick=0
      do{
        const from=point(p)
        motor(p,{...IDLE,jump:tick===0,pad:pad.site,yaw,f:i<0?0:1,dash:i>=0&&tick%70===dash},map)
        volume('pad '+pad.site+' launch '+i+' dash '+dash+' tick '+tick,from,p,RADIUS,.02,EYE+.21)
        tick++
      }while(p.flight&&tick<=pad.ticks)
      assert.ok(tick>=pad.ticks&&!p.air&&dist(p,map.pads[pad.to-1])<1.2)
    }
  })

  await t.test('outlying structures clear spawn positions, flank roads and guardian weak spots',()=>{
    for(const spawn of map.spawns)volume('spawn',spawn,spawn,beasts.hawk.r,.12,3.92+beasts.hawk.h)
    for(const road of [...map.trails,...map.pass.routes]){
      const path=road.path.map(([x,z])=>floor(map,x,z))
      walk(map,path,0,(a,b)=>volume(road.name,a,b,beasts.hawk.r,.12,3.92+beasts.hawk.h))
      if(road.bell){
        for(const p of path){
          const eye=point(p,EYE)
          if(line(eye,road.bell,map))visible('bell',eye,road.bell)
        }
      }
    }
    const center=map.points[4],boss=guardians[map.index],lift=boss.kind==='wing'?3.25+.81:0
    volume(boss.name,center,center,boss.r,.12,lift+boss.h)
    let clear=0
    for(const r of [10,18,24])for(let i=0;i<24;i++){
      const yaw=i*Math.PI/12,p=floor(map,center.x+r*Math.sin(yaw),center.z+r*Math.cos(yaw))
      if(!free(p.x,p.z,RADIUS,map,p.y))continue
      volume('arena',p,p,RADIUS,.12,EYE+.21)
      const eye=point(p,EYE),spot=weak({...point(center,lift),kind:'titan',aspect:map.index,
        phase:'move',progress:0,yaw:angle(center,p)})
      if(!line(eye,spot,map))continue
      visible(boss.spot,eye,spot)
      clear++
    }
    assert.ok(clear>=12,boss.name+' lacks sample views')
  })

  await t.test('sites, approaches and server interaction rays remain clear',()=>{
    const p={hp:100,id:1,online:true},zone=map.index
    const room={map,zone,run:1,time:0,phase:'play',site:3,players:[p],queue:[],enemies:[],
      travel:zone===2?[4]:[],worldRand:()=>0,event(){}}
    openExpedition(room)
    const path=[]
    for(const id of expeditionRegions[zone].markers){
      const markers=expeditionState(room),[m]=markers
      assert.equal(m.id,id)
      path.push(m)
      const options=[]
      for(let i=0;i<12;i++){
        const a=Math.PI*i/6,q=floor(map,m.x+2.1*Math.sin(a),m.z+2.1*Math.cos(a))
        Object.assign(p,q)
        if(!free(p.x,p.z,RADIUS,map,p.y)||nearbyExpedition(map,markers,p)!==m)continue
        volume(id,p,p,RADIUS,.12,EYE+.21)
        visible(id,point(p,EYE),point(m,1))
        options.push(q)
      }
      assert.ok(options.length>=4,id)
      Object.assign(p,options[0])
      assert.ok(useExpedition(room,p),id)
      room.time+=.5
    }
    for(const site of [...map.points,...map.pads,...path])volume(site.name??site.id??'pad',site,site,RADIUS,.12,EYE+.21)
    if(zone===3)walk(map,path,0,(a,b)=>volume('star relay',a,b,RADIUS,.12,EYE+.21))
  })
})
