import * as T from 'three'
import {vec,node,mix,clamp,smooth,swing} from './forge.js'
import {weapon,tracks} from './weapons.js'
import {glove} from './gloves.js'
import {ejector} from './ejection.js'

const loadDrop=[.364,.403,.389],speed=[43,28,33]
const impulse=[.046,.115,.079],thrust=[.041,.084,.07]
const spring=(dt,w,t,v)=>{
  const a=v+t*w,k=Math.exp(-w*dt)
  return [(t+a*dt)*k,(v-a*w*dt)*k]
}

export function createArms(){
  const root=node('hands'),muzzle=vec(),guns=tracks.map((_,i)=>weapon(i))
  for(const g of guns){
    root.add(g.root);g.root.visible=false
    g.rotor.material=g.rotor.material.clone()
  }
  const glow=new T.Color()
  const support=glove(root,-1),trigger=glove(root,1),eject=ejector(root)
  const target=vec(),hold=vec(),magHold=vec()
  const roll=new T.Quaternion(),gripRot=new T.Quaternion(),looseRot=new T.Quaternion()
  const euler=new T.Euler()
  let last=-1,prevSwap=0,shot=-1,since=10,phase=0,tilt=0,motion=0,dx=0,dy=0,kick=0,velocity=0
  let dash=0,land=0,pending=false

  function update(p,dt,time){
    const aim=clamp(p.ads||0),sw=clamp(p.swap||0),move=clamp(p.move||0),stride=(p.stride||0)*1.99
    // Gameplay switches immediately. Exchange models only once the old
    // receiver is below the screen, or if a delayed frame skipped the dip.
    const next=p.gun||0
    const i=last>=0&&sw>0&&sw<.94&&sw>=prevSwap?last:next
    const g=guns[i],spec=g.spec,gun=g.root,weight=spec.mass
    const aspect=p.aspect||1.78,r=clamp(p.reload||0)
    prevSwap=sw
    dt=clamp(dt,0,.08)
    if(last!==i){
      for(const v of guns)v.root.visible=g===v
      last=i;kick=velocity=0;since=10;shot=p.fire;pending=false
    }
    const fired=p.fire>shot
    shot=p.fire
    if(fired){
      since=0
      pending=i!==2
      velocity+=speed[i]*Math.E*(p.recoil||1)
      phase+=(i===1?Math.PI/2:1.2566)
    }
    since+=dt
    ;[kick,velocity]=spring(fired?Math.min(.021,dt):dt,speed[i],kick,velocity)
    const recoil=Math.min(1.23,kick)
    const k=1-Math.exp(-dt*(14/weight))
    dx+=k*(clamp(p.dx||0,-4.3,4.3)-dx);dy+=k*(clamp(p.dy||0,-3.6,3.6)-dy)
    motion+=k*(clamp((p.vy||0)*.14,-1,1)-motion)
    tilt+=k*(clamp(p.strafe||0,-1,1)-tilt)
    dash+=(1-Math.exp(-dt*32))*(clamp(p.dash||0)*(1-aim)-dash)
    land+=(1-Math.exp(-dt*46))*(clamp(p.land||0)-land)
    const load=swing(0,.24,.69,1,r),extract=swing(.221,.475,.515,.72,r),reach=swing(.03,.23,.705,.92,r)
    const drive=swing(.681,.738,.76,.846,r),chamber=swing(.776,.859,.87,.935,r)
    const settle=swing(.846,.942,.952,1,r)
    const walk=Math.sin(stride)*move,heel=Math.cos(stride*2+.24)*move
    const quiet=(1-aim)**1.32,breath=Math.sin(time*2.48)*.0036
    const [x,y,z]=spec.hip
    const narrow=clamp((aspect-.45)/.72),px=mix(x*.51,x,narrow)
    gun.position.set(
      mix(px,0,aim)+quiet*(walk*.012+tilt*.011-dx*.005+breath)-load*.084+drive*.011-sw*.062-dash*.095,
      mix(y,-spec.sight,aim)+quiet*(heel*.009+breath+.004*move-.01*motion-dy*.004-land*.034)+load*.056-drive*.019-settle*.018-sw*.388-dash*.088,
      mix(z-.058*(1-narrow),spec.z,aim)+quiet*(Math.sin(stride*2)*move*.006+land*.022)+recoil*thrust[i]*(1-aim*.46)-load*.064-extract*.02+drive*.033+sw*.05+dash*.044)
    const yaw=mix(.208,.147,narrow)
    gun.rotation.set(
      quiet*(.088+heel*.012+motion*.049+land*.093-dy*.012)+recoil*impulse[i]*(1-.92*aim)+load*.216+drive*.083-settle*.092-sw*.28+dash*.085,
      quiet*(yaw+walk*.016+dx*.013+tilt*.028)+recoil*.009*Math.sin(phase)*quiet+load*.36+extract*.044-sw*.156+dash*.48,
      quiet*(-.092-.059*tilt+.033*walk+.018*dx)+recoil*.038*Math.sin(phase)*(1-aim*.64)-load*(i===2?.874:1.02)+drive*.145+settle*.13+sw*.48+dash*.51,'YXZ')
    // Position and rotation converge exactly at the sight at rest. Recoil is
    // predominantly axial in ADS, so the optic remains usable throughout.
    const align=smooth(.47,.965,aim)*(1-smooth(0,.35,sw+load))
    if(align){
      target.set(0,spec.sight,spec.glass).applyQuaternion(gun.quaternion).add(gun.position)
      gun.position.x-=align*target.x;gun.position.y-=align*target.y
    }
    g.focus(aim)
    g.barrel.position.z=(i===1?.051:.029)*recoil
    const pump=i===1?swing(.045,.202,.245,.409,since):0
    g.bolt.position.z=(i===1?.107*pump+.092*chamber:.062*recoil+.079*chamber)
    const elapsed=since-(i===1?.137:.022)
    eject(gun,i,aim,phase,pending?elapsed:-1,dt)
    if(elapsed>=0)pending=false
    g.rotor.rotation.z=phase-.86*recoil+time*.34+2.79*chamber
    if(i===next){
      g.rotor.material.emissive.copy(glow.set(p.color)).multiplyScalar(.24+.24*(p.wind||0))
      g.gauge(p.ammo??spec.count,p.capacity||spec.count)
    }
    g.mag.position.set(-extract*.031,-.097-extract*loadDrop[i]+drive*.014,spec.mag+.079*extract)
    g.mag.rotation.set(.09+.36*extract,extract*.24,-.17*extract)
    hold.set(i===1?-.028:0,i===1?-.01:0,spec.support+(i===1?g.bolt.position.z:0))
    gripRot.setFromEuler(euler.set(.01,-.035,-.058))
    // The support hand takes the magazine with it, then returns to the
    // moving pump or fore-end. The parabolic lift clears the receiver.
    magHold.set(.01,.012,-.01).applyQuaternion(g.mag.quaternion).add(g.mag.position)
    target.lerpVectors(hold,magHold,reach)
    target.x-=reach*(1-reach)*.26
    target.y-=reach*(1-reach)*.16
    support.palm.position.copy(target)
    looseRot.copy(g.mag.quaternion).multiply(roll.setFromEuler(euler.set(-.13,-.12,-.18)))
    support.palm.quaternion.slerpQuaternions(gripRot,looseRot,reach)
    trigger.palm.position.set(0,.001,.004)
    trigger.palm.rotation.set(0,0,-.016)
    support.follow(gun,aspect,p.hero,load)
    trigger.follow(gun,aspect,p.hero,load)
    muzzle.set(0,0,spec.muzzle+g.barrel.position.z).applyQuaternion(gun.quaternion).add(gun.position)
  }
  function reset(){
    last=-1;shot=-1;since=10;pending=false
    tilt=motion=dx=dy=kick=velocity=dash=land=phase=prevSwap=0
    for(const p of root.children)if(p.name==='ejecta')p.visible=false
  }
  return {root,muzzle,update,reset}
}
