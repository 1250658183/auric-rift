import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial,MeshDepthMaterial,Vector3} from 'three'
import {maps} from '../shared/maps.js'
import {districtPlace,districtColor,tacticName} from '../shared/district-guide.js'
import {landmark} from '../src/scenery/landmarks.js'
import {detachRotors} from '../src/scenery/machinery.js'
import {warning} from '../src/formation-cues.js'

const expected=[
  null,
  ['白鹭回廊','浅水渠','横汀'],
  ['炉脊','沉铁槽','铜管巷'],
  ['内星环','外星环','星盘中轴']
]
for(const map of maps.slice(1)){
  const zone=map.index
  test('district '+zone+' route calls and counter cues follow physical map',()=>{
    assert.match(districtColor(map),/^#[0-9a-f]{6}$/)
    assert.equal(districtPlace(map,map.points[4]),undefined)
    for(const [i,[key,path]] of Object.entries(map.district.routes).entries()){
      assert.ok(path.some(p=>districtPlace(map,p)===expected[zone][i]),key)
      const label=tacticName(zone,key)
      if(i===2){assert.equal(label,undefined);continue}
      const h={partner:99,district:key,life:.89,shape:'lane'}
      assert.ok(label)
      assert.ok(warning(h,zone,40).startsWith(label))
      assert.ok(warning(h,zone,40).endsWith('0.8 s'))
      assert.ok(!warning({...h,partner:undefined},zone,40).includes(label))
    }
  })
  test('district '+zone+' moving parts retain pivots, shadows and exact triangle budget',()=>{
    const {shell,fine}=landmark(map)
    const skin=new MeshBasicMaterial(),depth=new MeshDepthMaterial()
    let moving=0
    for(const batch of [shell,fine]){
      const parent=new Group()
      const count=batch.triangles.length,pivots=(batch.rotors||[]).slice().reverse()
      const play=detachRotors(batch,skin,parent,depth,batch===shell)
      assert.equal(parent.children.length,pivots.length)
      assert.equal(batch.triangles.length+parent.children.reduce((n,m)=>n+m.geometry.index.count,0),count)
      if(!play)continue
      moving+=pivots.length
      play(0)
      const pose=parent.children.map(m=>m.quaternion.clone())
      play(2.3)
      for(const [i,m] of parent.children.entries()){
        assert.equal(m.material,skin)
        assert.equal(m.customDepthMaterial,depth)
        assert.equal(m.castShadow,batch===shell)
        assert.deepEqual(m.position.toArray(),pivots[i].pivot)
        assert.ok(m.quaternion.angleTo(pose[i])>1e-5)
        const {position,normal}=m.geometry.attributes
        assert.ok(m.geometry.index.array.every(idx=>idx<position.count))
        assert.ok(normal.array.every(Number.isFinite))
        const vertex=new Vector3().fromBufferAttribute(position,0)
        assert.ok(Math.abs(m.localToWorld(vertex.clone()).distanceTo(m.position)-vertex.length())<1e-5)
      }
      play(1800);play(0)
      for(const [i,m] of parent.children.entries()){
        assert.ok(m.quaternion.equals(pose[i]))
        m.geometry.dispose()
      }
      assert.equal(detachRotors(batch,skin,parent,depth,true),undefined)
    }
    assert.equal(moving,[0,2,1,4][zone])
    skin.dispose();depth.dispose()
  })
}
