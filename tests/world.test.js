import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {beasts,EYE,RADIUS,boons,free,heroes,line,motor,place} from '../shared/rules.js'
import {Masonry,dice} from '../src/scenery/craft.js'
import {cover,northernGate} from '../src/scenery/temple.js'
import {landmark} from '../src/scenery/landmarks.js'
import {skyline} from '../src/scenery/skyline.js'
import {greenery} from '../src/scenery/oasis.js'

function player(map,slot,hero=0){
  const actor={hero,gun:0,mods:new Array(boons.length).fill(0)}
  place(actor,map,slot)
  return actor
}

// A half-metre flood on the solid surface excludes jumping and dashing.
// The same collision function runs on clients and on the room authority.
function connected(map,r){
  const width=map.w*4+1
  const id=(x,z)=>Math.round((z+map.d)*2)*width+Math.round((x+map.w)*2)
  const seen=new Uint8Array(width*(map.d*4+1))
  const queue=[[0,map.d-5]]
  seen[id(...queue[0])]=1
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i]
    for(const [u,v] of [[x+.5,z],[x-.5,z],[x,z+.5],[x,z-.5]]){
      const j=id(u,v)
      if(!seen[j]&&free(u,v,r,map)){
        seen[j]=1
        queue.push([u,v])
      }
    }
  }
  return ({x,z})=>seen[id(Math.round(x*2)*.5,Math.round(z*2)*.5)]===1
}

function vault(map,b,hero){
  const axis=b.w>b.d?'z':'x'
  const side=axis==='x'?b.w:b.d
  for(const s of [-1,1]){
    const p=player(map,0,hero)
    p.x=b.x;p.z=b.z
    p[axis]+=s*(side+RADIUS+.67)
    p.y=ground(map,p.x,p.z)
    if(!free(p.x,p.z,RADIUS,map))continue
    for(let tick=0;tick<65;tick++){
      const move=s*(p[axis]-b[axis])>.48?s:0
      motor(p,{jump:tick===0,f:axis==='z'?move:0,r:axis==='x'?-move:0},map)
    }
    if(!p.air&&Math.abs(p.y-b.top)<.001&&Math.abs(p[axis]-b[axis])<=side+RADIUS)return true
  }
  return false
}

for(const [index,map] of maps.entries()){
  test(map.name+' has open flanks, connected sites and traversable slopes',()=>{
    const original=map.blocks.filter(q=>!q.pass&&!q.market&&!q.district)
    const district=map.blocks.filter(q=>q.district)
    assert.equal(district.length,[0,14,14,13][index])
    if(index)assert.deepEqual(district,map.district.blocks)
    const market=map.blocks.filter(q=>q.market)
    assert.equal(market.length,index===0?15:0)
    if(!index)assert.deepEqual(market,map.bazaar.blocks)
    assert.ok(original.length>=46&&original.length<=96)
    assert.equal(map.blocks.filter(q=>q.pass).length,index===3?20:19)
    assert.ok(map.spawns.length>=62)
    assert.ok(map.d*2>=180&&map.w*2>=85&&map.peak>9)
    assert.equal(map.points.length,5)
    assert.ok(map.points[1].x*map.points[2].x<0)
    const cols=2*map.w+1
    for(let i=0;i<map.terrain.length;i++){
      const h=map.terrain[i]
      assert.ok(Number.isFinite(h))
      if(i%cols)assert.ok(Math.abs(h-map.terrain[i-1])<.413)
      if(i>=cols)assert.ok(Math.abs(h-map.terrain[i-cols])<.413)
    }
    const slots=Array.from({length:4},(_,i)=>player(map,i))
    for(const p of slots)assert.ok(free(p.x,p.z,RADIUS,map))
    for(const p of map.spawns)assert.ok(free(p.x,p.z,1.5,map),JSON.stringify(p))
    const gate={x:0,y:EYE,z:map.points[0].z}
    assert.ok(line({...slots[0],y:EYE},gate,map,RADIUS))
    const r=index===3?beasts.titan.r:beasts.wing.r
    const canWalk=connected(map,r)
    for(const p of [...slots,...map.points,...map.spawns,{x:0,z:-map.d+2}])assert.ok(canWalk(p),JSON.stringify(p))
    for(const [i,a] of map.blocks.entries()){
      assert.ok(Math.abs(a.x)+a.w<map.w&&Math.abs(a.z)+a.d<map.d)
      assert.ok(a.w>0&&a.d>0&&a.h>0)
      for(const b of map.blocks.slice(i+1)){
        const gap=Math.max(Math.abs(a.x-b.x)-(a.w+b.w),Math.abs(a.z-b.z)-(a.d+b.d))
        // The shop's four corners and the two fitted counters join flush.
        // No overlap (or new pairing) is permitted even inside the market.
        if(a.market==='wall'&&['frontWest/west','frontEast/sideSouth','backWest/west','backEast/sideNorth',
          'frontEast/shelf','sideSouth/shelf','west/counter'].includes(a.part+'/'+b.part)){
          assert.ok(b.market&&Math.abs(gap)<1e-9)
        }else assert.ok(gap>0)
      }
    }
  })

  test(map.name+' allows all heroes to land on every low wall',()=>{
    const low=map.blocks.filter(b=>b.h<1.6)
    assert.ok(low.length>=4)
    for(const b of low)for(const [h,hero] of heroes.entries()){
      assert.ok(vault(map,b,h),hero.name+' misses '+JSON.stringify(b))
    }
  })

  test(map.name+' keeps perimeter decorations outside the camera at maximum wind',()=>{
    const plants=new Masonry(),gate=new Masonry(),rim=new Masonry(),city=new Masonry()
    greenery(plants,new Masonry(),index,map,dice(315+index))
    skyline(city,rim,index,map,dice(7217+index))
    northernGate(gate,index,map)
    const margin=RADIUS-.14
    for(const batch of [plants,gate,rim,city]){
      const {coords,uv}=batch
      for(let k=0;k<coords.length/3;k++){
        const sway=uv[4*k+3],y=coords[3*k+1]
        if(y+.11*sway<.54||y-.11*sway>EYE+1.82)continue
        const x=Math.abs(coords[3*k])-.49*sway,z=Math.abs(coords[3*k+2])-.38*sway
        const inside=map.blocks.some(b=>Math.abs(coords[3*k]-b.x)<b.w+.11&&Math.abs(coords[3*k+2]-b.z)<b.d+.11)
        if(x<map.w-margin&&z<map.d-margin&&!inside)assert.fail('camera intrusion at '+[x,y,z].join(','))
      }
    }
  })

  test(map.name+' aligns the visible covers with the collision footprints',()=>{
    const batch=new Masonry()
    cover(batch,index,map)
    const peaks=map.blocks.map(()=>0)
    const verify=({coords,normals,uv,tint,triangles})=>{
      assert.equal(coords.length,normals.length)
      assert.equal(coords.length,tint.length)
      assert.equal(coords.length/3,uv.length/4)
      assert.ok([coords,uv,tint,normals].every(a=>a.every(Number.isFinite)))
      assert.ok(triangles.every(k=>Number.isInteger(k)&&k>=0&&k<coords.length/3))
      for(let i=0;i<coords.length;i+=3){
        const x=coords[i],y=coords[i+1],z=coords[i+2]
        // Decorative textile overhangs sit above the highest jumping eye.
        if(y-ground(map,x,z)>EYE+1.64)continue
        const b=map.blocks.findIndex(b=>Math.abs(x-b.x)<=b.w+.12&&Math.abs(z-b.z)<=b.d+.12&&y<=b.top+.04)
        assert.notEqual(b,-1,'overhang at '+[x,y,z].join(','))
        peaks[b]=Math.max(peaks[b],y-map.blocks[b].base)
      }
    }
    verify(batch)
    // Market collision shells are already part of cover(). Elsewhere the
    // site builder now owns them, including the walkable low ledges.
    if(map.district)verify(landmark(map).shell)
    for(const [j,b] of map.blocks.entries())if(b.h<3){
      assert.ok(Math.abs(b.h-peaks[j])<.04,JSON.stringify(b))
    }
  })
}
