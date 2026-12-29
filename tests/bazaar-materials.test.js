import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps} from '../shared/maps.js'
import {bazaarRoads} from '../src/scenery/bazaar-materials.js'
import {workshop} from '../src/scenery/materials.js'
import {courtyard} from '../src/scenery/courtyard.js'

const site=maps[0],layout=site.bazaar
function program(m){
  const s={uniforms:{},vertexShader:T.ShaderLib.phong.vertexShader,fragmentShader:T.ShaderLib.phong.fragmentShader}
  m.onBeforeCompile(s)
  assert.ok(!s.fragmentShader.includes('undefined'))
  return s
}

test('the three walkable ribbons follow real route vertices, including the fourth turn through the side door',()=>{
  const bytes=bazaarRoads(site)
  const distance=(x,z,lane)=>bytes[((site.w+x)+(site.d+z)*(site.w*2+1))*3+lane]*8/255
  assert.equal(bytes.byteLength,site.terrain.length*3)
  assert.deepEqual(bytes,bazaarRoads(site))
  for(const [i,route] of ['street','shop','slope'].entries()){
    for(const {x,z} of layout.routes[route]){
      assert.ok(distance(Math.round(x),Math.round(z),i)<=.73)
    }
    assert.equal(distance(0,0,i),8)
  }
  for(const {x,z} of Object.values(layout.doors))assert.equal(distance(x,z,1),0)
  for(let x=layout.shop.x;x<=-21;x++)assert.equal(distance(x,layout.doors.side.z,1),0)
  assert.ok(Math.abs(distance(-23,75,0)-2)<.016)
  assert.ok(Math.abs(distance(-34,72,1)-1)<.016)
  assert.ok(Math.abs(distance(-12,72,2)-2)<.016)
})

test('shop shading reuses the opaque terrain, collision heights, contact field and three existing atlas samplers',()=>{
  const root=new T.Group(),c=workshop(0,root,false)
  const field=courtyard(root,site,c)
  const floor=root.getObjectByName('Sun court'),surface=floor.geometry
  assert.equal(floor.receiveShadow,true)
  assert.equal(floor.material.transparent,false)
  assert.equal(floor.material.defines.BAZAAR,1)
  assert.equal(surface.groups.length,0)
  assert.equal(surface.attributes.corridors.normalized,true)
  for(let i=0;i<site.terrain.length;i++)assert.equal(surface.attributes.position.getZ(i),site.terrain[i])
  const {uniforms,fragmentShader}=program(floor.material)
  assert.deepEqual(uniforms.uShop.value.toArray(),[-33,69.5,5,6.5])
  assert.deepEqual(uniforms.uGate.value.toArray(),[-20.5,88])
  assert.deepEqual(uniforms.uDoors.value.toArray(),[-33,-33,68,2])
  assert.equal(uniforms.uQuality,c.quality)
  assert.equal(uniforms.uQuality.value,0)
  c.quality.value=1
  assert.equal(uniforms.uQuality.value,1)
  assert.ok(fragmentShader.includes('outgoingLight*=contact'))
  const {data,width,height}=field.image
  assert.equal(width,512);assert.equal(height,512)
  const ao=(x,z)=>data[4*(Math.floor((x/site.w+1)*width*.5)+Math.floor((z/site.d+1)*height*.5)*width)]
  for(const b of layout.gate)assert.ok(ao(b.x,b.z)<ao(-21,b.z))
  const skin=program(c.skin)
  for(const name of ['uMetal','uStone','uSky'])assert.equal(uniforms[name],skin.uniforms[name])
  assert.match(skin.fragmentShader,/sampleColor=bazaarTile/)
  assert.equal(root.children.filter(m=>m.isMesh).length,3)
  field.dispose()
})

test('other maps have no market vertex streams, active shader define or extra uniforms',()=>{
  for(const m of maps.slice(1)){
    const root=new T.Group()
    const field=courtyard(root,m,workshop(m.index,root,true))
    const mesh=root.getObjectByName('Sun court')
    assert.equal(mesh.geometry.attributes.corridors,undefined)
    assert.equal(mesh.material.defines?.BAZAAR,undefined)
    assert.equal(program(mesh.material).uniforms.uShop,undefined)
    field.dispose()
  }
})
