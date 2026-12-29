import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {Masonry} from '../src/scenery/craft.js'
import {tidePalace,tideHorizon} from '../src/scenery/tide-palace.js'

const map=maps[1],{shell,fine}=tidePalace(map),far=new Masonry()
tideHorizon(far,map)

test('the water court uses two indexed batches and shares the city horizon only on its own map',()=>{
  for(const region of maps)if(region!==map){
    assert.equal(tidePalace(region),undefined)
    const other=new Masonry()
    tideHorizon(other,region)
    assert.equal(other.coords.length,0)
  }
  for(const [batch,cap] of [[shell,33000],[fine,13500],[far,7200]]){
    const n=batch.coords.length/3
    assert.ok(n>0)
    assert.equal(batch.uv.length,n*4)
    assert.equal(batch.normals.length,n*3)
    assert.equal(batch.tint.length,n*3)
    assert.ok(batch.triangles.length<=3*cap)
    assert.ok(batch.triangles.every(i=>i>=0&&i<n&&Number.isInteger(i)))
    for(const a of [batch.coords,batch.normals,batch.tint,batch.uv])assert.ok(a.every(Number.isFinite))
    const normals=batch.normals
    for(let i=0;i<normals.length;i+=3)assert.ok(Math.hypot(normals[i],normals[i+1],normals[i+2])>.999)
  }
  for(let i=0;i<far.coords.length;i+=3){
    // Every pagoda is beyond the actual map boundary, including the eaves.
    assert.ok(Math.abs(far.coords[i])>map.w+1||Math.abs(far.coords[i+2])>map.d+1)
  }
})

test('low quality keeps the glazed roofs, landscape screens, water, two egret crests and boss belfries',()=>{
  const types=new Set(),roofs=[]
  for(let i=0;i<shell.uv.length/4;i++){
    const tile=shell.uv[4*i+2]
    types.add(tile)
    if(tile===20||tile===22)roofs.push([tile,...shell.coords.slice(3*i,3*i+3)])
  }
  for(const id of [6,10,20,21,22,23,24])assert.ok(types.has(id))
  for(const t of map.district.blocks.filter(t=>['column1','column5'].includes(t.part))){
    const x=map.district.routes.gallery[0].x
    const crest=roofs.filter(([tile,u,y,z])=>tile===22&&y>t.top+4&&Math.abs(z-t.z)<2.4)
    for(const side of [-1,1])assert.ok(crest.some(([,u])=>(u-x)*side>2.58))
  }
  const piers=map.blocks.filter(t=>t.type==='pier'&&t.z<-97)
  assert.equal(piers.length,4)
  for(const t of piers){
    assert.ok(roofs.some(([tile,x,y,z])=>tile===20&&y>t.top+2&&Math.abs(x-t.x)<1&&Math.abs(z-t.z)<1))
  }
})

test('two swinging lanterns stay attached to the entrance above the approach at both extrema',()=>{
  assert.equal(shell.rotors.length,2)
  const {coords,uv}=shell
  const lane=map.district.routes.gallery[0].x
  for(const {pivot:[X,Y,Z],axis,speed,start,end} of shell.rotors){
    assert.deepEqual(axis.toArray(),[0,0,1])
    assert.ok(Z>map.district.blocks.find(t=>t.part==='column1').z)
    const angle=Array.from({length:1000},(_,i)=>speed(i*.053))
    assert.ok(Math.max(...angle)>.07&&Math.min(...angle)<-.07)
    assert.ok(angle.every(v=>Math.abs(v)<=.104))
    let light=false,anchor=false
    for(let i=start;i<end;i++){
      light ||= uv[i*4+2]===24
      const dx=coords[i*3]-X,dy=coords[i*3+1]-Y,z=coords[i*3+2]
      anchor ||= Math.hypot(dx,dy,z-Z)<.031
      for(const a of [-.104,.104]){
        const x=X+dx*Math.cos(a)-dy*Math.sin(a),y=Y+dy*Math.cos(a)+dx*Math.sin(a)
        assert.ok(y-ground(map,x,z)>5.34)
        assert.ok(Math.abs(x-lane)>1.7)
        assert.ok(Math.hypot(x-map.pads[0].x,z-map.pads[0].z)>6)
      }
    }
    assert.ok(anchor&&light)
  }
})
