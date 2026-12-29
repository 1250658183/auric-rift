import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {maps} from '../shared/maps.js'
import {districtRoads} from '../src/scenery/realm-materials.js'
import {workshop} from '../src/scenery/materials.js'
import {courtyard} from '../src/scenery/courtyard.js'

const signatures=['bazaarTile','vec3 china=','float weld=','vec3 cobalt=']
const floors=['float selvage=','vec3 lotus=','float sleepers=','float longTick=']
function compile(material){
  const {vertexShader,fragmentShader}=T.ShaderLib.phong
  const s={uniforms:{},vertexShader,fragmentShader}
  material.onBeforeCompile(s)
  assert.ok(!s.fragmentShader.includes('undefined'))
  return s
}

for(const m of maps.slice(1)){
  test(m.name+' packs the three actual routes with a lossless signed pass mark',()=>{
    const signs=Int8Array.from(m.terrain,(_,i)=>i%3-1)
    const road=districtRoads(m,signs)
    assert.equal(road.byteLength,4*m.terrain.length)
    for(let i=0;i<signs.length;i++)assert.equal(road[i*4+3]-1,signs[i])
    const index=(x,z)=>4*((m.w*2+1)*(z+m.d)+x+m.w)
    const names=[null,['gallery','canal','cross'],['high','low','loop'],['inner','outer','chord']][m.index]
    for(const [k,name] of names.entries()){
      const path=m.district.routes[name]
      const xy=(x,z)=>road[index(x,z)+k]*8/255
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i]
        // Sample the interior too, so endpoint-only stamps cannot pass.
        for(let j=0;j<=20;j++){
          const x=a.x+(b.x-a.x)*j/20,z=a.z+(b.z-a.z)*j/20
          assert.ok(xy(Math.round(x),Math.round(z))<=Math.SQRT1_2+.016)
        }
      }
      assert.equal(xy(0,0),8)
    }
    const reordered={...m.district,routes:Object.fromEntries(Object.entries(m.district.routes).reverse())}
    assert.deepEqual(road,districtRoads({...m,district:reordered},signs))
  })

  test(m.name+' uses its own finishes, original atlases, heights and one opaque receiver',()=>{
    const root=new T.Group(),c=workshop(m.index,root,false)
    const field=courtyard(root,m,c)
    const ground=root.getObjectByName('Sun court'),attr=ground.geometry.attributes
    assert.equal(ground.material.defines.DISTRICT,m.index)
    assert.equal(c.skin.defines.REALM,m.index)
    assert.equal(ground.material.transparent,false)
    assert.equal(ground.receiveShadow,true)
    assert.equal(attr.road,undefined)
    assert.equal(attr.courses.itemSize,4)
    assert.equal(attr.courses.normalized,false)
    assert.equal(attr.courses.array.BYTES_PER_ELEMENT,1)
    for(let i=0;i<m.terrain.length;i++)assert.equal(attr.position.getZ(i),m.terrain[i])
    assert.equal(root.children.filter(o=>o.isMesh).length,3)
    const floor=compile(ground.material),skin=compile(c.skin)
    const center=m.district.center??m.points[m.district.site]
    assert.deepEqual(floor.uniforms.uDistrict.value.toArray(),[center.x,center.z])
    for(let i=0;i<maps.length;i++){
      assert.equal(skin.fragmentShader.includes(signatures[i]),i===m.index)
      assert.equal(floor.fragmentShader.includes(floors[i]),i===m.index)
    }
    assert.equal(floor.uniforms.uMask.value,field)
    for(const token of ['uMetal','uStone','uSky','uQuality'])
      assert.equal(skin.uniforms[token],floor.uniforms[token])
    assert.equal(floor.uniforms.uQuality.value,0)
    c.quality.value=1
    assert.equal(skin.uniforms.uQuality.value,1)
    field.dispose()
  })
}
