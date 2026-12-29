import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {arcPoint,EYE} from '../shared/rules.js'
import {expeditionState,openExpedition,useExpedition} from '../server/expedition.js'
import {orrery} from '../src/scenery/orrery.js'

const map=maps[3],{blocks,center,routes}=map.district
const {shell,fine}=orrery(map)
const all=[shell,fine]

test('the final zone uses two indexed batches with a complete low-detail palette',()=>{
  for(const other of maps.slice(0,3))assert.equal(orrery(other),undefined)
  const styles=new Set()
  for(const b of all){
    const n=b.coords.length/3
    assert.equal(b.normals.length,n*3)
    assert.equal(b.tint.length,n*3)
    assert.equal(b.uv.length,n*4)
    for(const attr of [b.coords,b.normals,b.tint,b.uv])assert.ok(attr.every(Number.isFinite))
    assert.ok(b.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<n))
    assert.ok(n<65535)
    assert.ok(b.triangles.length/3<(b===shell?22000:12000))
    for(let i=0;i<n;i++){
      if(b===shell)styles.add(b.uv[i*4+2])
      assert.equal(b.uv[i*4+3],0,'rigid masonry')
      const k=i*3
      assert.ok(Math.abs(Math.hypot(b.normals[k],b.normals[k+1],b.normals[k+2])-1)<1e-6)
    }
  }
  assert.deepEqual([...styles].sort((a,b)=>a-b),[8,30,31,32,33,34])
})

function withRays(batches,check){
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  const meshes=batches.map(b=>b.mesh(mat,'orbital test'))
  const ray=(p,q)=>{
    const origin=new T.Vector3(...p),dir=new T.Vector3(...q).sub(origin)
    const distance=dir.length()
    return new T.Raycaster(origin,dir.normalize(),0,distance).intersectObjects(meshes,false)[0]
  }
  try{check(ray)}finally{
    for(const o of meshes)o.geometry.dispose()
    mat.dispose()
  }
}

test('each low-detail solid matches its collision roof and all four firing faces',()=>{
  withRays([shell],ray=>{
    for(const b of blocks){
      const {x,z,w,d,top,base,h}=b
      const roof=ray([x,top+.48,z],[x,top-.1,z])
      assert.ok(roof&&Math.abs(roof.point.y-top)<.04,b.part+' roof')
      for(const [sx,sz] of [[1,0],[-1,0],[0,1],[0,-1]])for(const t of [-.76,0,.76]){
        const at=r=>[x+sx*(w+r)+sz*w*t,base+h*.49,z+sz*(d+r)+sx*d*t]
        const hit=ray(at(.46),at(-.08))
        assert.ok(hit&&Math.abs(hit.distance-.46)<.113,b.part+' face '+[sx,sz,t])
      }
    }
  })
  // Everything freely floating clears even the crest of a flapping hawk.
  for(const b of all)for(let i=0;i<b.coords.length;i+=3){
    const v=b.coords,x=v[i],y=v[i+1],z=v[i+2]
    if(y-ground(map,x,z)>5.75)continue
    assert.ok(blocks.some(t=>Math.abs(t.x-x)<=t.w+.113&&Math.abs(t.z-z)<=t.d+.113&&y<=t.top+.04),
      'solid-free ornament protrudes at '+[x,y,z])
  }
})

test('orbital landmarks remain over each site and leave the eclipse open from the arena',()=>{
  const v=shell.coords
  const count=(p,r,dy)=>{
    let n=0
    for(let i=0;i<v.length;i+=3){
      if(v[i+1]-p.y>dy&&Math.hypot(v[i]-p.x,v[i+2]-p.z)<r)n++
    }
    return n
  }
  assert.ok(count(center,9,10)>3000)
  for(const p of map.points)assert.ok(count(p,23,12)>300,p.name)
  withRays(all,ray=>{
    const {x,y,z}=map.points[4]
    assert.equal(ray([x,y+EYE,z],[0,y+25.8*1.46,-map.d-27]),undefined)
  })
})

test('sighting axis, inner and outer paths and the star relay retain clear view at combat height',()=>{
  withRays(all,ray=>{
    for(const key of ['inner','outer','chord']){
      const path=routes[key]
      for(let i=1;i<path.length;i++)for(const h of [.29,EYE,5.34]){
        const eye=p=>[p.x,p.y+h,p.z]
        assert.equal(ray(eye(path[i-1]),eye(path[i]))?.distance,undefined,key+' '+i)
      }
    }
    const p={id:1,online:true,hp:50,air:false,flight:0}
    const room={map,zone:3,run:1,time:0,phase:'play',site:3,queue:[],enemies:[],travel:[],players:[p],event(){}}
    openExpedition(room)
    for(const id of ['star-latch','star-echo','star-cache']){
      const [m]=expeditionState(room)
      assert.equal(m.id,id)
      const {x,y,z}=m
      for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]){
        assert.equal(ray([x+dx,y+EYE,z+dz],[x,y+.97,z])?.distance,undefined,id)
      }
      if(id==='star-cache')break
      Object.assign(p,{x,y,z})
      assert.ok(useExpedition(room,p))
      room.time++
    }
  })
})

test('no meridian or satellite eclipses the launch camera, even above the rider',()=>{
  const [from,to]=map.pads
  const n=from.ticks*4
  const arc=Array.from({length:n+1},(_,i)=>arcPoint(from,to,i/n))
  for(const {coords:v,triangles:t} of all)for(let i=0;i<t.length;i+=3){
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2]
    const z0=Math.min(v[a+2],v[b+2],v[c+2]),z1=Math.max(v[a+2],v[b+2],v[c+2])
    if(z0>Math.max(from.z,to.z)+3.25||z1<Math.min(from.z,to.z)-3.25)continue
    const x0=Math.min(v[a],v[b],v[c]),x1=Math.max(v[a],v[b],v[c])
    const ceiling=Math.max(v[a+1],v[b+1],v[c+1])+.82
    for(const p of arc){
      if(p.y+EYE>ceiling)continue
      const dx=Math.max(0,x0-p.x,p.x-x1),dz=Math.max(0,z0-p.z,p.z-z1)
      if(dx*dx+dz*dz<=3.25**2)assert.fail('wind path interference at '+[p.x,p.y,p.z])
    }
  }
})

test('the two rigid ecliptics counter-rotate about their own normals and clear the entire launch path',()=>{
  const [p,q]=map.pads
  const span=Math.hypot(p.x-q.x,p.z-q.z)
  assert.equal(shell.rotors.length,2)
  assert.equal(fine.rotors.length,2)
  assert.ok(shell.rotors[0].speed*shell.rotors[1].speed<0)
  assert.ok(Math.abs(shell.rotors[0].axis.dot(shell.rotors[1].axis))<.99)
  for(const [i,mount] of shell.rotors.entries()){
    const [x,y,z]=mount.pivot
    // Horizontal distance to the infinite line is a lower bound for the
    // launch arc. Test a whole sphere, not a handful of sampled poses.
    const gap=Math.abs((x-p.x)*(q.z-p.z)-(z-p.z)*(q.x-p.x))/span
    let radius=0
    for(const batch of all){
      const {pivot,axis,start,end,speed,first,last}=batch.rotors[i]
      assert.deepEqual(pivot,mount.pivot)
      assert.equal(speed,mount.speed)
      assert.ok(axis.distanceTo(mount.axis)<1e-8)
      assert.ok(batch.triangles.slice(first,last).every(k=>k>=start&&k<end))
      for(let k=start*3;k<end*3;k+=3){
        const a=batch.coords[k]-x,b=batch.coords[k+1]-y,c=batch.coords[k+2]-z
        const depth=a*axis.x+b*axis.y+c*axis.z
        assert.ok(Math.abs(depth)<.46,'axle is oblique to the orbit')
        radius=Math.max(radius,Math.hypot(a,b,c))
      }
    }
    assert.ok(gap-radius>3.25)
    assert.ok(y-radius-center.y>7)
  }
})
