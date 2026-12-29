import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {aim,EYE,point} from '../shared/rules.js'
import {guns} from '../shared/weapons.js'
import {deployDistance,volleyStep} from '../shared/reticle.js'
import {weak} from '../shared/target.js'
import {sightData,rayGuides,hasFieldSight} from '../src/field-sights.js'
import {Kick} from '../src/motion.js'
import {Overlay} from '../src/overlay.js'

const open={w:80,d:80,blocks:[]}
const blocked={...open,blocks:[{x:0,y:0,z:-4,w:3,d:.5,h:6}]}
const mob=(x,z,extra={})=>({id:6,x,z,y:0,hp:100,kind:'guard',yaw:Math.PI,phase:'move',progress:.3,...extra})
const seat=id=>({id:7,gun:0,loadout:[id,0,2],ammo:[guns[id].mag,10,8],x:0,y:0,z:0,yaw:0,pitch:0,shots:0,
  flash:0,hp:100,vx:0,vz:0,refire:0,swap:0,reload:0,ads:false})
const mark=(mode,extra={})=>({id:1,by:7,mode,x:0,y:EYE,z:-7,r:3,life:.85,...extra})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`)

test('hive cells count only own active visible needles and point at up to three aim-cone targets',()=>{
  const p=seat(12)
  const state={mobs:[mob(0,-15),mob(1,-12),mob(2,-10),mob(3,-12),mob(0,-7,{cloaked:true}),
    mob(0,-13,{hp:0}),mob(0,-9,{post:1}),mob(40,-8),mob(0,-48)],
    traces:[mark('sting',{r:2}),mark('sting',{r:6,by:8}),mark('sting',{life:0}),mark('brand')]}
  const data=sightData(guns[12],p,state,open)
  assert.equal(data.count,2)
  assert.deepEqual(data.targets.map(t=>t.pos.x),[0,1,2])
  state.traces.push(mark('sting',{r:5}))
  assert.equal(sightData(guns[12],p,state,open).count,6)
  assert.equal(sightData(guns[12],p,state,blocked).count,0)
  p.yaw=Math.PI
  assert.deepEqual(sightData(guns[12],p,state,open).targets,[])
})

test('deployed reticles follow actual camera, cover, map edges, hard caps and horizontal shield placement',()=>{
  const p=seat(13),o=point(p,EYE),forward=aim(0)
  close(deployDistance(open,o,forward,false),9)
  close(deployDistance(blocked,o,forward,false),3.12)
  for(const side of [-1,1]){
    close(deployDistance(open,{...o,x:side*77},aim(side*Math.PI/2),false),2.8)
    close(deployDistance(open,{...o,z:side*78},aim(side<0?0:Math.PI),true),1.8)
  }
  p.pitch=.8
  const state={traces:[mark('sentry'),mark('sentry',{by:2})]}
  const tower=sightData(guns[13],p,state,open)
  close(tower.deployment.y,EYE+9*Math.sin(.8))
  state.traces.push(mark('sentry'))
  assert.equal(sightData(guns[13],p,state,open).deployment,undefined)
  const screen=sightData(guns[15],p,state,open)
  close(screen.deployment.y,EYE);close(screen.deployment.z,-3.25)
  state.traces.push(mark('bulwark',{left:2}))
  assert.equal(sightData(guns[15],p,state,open).full,true)
  state.traces=[]
  p.z=-2.8
  assert.equal(sightData(guns[15],p,state,blocked).deployment,undefined)
})

test('fan and volley guides project the same yaw steps as shots at high pitch and during zoom',()=>{
  const p=seat(15),eye=point(p,EYE)
  for(const arrows of [true,false])for(const ads of [true,false])for(const pitch of [-1.1,0,.38]){
    Object.assign(p,{ads,pitch,yaw:1.5})
    const cam=new T.PerspectiveCamera(ads?46:74,16/9,.05,250)
    cam.rotation.set(p.pitch,-p.yaw,.048,'YXZ')
    cam.position.copy(eye);cam.updateMatrixWorld()
    const project=o=>new T.Vector3().copy(o).project(cam)
    const rays=rayGuides(p,arrows,eye,project)
    assert.equal(rays.length,4)
    const step=arrows?.097:ads?.041:.13
    assert.equal(volleyStep(arrows,ads),step)
    rays.forEach((q,i)=>{
      const shot=q.unproject(cam).sub(cam.position).normalize()
      const d=aim(p.yaw+[-2,-1,1,2][i]*step,p.pitch)
      close(shot.distanceTo(d),0)
    })
  }
})
test('longbow draw and critical cue cannot see through cover or a cloaked enemy',()=>{
  const p=seat(14),e=mob(0,-12),head=weak(e)
  const state={mobs:[e],traces:[]}
  p.yaw=Math.atan2(head.x,-head.z)
  p.pitch=Math.atan2(head.y-EYE,Math.hypot(head.x,head.z))
  p.charging=true;p.weaponCharge=1
  const data=sightData(guns[14],p,state,open)
  assert.ok(data.weak&&data.draw===1)
  assert.equal(sightData(guns[14],p,state,blocked).weak,false)
  e.cloaked=true
  assert.equal(sightData(guns[14],p,state,open).weak,false)
  p.charging=false
  assert.equal(sightData(guns[14],p,state,open).draw,0)
})

test('brand fuse uses earliest exposed mark and twins distinguish side, radius, stacks and available ammo',()=>{
  const p=seat(16),state={traces:[mark('brand'),mark('brand',{life:.25}),mark('brand',{life:.1,by:2})],mobs:[]}
  const brand=sightData(guns[16],p,state,open)
  assert.equal(brand.visible.length,2);close(brand.fuse,.4)
  const gunslinger=seat(17)
  state.traces.push(mark('twin',{r:5}))
  const check=()=>sightData(guns[17],gunslinger,state,open)
  assert.ok(check().ready);assert.equal(check().count,5)
  gunslinger.shots++
  assert.equal(check().hand,1)
  gunslinger.shots++;gunslinger.ammo[0]=2
  assert.equal(check().hand,-1);assert.equal(check().ready,false)
  assert.equal(sightData(guns[17],gunslinger,state,blocked).count,0)
  assert.equal(sightData(guns[17],gunslinger,state,blocked).obstructed,true)
  state.traces.at(-1).z=-10
  assert.equal(check().count,0)
  state.mobs.push(mob(0,-7))
  assert.ok(check().near)
})
test('a full bow draw has stronger, fully compensable recoil than a tap',()=>{
  const rise=charge=>{
    const k=new Kick()
    k.fire({pitch:0,charge},guns[14])
    const y=k.y
    k.compensate(-k.x,-k.y)
    k.update(1)
    assert.equal(k.x,0);assert.equal(k.y,0)
    return y
  }
  close(rise(1),rise(0)*3)
})

test('all six live overlay paths are distinct, restore the canvas stack and yield labels to incoming danger',()=>{
  let depth=0,labels=[],shapes=[]
  const c=new Proxy({save(){depth++},restore(){depth--},fillText(s){labels.push(s)},measureText(){return {width:24}}},{
    get:(o,k)=>o[k]??((...args)=>{
      for(const val of args)if(typeof val==='number')assert.ok(Number.isFinite(val))
      if(k==='moveTo'||k==='arc')shapes.push([k,...args])
    })
  })
  const overlay=new Overlay({getContext:()=>c})
  overlay.w=1280;overlay.h=720;overlay.radar=()=>{}
  const cam=new T.PerspectiveCamera(70,16/9,.05,250)
  cam.position.set(0,20+EYE,0);cam.updateMatrixWorld()
  const samples=new Set()
  assert.deepEqual(guns.filter(hasFieldSight).map(g=>g.id),[12,13,14,15,16,17])
  for(let id=12;id<=17;id++){
    const p={...seat(id),y:20,ads:true,charging:id===14,weaponCharge:1}
    const modes=['sting','sentry','frost-wire','bulwark','brand','twin']
    const state={time:0,zone:0,mobs:[],players:[p],hazards:[],shots:[],drops:[],total:6,fallen:0,
      traces:[mark(modes[id-12],{y:p.y+EYE,left:3})],phase:'play',expedition:{markers:[]}}
    for(const warning of ['', '立即起跳']){
      overlay.warning=warning;labels=[];shapes=[]
      overlay.draw(state,p,cam,1,1/60,0,{})
      assert.equal(depth,0)
      assert.equal(labels.length,warning?0:1,guns[id].name)
      samples.add(JSON.stringify(shapes))
    }
  }
  assert.equal(samples.size,6)
})
