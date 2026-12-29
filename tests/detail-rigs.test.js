import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {build} from 'esbuild'
import * as T from 'three'
import {guns} from '../shared/weapons.js'
import {target} from '../shared/target.js'
import {weapon} from '../src/armory/weapons.js'
import {createArms} from '../src/arms.js'
import {createMonster} from '../src/monsters.js'
import {enhanceBanner,enhanceHive} from './art-rigs.js'

const detailed=[0,1,2,12]
const gauge=g=>g.root.getObjectByName('charge').geometry
const pose=(catalog,ammo,capacity=guns[catalog].mag)=>({
  gun:guns[catalog].model,catalog,ammo,capacity,hero:0,aspect:16/9,fire:0
})

test('each physical load occupies its own contiguous part of the live counter',()=>{
  for(const id of detailed){
    const a=weapon(id),b=weapon(id),panel=gauge(a),other=gauge(b),size=guns[id].mag
    const {color,position}=panel.attributes
    for(const name of ['mag','rotor','receiver'])assert.equal(a[name].geometry,b[name].geometry)
    assert.notEqual(panel,other)
    assert.equal(a.root.getObjectByName('charge').visible,true)
    b.gauge(size,size)
    a.gauge(0,size)
    const empty=panel.drawRange.count,step=(panel.index.count-empty)/size
    assert.equal(empty,84)
    assert.ok(Number.isInteger(step)&&step>6)
    const spans=new Set(),v=new T.Vector3()
    for(let i=0;i<=size;i++){
      a.gauge(i,size)
      assert.equal(panel.drawRange.count,empty+i*step)
      assert.equal(other.drawRange.count,other.index.count)
      const rev=color.version
      a.gauge(i,size)
      assert.equal(color.version,rev)
      if(i===0)continue
      const box=new T.Box3()
      for(let k=empty+(i-1)*step;k<empty+i*step;k++)
        box.expandByPoint(v.fromBufferAttribute(position,panel.index.getX(k)))
      assert.ok(box.max.z-box.min.z>.005,'volumetric rounds')
      spans.add(box.getCenter(v).toArray().map(c=>c.toFixed(4)).join(','))
    }
    assert.equal(spans.size,size)
    a.gauge(size,size*2)
    assert.equal(panel.drawRange.count,empty+Math.ceil(size/2)*step)
    a.gauge(1,size*2)
    assert.equal(panel.drawRange.count,empty+step)
    a.gauge(0,size*2)
    assert.equal(panel.drawRange.count,empty)
  }
})

test('switching, reloading and a simultaneous second view cannot leak rounds or grow draw budgets',()=>{
  const a=createArms(),b=createArms()
  for(const id of detailed){
    const cap=guns[id].mag
    const full=pose(id,cap)
    b.update(full,1/60,.5)
    a.update({...pose(id,0),reload:.5,ads:1},1/60,.5)
    const part=view=>view.root.getObjectByName('gun'+id).getObjectByName('charge')
    const panel=part(a).geometry
    assert.equal(panel.drawRange.count,84)
    assert.equal(part(b).geometry.drawRange.count,panel.index.count)
    a.update({...full,ads:1},1/60,.55)
    assert.equal(part(a).geometry,panel)
    assert.equal(panel.drawRange.count,panel.index.count)
    let draws=0,triangles=0
    a.root.traverseVisible(o=>{
      if(!o.isMesh)return
      draws++
      triangles+=o.geometry.index.count/3
    })
    assert.ok(draws<=12&&triangles<45000,id+' exceeds existing first-person budget')
  }
  const receiver=a.root.getObjectByName('gun12').getObjectByName('receiver')
  const old=receiver.geometry,adapt=enhanceHive(a)
  adapt.update(0,24)
  adapt.dispose()
  assert.equal(receiver.geometry,old)
})

for(const [kind,role] of [['wing','kestrel'],['guard','banner']]){
  test(role+' decorated rig shares a skin and clears the server eye on both turn directions',()=>{
    const a=createMonster(kind,undefined,role),b=createMonster(kind,undefined,role)
    const m=a.root.children[0],g=m.geometry
    assert.equal(g,b.root.children[0].geometry)
    assert.notEqual(m.skeleton,b.root.children[0].skeleton)
    assert.equal(g.groups.length,0)
    assert.ok(g.index.count/3<20000)
    if(role==='banner'){
      const adapter=enhanceBanner(a)
      adapter.dispose()
      assert.equal(m.geometry,g)
    }
    if(role==='kestrel'){
      // The new bowstring must be tensioned by the moving bolt on each rail.
      const {skinIndex,skinWeight}=g.attributes
      for(const s of [-1,1]){
        const ix=name=>m.skeleton.bones.findIndex(bone=>bone.name===name+s)
        const wing=ix('bow'),bolt=ix('bolt')
        let tied=0
        for(let i=0;i<skinIndex.count;i++)if(skinIndex.getX(i)===wing&&
          skinIndex.getY(i)===bolt&&skinWeight.getY(i)===1)tied++
        assert.ok(tied>=10)
      }
    }
    const ray=new T.Raycaster(),axis=new T.Vector3(0,0,1)
    for(const side of [-1,1])for(const phase of ['wind','strike','recover','stun']){
      for(const progress of [0,.08,.12,.24,.42,.58,.79,1]){
        const p={kind,role,action:role,x:0,y:0,z:0,base:0,vx:2,vz:3,yaw:0,
          seed:117,hp:1,phase,progress,side}
        a.update(p,1/60,progress)
        a.root.updateMatrixWorld(true)
        const c=target(p).weak
        ray.ray.origin.set(c.x,c.y,c.z-6)
        ray.ray.direction.copy(axis)
        const hit=ray.intersectObject(m,false)[0]
        assert.ok(hit)
        assert.equal(m.skeleton.bones[g.attributes.skinIndex.getX(hit.face.a)].name,'focus')
      }
    }
    a.dispose()
    b.dispose()
  })
}

test('offline A/B replay starts from the former baseline and restores it after a single upgrade',async()=>{
  const script=await build({stdin:{contents:`
    import {weapon} from './src/armory/weapons.js'
    import {createMonster} from './src/monsters.js'
    import {enhanceHive,enhanceBanner} from './tests/art-rigs.js'
    import assert from 'node:assert/strict'
    const a=weapon(12),b=createMonster('guard',undefined,'banner')
    const mesh=b.root.children[0],receiver=a.receiver.geometry,skin=mesh.geometry
    assert.equal(a.root.getObjectByName('charge').visible,false)
    const gun=enhanceHive(a),banner=enhanceBanner(b)
    assert.equal(enhanceHive(a),gun)
    assert.equal(enhanceBanner(b),banner)
    assert.ok(a.receiver.geometry.index.count>receiver.index.count)
    assert.ok(mesh.geometry.index.count>skin.index.count)
    gun.update(1)
    assert.ok(a.receiver.geometry.drawRange.count<a.receiver.geometry.index.count)
    gun.dispose()
    banner.dispose()
    assert.equal(a.receiver.geometry,receiver)
    assert.equal(mesh.geometry,skin)
    b.dispose()
  `,resolveDir:process.cwd()},platform:'node',format:'cjs',external:['three'],
    define:{__ART_STUDY__:'true'},bundle:true,write:false})
  const result=spawnSync(process.execPath,['--input-type=commonjs'],{input:script.outputFiles[0].text,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
})
