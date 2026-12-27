import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createMonster} from '../src/monsters.js'
import {updateElementState} from '../src/beasts/forge.js'
import {weakSpot} from '../src/beasts/targets.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'
import {guardians} from '../shared/guardians.js'
import {target} from '../shared/target.js'

const roles=['bulwark','mender','runner','weaver','spotter','jammer','stalker']
const structure={bulwark:['shield-1','shield1'],mender:['healingWing-1','healingWing1'],
  runner:['burningSpine0','burningSpine1','burningSpine2','burningSpine3'],
  weaver:['webArm-1:0','webArm-1:1','webArm1:0','webArm1:1',
    'webFork-1:0','webFork-1:1','webFork1:0','webFork1:1'],
  spotter:['signalMast','antenna'],jammer:['forkWing-1','forkWing1','jammerTine1:0','jammerTine1:1'],
  stalker:['shadowBlade-1','shadowBlade1']}
const pose=(role,extra={})=>({kind:enemyRoles[role].family,role,phase:'move',action:enemyRoles[role].action,
  x:0,y:0,z:0,yaw:0,vx:0,vz:0,seed:138,hp:1,impact:0,progress:0,hitstopEnabled:false,...extra})
const layer=a=>roles.map(r=>a.root.getObjectByName('Role · '+r)).find(Boolean)
function sample(a,p,dt=1/60,time=0){
  a.root.position.set(p.x,p.y,p.z);a.root.rotation.y=-p.yaw
  a.update(p,dt,time);a.root.updateMatrixWorld(true)
}
function shader(material){
  const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
  material.onBeforeCompile(s)
  return s
}
function bounds(mesh){
  const box=new T.Box3(),v=new T.Vector3()
  for(let i=0;i<mesh.geometry.attributes.position.count;i++)box.expandByPoint(mesh.getVertexPosition(i,v))
  return box
}
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-7,`${a.toArray()} != ${b.toArray()}`)

// CPU-only orthographic front projection: triangle coverage, not a convex hull
// or vertex count. It tests exposed geometry, not lighting/human recognition.
const frontStep=.01,frontKey=(x,y)=>`${x}:${y}`
function front(mesh,boneName){
  const g=mesh.geometry,skin=g.attributes.skinIndex,index=g.index,points=[],box=new T.Box2(),cells=new Set()
  const bone=boneName===undefined?undefined:mesh.skeleton.bones.findIndex(b=>b.name===boneName)
  if(boneName!==undefined)assert.ok(bone>=0,boneName)
  for(let i=0;i<g.attributes.position.count;i++){
    const v=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld)
    points.push(new T.Vector2(v.x,v.y))
    if(bone===undefined||skin.getX(i)===bone)box.expandByPoint(points[i])
  }
  const cross=(a,b,x,y)=>(b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x)
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    if(bone!==undefined&&!ids.every(n=>skin.getX(n)===bone))continue
    const [a,b,c]=ids.map(n=>points[n]),area=cross(a,b,c.x,c.y)
    if(Math.abs(area)<1e-12)continue
    const x0=Math.floor(Math.min(a.x,b.x,c.x)/frontStep),x1=Math.floor(Math.max(a.x,b.x,c.x)/frontStep)
    const y0=Math.floor(Math.min(a.y,b.y,c.y)/frontStep),y1=Math.floor(Math.max(a.y,b.y,c.y)/frontStep)
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
      const px=(x+.5)*frontStep,py=(y+.5)*frontStep
      if([cross(a,b,px,py),cross(b,c,px,py),cross(c,a,px,py)].every(v=>v*area>=-1e-12))cells.add(frontKey(x,y))
    }
  }
  return {box,cells}
}
const frontArea=(shape,keep=()=>true)=>[...shape.cells].filter(key=>{
  const [x,y]=key.split(':').map(n=>(Number(n)+.5)*frontStep)
  return keep(x,y,key)
}).length*frontStep**2
function distancePose(a,role,phase,progress){
  const speed=enemyRoles[role].speed*.7
  for(let tick=1;tick<=48;tick++)sample(a,pose(role,{seed:0,z:(48-tick)*speed/60,vz:-speed}),1/60,tick/60)
  if(phase==='wind')for(let tick=1;tick<=40;tick++)sample(a,pose(role,{seed:0,phase,progress:progress*tick/40}),1/60,(48+tick)/60)
}

test('seven articulated Forge silhouettes keep the stock skin and original single lens',()=>{
  for(const role of roles){
    const family=enemyRoles[role].family,a=createMonster(family,undefined,role),stock=createMonster(family)
    sample(a,pose(role))
    const ornament=layer(a),mesh=ornament.children[0],g=mesh.geometry
    assert.equal(ornament.userData.role,role)
    assert.equal(ornament.userData.decorative,true)
    assert.equal(mesh.userData.decorative,true)
    assert.equal(mesh.isSkinnedMesh,true)
    assert.equal(g.type,'BufferGeometry')
    assert.equal(a.root.children[0].geometry,stock.root.children[0].geometry)
    assert.equal(a.root.children[0].skeleton.bones.length,stock.root.children[0].skeleton.bones.length)
    assert.deepEqual(a.root.scale.toArray(),[1,1,1])
    let skins=0
    a.root.traverse(o=>{if(o.isSkinnedMesh)skins++})
    assert.equal(skins,2,'exactly the stock skin and one bounded role skin')
    assert.equal(g.groups.length,0)
    assert.ok(g.index.count>300,role+' needs substantial indexed structure')
    for(const attribute of Object.values(g.attributes))assert.ok(attribute.array.every(Number.isFinite),role)
    for(const name of structure[role])assert.ok(ornament.getObjectByName(name)?.isBone,role+' '+name)
    let lenses=0,sprites=0
    a.root.traverse(o=>{if(o.name==='focus')lenses++;if(o.isSprite)sprites++})
    assert.equal(lenses,1);assert.equal(sprites,1)
    assert.equal(ornament.getObjectByName('focus'),undefined)
    const box=bounds(mesh),size=box.getSize(new T.Vector3())
    if(role==='bulwark'){assert.ok(size.x>.85&&size.y>.65);assert.ok(box.max.y<1.67&&box.min.z<-.31)}
    if(role==='mender')assert.ok(size.x>1.9&&box.max.y>1.8&&box.max.y<2.6&&box.min.z>.1)
    if(role==='runner')assert.ok(size.z>.7&&box.max.y>1.1&&size.y>.3)
    // Intentional ornament-only growth: lateral net forks and an above-shell
    // aerial. The actor scale, stock geometry and target capsule stay intact.
    if(role==='weaver')assert.ok(size.x>3&&size.x<3.8&&box.min.y<.1&&box.min.y>-.6)
    if(role==='spotter')assert.ok(size.x>.5&&size.x<.75&&box.max.y>2.2&&box.max.y<2.8)
    if(role==='jammer')assert.ok(size.x>1.4&&size.z>.4)
    if(role==='stalker')assert.ok(box.min.y<.55&&box.min.z<-.85)
    a.dispose();stock.dispose()
  }
})

test('front triangle coverage exposes four lower forks, a tall narrow T and open healing U',()=>{
  for(const [phase,progress] of [['move',0],['wind',.68],['wind',.96]]){
    const silhouettes={}
    for(const role of ['weaver','spotter','mender']){
      const a=createMonster('wing',undefined,role),stock=createMonster('wing')
      try{
        distancePose(a,role,phase,progress);distancePose(stock,role,phase,progress)
        const ornament=layer(a),mesh=ornament.children[0],base=front(stock.root.children[0]),shape=front(mesh)
        silhouettes[role]=shape
        const exposed=(x,y,key)=>!base.cells.has(key)
        // All ornament vertices fit the existing bounded role skin sphere.
        const v=new T.Vector3()
        for(let i=0;i<mesh.geometry.attributes.position.count;i++)assert.ok(
          mesh.boundingSphere.containsPoint(mesh.getVertexPosition(i,v)),role+' cached culling sphere')
        if(role==='weaver'){
          for(const s of [-1,1]){
            const forks=[]
            for(let j=0;j<2;j++){
              const arm=ornament.getObjectByName(`webArm${s}:${j}`),fork=ornament.getObjectByName(`webFork${s}:${j}`)
              assert.deepEqual(arm.position.toArray(),[s*.42,-.13,-.02+j*.25])
              assert.deepEqual(fork.position.toArray(),[s*(.52+j*.43),-.22+j*.08,-.06])
              const part=front(mesh,fork.name);forks.push(part)
              assert.ok(frontArea(part,(x,y,key)=>exposed(x,y,key)&&Math.abs(x)>.8&&y<.65)>.008,
                fork.name+' must occupy lower front area outside the stock skin')
              // Two tines with an actual aperture, not a filled web/bullseye.
              const gap=fork.localToWorld(new T.Vector3(s*.12,-.50,-.28))
              const key=frontKey(Math.floor(gap.x/frontStep),Math.floor(gap.y/frontStep))
              assert.ok(!shape.cells.has(key)&&!base.cells.has(key),fork.name+' front gap stays open through the stock skin')
            }
            assert.ok(Math.abs(forks[1].box.getCenter(new T.Vector2()).x-forks[0].box.getCenter(new T.Vector2()).x)>.28,
              'front forks must be staggered laterally, not overlap in depth')
            assert.ok(s<0?forks[1].box.min.x<base.box.min.x-.25:forks[1].box.max.x>base.box.max.x+.25,
              'outer fork must extend beyond the stock fan extent')
          }
        }else if(role==='spotter'){
          const antenna=ornament.getObjectByName('antenna'),part=front(mesh,'antenna'),width=part.box.getSize(new T.Vector2()).x
          assert.deepEqual(antenna.position.toArray(),[0,1.28,0])
          assert.ok(part.box.min.y>base.box.max.y+.25,'entire T aerial must clear the elytra')
          assert.ok(width>.5&&width<.7,'T remains narrow, not another wing')
          assert.ok(shape.box.max.y>base.box.max.y+.65,'tall vertical signature')
          assert.ok(frontArea(part,exposed)>.025,'exposed T has occupied area, not just an outlier vertex')
          const g=mesh.geometry,bone=mesh.skeleton.bones.indexOf(antenna)
          let left=-Infinity,right=-Infinity
          for(let i=0;i<g.attributes.position.count;i++){
            assert.equal(g.attributes.alloy.getW(i),0,'mast ornament must be unlit metal')
            if(g.attributes.skinIndex.getX(i)!==bone)continue
            if(g.attributes.position.getX(i)<0)left=Math.max(left,g.attributes.position.getY(i))
            else right=Math.max(right,g.attributes.position.getY(i))
          }
          assert.ok(left-right>.12&&left-right<.16,'deliberately asymmetric aerial tips')
        }else{
          for(const s of [-1,1]){
            const wing=ornament.getObjectByName('healingWing'+s),part=front(mesh,wing.name)
            assert.deepEqual(wing.position.toArray(),[s*.26,.18,.23])
            assert.ok(part.box.max.y>base.box.max.y+.16,'both healing ribs clear the stock wings')
            assert.ok(frontArea(part,(x,y,key)=>exposed(x,y,key)&&y>base.box.max.y+.08)>.006,'exposed healing rib area')
          }
          assert.equal(frontArea(shape,(x,y)=>Math.abs(x)<.18&&y>base.box.max.y+.08),0,'healing U stays open above the shell')
        }
      }finally{a.dispose();stock.dispose()}
    }
    const weaver=silhouettes.weaver,spotter=silhouettes.spotter
    assert.ok(weaver.box.getSize(new T.Vector2()).x>spotter.box.getSize(new T.Vector2()).x*4)
    assert.ok(spotter.box.max.y>weaver.box.max.y+1.2)
  }
})

test('wind-up poses read as brace, heal, compress, lay, aim, fork and low twin blades',()=>{
  const checks={
    bulwark:b=>b.rotation.y>.13&&b.position.z<-.35,
    mender:b=>b.rotation.z>.45,
    runner:b=>b.rotation.x>.5&&b.scale.y<.8,
    weaver:b=>b.rotation.x<-.25,
    spotter:b=>b.rotation.x<-.12&&b.scale.y>1.05,
    jammer:b=>b.rotation.y<-.55,
    stalker:b=>b.rotation.y<-.3&&b.rotation.x<-.11
  }
  for(const role of roles){
    const a=createMonster(enemyRoles[role].family,undefined,role),ornament=layer(a)
    const name=role==='weaver'?'webArm1:0':structure[role].find(n=>!n.includes('-1'))
    const b=ornament.getObjectByName(name),before=b.quaternion.clone()
    sample(a,pose(role,{phase:'wind',progress:.96}))
    assert.ok(b.quaternion.angleTo(before)>.07,role+' has an articulated tell')
    assert.ok(checks[role](b),role+' distinctive wind-up')
    if(role==='stalker')assert.ok(a.root.getObjectByName('ear1').rotation.z<-.85)
    // Decorative motion must also join continuously at attack boundaries.
    for(const [from,to] of [['wind','strike'],['strike','recover'],['recover','move']]){
      sample(a,pose(role,{phase:from,progress:1}),1/60,2)
      const q=b.quaternion.clone(),p=b.position.clone(),s=b.scale.clone()
      sample(a,pose(role,{phase:to,progress:0}),1/60,2)
      assert.ok(b.quaternion.angleTo(q)<1e-7,role+' '+from+' rotation boundary')
      near(b.position,p);near(b.scale,s)
    }
    a.dispose()
  }
})

test('cloaking immediately hides every role/affix skin and lens, including the first frame',()=>{
  for(const role of roles)for(const affix of [undefined,...Object.keys(enemyAffixes)]){
    const a=createMonster(enemyRoles[role].family,undefined,role,affix),ornament=layer(a),mesh=ornament.children[0]
    sample(a,pose(role,{cloaked:true,element:'ember'}),1/120)
    assert.equal(ornament.visible,false);assert.equal(mesh.visible,false)
    assert.equal(a.root.getObjectByName('Radiant lens').visible,false)
    assert.ok(shader(a.root.children[0].material).uniforms.veil.value<.26,'hidden immediately, not after veil damping')
    for(let i=0;i<20;i++)sample(a,pose(role,{cloaked:false}),1/60,i/60)
    assert.equal(ornament.visible,true);assert.equal(mesh.visible,true)
    assert.equal(a.root.getObjectByName('Radiant lens').visible,true)
    sample(a,pose(role,{phase:'dead',progress:.47,hp:0}))
    assert.equal(ornament.visible,true)
    sample(a,pose(role,{phase:'dead',progress:.48,hp:0}))
    assert.equal(ornament.visible,false)
    a.dispose()
  }
})

test('role armour and the low stalker stance never move the authoritative weak anchor',()=>{
  const actual=new T.Vector3(),expected=new T.Vector3()
  for(const role of roles){
    const a=createMonster(enemyRoles[role].family,undefined,role)
    for(const phase of ['spawn','move','wind','strike','recover','stun'])for(const progress of [0,.22,.65,1]){
      const p=pose(role,{phase,progress,x:3,y:2,z:-6,yaw:.73,impact:1,hitstopEnabled:true})
      const before={...p}
      sample(a,p,1/120,progress)
      const w=target(p).weak
      expected.set(w.x,w.y,w.z)
      near(a.root.getObjectByName('focus').getWorldPosition(actual),expected)
      assert.deepEqual(p,before)
      assert.deepEqual(a.root.position.toArray(),[3,2,-6])
      assert.equal(a.root.rotation.y,-.73)
    }
    a.dispose()
  }
})

test('private bounded element uniforms drive sparse flow, veins and crystals without repainting metal',()=>{
  const a=createMonster('hound',undefined,'runner'),b=createMonster('hound',undefined,'runner')
  const main=shader(a.root.children[0].material),extra=shader(layer(a).children[0].material),other=shader(b.root.children[0].material)
  const uniform=main.uniforms.elementState,value=uniform.value
  assert.notEqual(uniform,other.uniforms.elementState)
  assert.match(main.fragmentShader,/if\(speck<veil\)discard/)
  assert.match(main.fragmentShader,/float rim=/)
  assert.match(main.fragmentShader,/spark\.y\*\(\.134\+rim\*\.79\)/)
  assert.match(main.fragmentShader,/metalnessFactor=vAlloy\.y/)
  assert.match(main.fragmentShader,/1\.-smoothstep\(\.05,\.5,vAlloy\.w\)/)
  assert.match(main.fragmentShader,/localEmber\*\.12/)
  assert.match(main.fragmentShader,/localFrost\*\.22/)
  assert.match(main.fragmentShader,/min\(vein,branch\)/)
  assert.match(main.fragmentShader,/abs\(cell\.x\+cell\.y-\.36\)/)
  for(const [i,element] of ['ember','shock','frost'].entries()){
    for(let tick=0;tick<40;tick++){
      sample(a,pose('runner',{element}),1/60,100+tick/60)
      assert.ok(value.x>=0&&value.y>=0&&value.z>=0&&value.x+value.y+value.z<=1+1e-12)
      assert.equal(main.uniforms.elementState,uniform)
      assert.equal(uniform.value,value)
      assert.deepEqual(extra.uniforms.elementState.value.toArray(),value.toArray())
    }
    assert.ok(value.getComponent(i)>.999)
  }
  assert.deepEqual(other.uniforms.elementState.value.toArray(),[0,0,0,0])
  for(let tick=0;tick<100;tick++)sample(a,pose('runner',{element:'unknown'}),1/60,tick/60)
  assert.ok(value.x+value.y+value.z<1e-8)
  sample(a,pose('runner',{element:'frost',elementStrength:5}),.12,8193)
  assert.ok(value.z>0&&value.z<=1);assert.equal(value.w,1)
  for(let tick=0;tick<100;tick++)sample(a,pose('runner',{element:'frost',elementStrength:-1}),1/60)
  assert.ok(value.z<1e-8)
  const standIn={elementUniform:{value:new T.Vector4(0,0,0,0)}}
  updateElementState(standIn,{element:'ember'},NaN,Infinity)
  assert.deepEqual(standIn.elementUniform.value.toArray(),[0,0,0,0])
  a.dispose();b.dispose()
})

test('38 ms hitstop is visual-only, opt-out capable, and constant impact cannot re-arm it',()=>{
  const a=createMonster('hound',undefined,'runner'),tail=a.root.getObjectByName('tail0')
  const spine=layer(a).getObjectByName('burningSpine0'),actual=new T.Vector3()
  const p=pose('runner',{phase:'wind',progress:.2,impact:1,hitstopEnabled:true})
  sample(a,p,.005,.01)
  const stopped=tail.quaternion.clone(),stoppedSpine=spine.quaternion.clone()
  for(let tick=1;tick<=7;tick++){
    const next={...p,progress:.8,x:tick,z:-tick,element:'shock'}
    sample(a,next,.005,.01+tick*.005)
    assert.ok(tail.quaternion.angleTo(stopped)<1e-7)
    assert.ok(spine.quaternion.angleTo(stoppedSpine)<1e-7)
    const w=target(next).weak
    near(a.root.getObjectByName('focus').getWorldPosition(actual),new T.Vector3(w.x,w.y,w.z))
    assert.deepEqual(a.root.position.toArray(),[tick,0,-tick])
    assert.equal(shader(a.root.children[0].material).uniforms.spark.value.y,1)
  }
  sample(a,{...p,progress:.8},.005,.05)
  assert.ok(tail.quaternion.angleTo(stopped)>.01,'resumes after 40 ms despite impact remaining one')
  assert.ok(spine.quaternion.angleTo(stoppedSpine)>.1)
  sample(a,{...p,impact:0},.005,.055)
  sample(a,p,.005,.06)
  const second=tail.quaternion.clone()
  sample(a,{...p,progress:.9},.005,.065)
  assert.ok(tail.quaternion.angleTo(second)<1e-7,'new event arms another short hold')
  sample(a,{...p,progress:.9,hitstopEnabled:false},.005,.07)
  assert.ok(tail.quaternion.angleTo(second)>.01,'opt-out immediately releases the visual pose')
  sample(a,{...p,progress:.5},.005,.075)
  assert.ok(tail.quaternion.angleTo(second)>.01,'re-enable with stale impact is not a fresh event')
  a.dispose()
})

test('role cache reuses geometry, owns private rig/materials, and disposes once without harming peers',()=>{
  for(const role of roles){
    const family=enemyRoles[role].family,a=createMonster(family,undefined,role,'plated'),b=createMonster(family,undefined,role,'plated')
    const root=layer(a),m=root.children[0],n=layer(b).children[0],scene=new T.Group()
    scene.add(a.root)
    assert.equal(m.geometry,n.geometry);assert.notEqual(m.skeleton,n.skeleton);assert.notEqual(m.material,n.material)
    const geometry=m.geometry,material=m.material,skeleton=m.skeleton,base=a.root.children[0].material
    let materials=0,baseMaterials=0,geometries=0
    material.addEventListener('dispose',()=>materials++)
    base.addEventListener('dispose',()=>baseMaterials++)
    geometry.addEventListener('dispose',()=>geometries++)
    for(let i=0;i<100;i++)sample(a,pose(role,{phase:'wind',progress:i/100,element:'frost'}),1/60,i/60)
    assert.equal(m.geometry,geometry);assert.equal(m.material,material);assert.equal(m.skeleton,skeleton)
    a.dispose();a.dispose()
    assert.equal(materials,1);assert.equal(baseMaterials,1);assert.equal(geometries,0)
    assert.equal(a.root.parent,null);assert.equal(root.parent,null)
    sample(b,pose(role,{phase:'strike',progress:.3}))
    assert.ok(n.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
    b.dispose()
  }
})

test('all guardian regalia and the fourth statue stay intact; unknown/stock roles are safe',()=>{
  const names=['Dune Jackal · scorpion mail','Sea Queen · split mantle','Forge King · anvil yoke']
  for(const [aspect,spec] of guardians.entries()){
    const a=createMonster('titan',aspect,'bulwark','volatile')
    assert.equal(a.root.scale.x,spec.size)
    if(aspect<3)assert.ok(a.root.getObjectByName(names[aspect]))
    else{assert.ok(a.root.getObjectByName('hammer1'));assert.ok(a.root.getObjectByName('gear'))}
    let roleLayers=0
    a.root.traverse(o=>{if(o.name.startsWith('Role · '))roleLayers++})
    assert.equal(roleLayers,0,'guardian armour is not replaced with normal role ornaments')
    a.dispose()
  }
  for(const role of ['hound','unknown','bulwark']){
    const a=createMonster('hound',undefined,role)
    sample(a,pose('runner'))
    assert.equal(a.root.getObjectByName('Role · '+role),undefined)
    const w=weakSpot('hound',pose('runner'))
    near(a.root.getObjectByName('focus').getWorldPosition(new T.Vector3()),new T.Vector3(w.x,w.y,w.z))
    a.dispose()
  }
})
