// Headless rig and collision regression checks. Run with node --test tests/beast.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {beasts,moves} from '../shared/rules.js'
import {between,cast,target} from '../shared/target.js'
import {guardians} from '../shared/guardians.js'
import {createMonster} from '../src/monsters.js'
import {actionCurve,bodyLift,contacts,weakSpot} from '../src/beasts/targets.js'

const attacks={hound:['pounce'],guard:['slash'],wing:['shot'],ray:['lance'],hawk:['strafe'],titan:['slam','sweep','rain']}
const kinds=Object.keys(attacks)
const vector=()=>new T.Vector3()
function sample(kind,m={}){
  return {id:23,kind,phase:'move',action:attacks[kind][0],side:1,progress:0,seed:138,
    x:0,y:kind==='wing'?1.63:kind==='ray'?2.46:kind==='hawk'?3.1:0,z:0,yaw:0,vx:0,vz:0,hp:1,impact:0,...m}
}
function animate(actor,p,dt=1/60,time=0){
  actor.root.position.set(p.x,p.y,p.z)
  actor.root.rotation.y=-p.yaw
  actor.update(p,dt,time)
  actor.root.updateMatrixWorld(true)
}

test('one reusable indexed skin per species, private skeleton and flash uniforms per instance',()=>{
  for(const kind of kinds){
    const a=createMonster(kind),b=createMonster(kind)
    const [m]=a.root.children,[n]=b.root.children
    const g=m.geometry,bones=m.skeleton.bones
    assert.equal(m.isSkinnedMesh,true)
    assert.equal(g,n.geometry)
    assert.notEqual(m.material,n.material)
    assert.notEqual(m.skeleton,n.skeleton)
    assert.notEqual(bones[0],n.skeleton.bones[0])
    assert.ok(bones.length>=24&&bones.length<=72)
    assert.ok(g.index.count/3>=10000&&g.index.count/3<=30000)
    assert.equal(g.groups.length,0)
    for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
    const {position,skinWeight,skinIndex}=g.attributes
    for(let i=0;i<position.count;i++){
      const w=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
      assert.ok(Math.abs(w-1)<1e-6)
      assert.ok(skinIndex.getX(i)<bones.length&&skinIndex.getY(i)<bones.length)
    }
    a.dispose()
    animate(b,sample(kind))
    b.dispose()
  }
})

test('interpolated 20 Hz snapshots, hit flinches and turns keep the visible lens in the server weak sphere',()=>{
  const map={blocks:[]},origin=new T.Vector3(-2,1.59,8)
  for(const kind of kinds){
    const a=createMonster(kind)
    const focus=a.root.getObjectByName('focus'),glow=a.root.getObjectByName('Radiant lens')
    const prior=vector(),actual=vector(),beam=vector()
    let time=0
    for(const action of attacks[kind])for(const side of [-1,1]){
      let prev
      for(const phase of ['spawn','move','wind','strike','recover','stun']){
        const n=Math.ceil((moves[action][phase]||.65)*20)
        for(let i=0;i<=n;i++){
          const t=time+1/20
          const next=sample(kind,{phase,action,side,progress:i/n,seed:959,elite:side===1,
            yaw:Math.atan2(Math.sin(3*t),Math.cos(3*t)),x:Math.sin(2*t)*3,z:-4+Math.cos(t)*4,
            vx:6*Math.cos(2*t),vz:-4*Math.sin(t),impact:i%7===0?1:0})
          for(const u of [.23,.69,1]){
            const p=between(prev,next,u),aim=target(p)
            animate(a,p,1/60,time+u/20)
            const w=aim.weak
            prior.set(w.x,w.y,w.z)
            assert.ok(focus.getWorldPosition(actual).distanceTo(prior)<1e-7)
            assert.ok(glow.getWorldPosition(actual).distanceTo(prior)<w.r)
            beam.subVectors(actual,origin).normalize()
            const hit=cast(origin,beam,map,[aim])
            assert.equal(hit.id,p.id)
            assert.equal(hit.critical,true)
            assert.ok(Math.abs(aim.y-p.y-bodyLift(kind,p))<1e-7)
          }
          prev=next;time=t
        }
      }
    }
    a.dispose()
  }
})

test('directional body reactions leave live weak points exact and do not accumulate',()=>{
  for(const kind of kinds){
    const actor=createMonster(kind),baseline=createMonster(kind)
    const focus=actor.root.getObjectByName('focus'),actual=vector(),expected=vector()
    let changed=false
    for(let frame=0;frame<180;frame++){
      const time=frame/60,p=sample(kind,{phase:'wind',progress:.4,yaw:time*.6})
      if(frame<60&&frame%9===0)actor.react({direction:{x:1,y:.1,z:-.5},crit:frame%18===0})
      animate(actor,p,1/60,time);animate(baseline,p,1/60,time)
      const w=target(p).weak;expected.set(w.x,w.y,w.z)
      assert.ok(focus.getWorldPosition(actual).distanceTo(expected)<1e-7)
      assert.deepEqual(actor.root.position.toArray(),[p.x,p.y,p.z])
      const bones=actor.root.children[0].skeleton.bones,stock=baseline.root.children[0].skeleton.bones
      for(let i=0;i<bones.length;i++){
        const delta=bones[i].quaternion.angleTo(stock[i].quaternion)
        if(frame<60&&delta>.01)changed=true
        if(frame>100)assert.ok(delta<1e-6,kind+': '+bones[i].name)
      }
    }
    if(['hound','guard','titan'].includes(kind))assert.ok(changed,kind)
    actor.react({direction:{x:NaN,y:0,z:0}})
    animate(actor,sample(kind),1/60,4)
    assert.ok(actor.root.children[0].skeleton.bones.every(b=>b.quaternion.toArray().every(Number.isFinite)))
    actor.dispose();baseline.dispose()
    actor.react({direction:{x:1,y:0,z:0}})
  }
})

test('each scaled guardian lens follows its authoritative weak point throughout every signature attack',()=>{
  for(const [aspect,form] of guardians.entries()){
    const actor=createMonster('titan',aspect)
    const lens=actor.root.getObjectByName('Radiant lens'),focus=actor.root.getObjectByName('focus')
    const actions=new Set([...form.moves,...[[],[],['wheel'],['eclipse']][aspect]])
    let time=0
    const expected=vector(),actual=vector(),dir=vector()
    for(const action of actions)for(const side of [-1,1]){
      let prev
      for(const phase of ['move','wind','strike','recover','stun']){
        const count=Math.ceil((moves[action][phase]||.66)*20)
        for(let i=0;i<=count;i++){
          time+=.05
          const base=6,alt=aspect===1?3.25+.68*Math.sin(1.6*time):0
          const next=sample('titan',{aspect,action,phase,side,progress:i/count,base,y:base+alt,
            x:3,z:-56,yaw:Math.atan2(Math.sin(time),Math.cos(time)),impact:i%9?0:1})
          for(const alpha of [1/3,2/3,1]){
            const pose=between(prev,next,alpha),aim=target(pose),w=aim.weak
            animate(actor,pose,1/60,time+alpha/20)
            expected.set(w.x,w.y,w.z)
            assert.ok(focus.getWorldPosition(actual).distanceTo(expected)<1e-6,form.name+action)
            assert.ok(lens.getWorldPosition(actual).distanceTo(expected)<w.r)
            const origin=new T.Vector3(pose.x+Math.sin(pose.yaw)*19,base+1.59,pose.z-Math.cos(pose.yaw)*19)
            dir.subVectors(actual,origin).normalize()
            assert.ok(cast(origin,dir,{blocks:[]},[aim])?.critical,form.name+action+phase)
          }
          prev=next
        }
      }
    }
    actor.dispose()
  }
})

test('the physical glowing face meets its aim point and the moving soles clear the floor',()=>{
  const v=vector()
  for(const kind of kinds){
    const a=createMonster(kind),m=a.root.children[0]
    const {skinIndex,alloy}=m.geometry.attributes
    const glass=[],feet=[]
    for(let i=0;i<skinIndex.count;i++){
      const bone=m.skeleton.bones[skinIndex.getX(i)]
      if(bone.name==='focus'&&alloy.getW(i)>2.7)glass.push(i)
      if(bone.name.startsWith('foot'))feet.push(i)
    }
    assert.ok(glass.length>0)
    animate(a,sample(kind,{phase:'wind',progress:.93}))
    const inverse=a.root.getObjectByName('focus').matrixWorld.clone().invert()
    const lens=new T.Box3()
    for(const i of glass)lens.expandByPoint(m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).applyMatrix4(inverse))
    const center=lens.getCenter(v)
    assert.ok(Math.hypot(center.x,center.y,lens.min.z)<.005)
    if(kind!=='wing'&&kind!=='ray'&&kind!=='hawk'){
      const speed=beasts[kind].speed
      for(let i=0;i<100;i++){
        animate(a,sample(kind,{seed:49,z:-speed*i/60,vz:-speed}),1/60,i/60)
        let min=Infinity
        for(const j of feet)min=Math.min(min,m.getVertexPosition(j,v).y)
        assert.ok(min>=-.002&&min<.028,kind+' floor clearance '+min)
      }
    }
    a.dispose()
  }
})

test('attacks join continuously at wind, strike and recovery boundaries',()=>{
  for(const kind of kinds)for(const action of kind==='guard'?['slash','wheel']:attacks[kind])for(const side of [-1,1]){
    const phases=['move','wind','strike','recover','move']
    for(let i=1;i<phases.length;i++){
      const a=sample(kind,{phase:phases[i-1],progress:1,action,side})
      const b={...a,phase:phases[i],progress:0}
      const c=actionCurve(kind,a),d=actionCurve(kind,b)
      for(const key of ['charge','drive','contact','recoil','jump','slump'])
        assert.ok(Math.abs(c[key]-d[key])<1e-8,action+' boundary '+key)
      const m=weakSpot(kind,a),n=weakSpot(kind,b)
      assert.ok(Math.hypot(m.x-n.x,m.y-n.y,m.z-n.z)<1e-8)
    }
    for(const progress of contacts[action]||[]){
      const c=actionCurve(kind,{action,phase:'strike',progress,side})
      assert.equal(contacts[action].length>1?c.recoil:c.contact,1)
    }
  }
  assert.equal(bodyLift('hound',{phase:'strike',progress:.37}),.88)
  assert.equal(bodyLift('hound',{phase:'strike',progress:.74}),0)
})

test('sickle and sweep cross the target on contact, both hammers meet the floor on slam',()=>{
  for(const [kind,action] of [['guard','slash'],['titan','sweep'],['titan','slam']])for(const side of [-1,1]){
    const a=createMonster(kind),[m]=a.root.children
    const at=contacts[action][0]
    const strike=progress=>animate(a,sample(kind,{action,phase:'strike',progress,side}))
    for(let t=0;t<at-.06;t+=1/60)strike(t)
    if(action==='slam'){
      strike(at)
      const {skinIndex}=m.geometry.attributes
      const low=[Infinity,Infinity],v=vector()
      const ids=m.skeleton.bones.map(b=>['hammer-1','hammer1'].indexOf(b.name))
      for(let i=0;i<skinIndex.count;i++){
        const key=ids[skinIndex.getX(i)]
        if(key>=0)low[key]=Math.min(low[key],m.getVertexPosition(i,v).y)
      }
      for(const y of low)assert.ok(Math.abs(y)<.05,'hammer height '+y)
    }else{
      const hand=a.root.getObjectByName('hand'+(kind==='guard'?1:side))
      const tip=t=>{
        strike(t)
        return hand.localToWorld(kind==='guard'?new T.Vector3(0,-.265,-1.156):new T.Vector3(0,0,-1.492))
      }
      const pre=tip(at-.06),hit=tip(at),post=tip(at+.06)
      assert.ok(pre.x*side>.45&&post.x*side<-.45)
      assert.ok(Math.abs(hit.x)<.05&&hit.y>.95&&hit.y<2&&hit.z<-1.75)
    }
    a.dispose()
  }
})

test('world-space stances stay planted and armatures avoid sudden flips at 30, 60 and 120 Hz',()=>{
  for(const hz of [30,60,120])for(const kind of kinds)for(const action of attacks[kind])for(const side of [-1,1]){
    const a=createMonster(kind),bones=a.root.children[0].skeleton.bones
    const prior=bones.map(()=>({q:new T.Quaternion(),v:vector()}))
    const footH={guard:.102,hound:.082,titan:.243}[kind]
    const speed=beasts[kind].speed,dt=1/hz
    let time=0,worst=0,contacts=0
    const v=vector()
    for(const phase of ['move','wind','strike','recover']){
      const n=Math.ceil((moves[action][phase]||2)*hz)
      for(let i=0;i<=n;i++){
        const p=sample(kind,{phase,progress:i/n,action,side,
          z:phase==='move'?(n-i)*speed*dt:0,vz:phase==='move'?-speed:0})
        animate(a,p,dt,time)
        for(let j=0;j<bones.length;j++){
          const b=bones[j],last=prior[j]
          v.setFromMatrixPosition(b.matrixWorld)
          assert.ok(Number.isFinite(v.x+v.y+v.z))
          if(time)worst=Math.max(worst,b.quaternion.angleTo(last.q))
          if(phase==='move'&&b.name.startsWith('foot')&&time>.4&&v.y<footH+.006&&last.v.y<footH+.006){
            assert.ok(Math.hypot(v.x-last.v.x,v.z-last.v.z)<.005,kind+' foot slipped')
            contacts++
          }
          last.v.copy(v);last.q.copy(b.quaternion)
        }
        time+=dt
      }
    }
    if(footH)assert.ok(contacts>hz*.43)
    assert.ok(worst*hz<36,action+' peak angular speed '+worst*hz)
    a.dispose()
  }
})

test('a mid-attack kill preserves the last pose before collapse, without changing the scene transform',()=>{
  for(const kind of kinds){
    const a=createMonster(kind),bones=a.root.children[0].skeleton.bones
    const p=sample(kind,{phase:'strike',progress:.37,x:3,z:1,yaw:1.37})
    animate(a,p)
    const before=bones.map(b=>b.matrixWorld.clone())
    const root=a.root.matrixWorld.clone()
    for(let i=0;i<=45;i++){
      animate(a,{...p,phase:'dead',progress:i/45,hp:0},1/60,i/60)
      assert.ok(root.equals(a.root.matrixWorld))
      for(let j=0;j<bones.length;j++){
        const v=bones[j].matrixWorld.elements
        assert.ok(v.every(Number.isFinite))
        if(!i)assert.ok(v.every((x,k)=>Math.abs(x-before[j].elements[k])<1e-6))
      }
    }
    assert.ok(a.root.getObjectByName('base').scale.x<.01)
    assert.equal(a.root.getObjectByName('Radiant lens').visible,false)
    a.dispose()
  }
})
