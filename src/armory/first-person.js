import * as T from 'three'
import {vec,node,mix,clamp,smooth,swing} from './forge.js'
import {weapon,tracks,visuals,animateWeapon} from './weapons.js'
import {glove} from './gloves.js'
import {ejector} from './ejection.js'

const speed=[43,28,33],glowColors=[0x6efbea,0xffb353,0xbbadff]
const impulse=[.046,.115,.079],thrust=[.041,.084,.07]
const spring=(dt,w,t,v)=>{
  const a=v+t*w,k=Math.exp(-w*dt)
  return [(t+a*dt)*k,(v-a*w*dt)*k]
}

export function createArms(){
  const root=node('hands'),muzzle=vec(),guns=[]
  function getGun(id){
    if(!guns[id]){
      const g=guns[id]=weapon(id)
      root.add(g.root);g.root.visible=false
    }
    return guns[id]
  }
  for(let id=0;id<3;id++)getGun(id)
  const glow=new T.Color()
  const support=glove(root,-1),trigger=glove(root,1),eject=ejector(root)
  const target=vec(),hold=vec(),magHold=vec()
  const roll=new T.Quaternion(),gripRot=new T.Quaternion(),looseRot=new T.Quaternion()
  const euler=new T.Euler(),ejectionFrame={position:vec(),quaternion:new T.Quaternion()}
  let last=-1,prevSwap=0,shot=-1,since=10,phase=0,tilt=0,motion=0,dx=0,dy=0,kick=0,velocity=0
  let dash=0,land=0,pending=false

  function update(p,dt,time){
    const aim=clamp(p.ads||0),sw=clamp(p.swap||0),move=clamp(p.move||0),stride=(p.stride||0)*1.99
    // Gameplay switches immediately. Exchange models only once the old
    // receiver is below the screen, or if a delayed frame skipped the dip.
    const family=Number.isInteger(p.gun)&&tracks[p.gun]?p.gun:0
    const next=Number.isInteger(p.catalog)&&visuals[p.catalog]?p.catalog:family
    const id=last>=0&&sw>0&&sw<.94&&sw>=prevSwap?last:next
    const g=getGun(id),spec=g.spec,i=spec.family,gun=g.root,weight=spec.mass
    const aspect=Math.max(.2,p.aspect||1.78),r=clamp(p.reload||0),wind=clamp(p.wind||0)
    const empty=r>0?!!(p.reloadEmpty??(p.ammo===0)):p.ammo===0
    prevSwap=sw
    dt=clamp(dt,0,.08)
    if(last!==id){
      for(const v of guns)if(v)v.root.visible=g===v
      last=id;kick=velocity=0;since=10;shot=p.fire??0;pending=false
    }
    const fired=(p.fire??0)>shot
    shot=p.fire??0
    if(fired){
      since=0
      pending=spec.eject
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
    const load=swing(0,.24,.69,1,r),extract=swing(.221,.475,.515,.72,r)
    const drive=swing(.681,.738,.76,.846,r),chamber=empty?swing(.776,.859,.87,.935,r):0
    const settle=swing(.846,.942,.952,1,r)
    const walk=Math.sin(stride)*move,heel=Math.cos(stride*2+.24)*move
    const quiet=(1-aim)**1.32,sway=quiet*clamp(p.motion??1),breath=Math.sin(time*2.48)*.0036
    const [x,y,z]=spec.hip
    const narrow=clamp((aspect-.45)/.72),px=mix(x*.51,x,narrow)
    gun.position.set(
      mix(px,0,aim)+sway*(walk*.012+tilt*.011-dx*.005+breath)-load*.084+drive*.011-sw*.062-dash*.095,
      mix(y,-spec.sight,aim)+sway*(heel*.009+breath+.004*move-.01*motion-dy*.004-land*.034)-load*.085-drive*.019-settle*.018-sw*.388-dash*.088,
      mix(z-.058*(1-narrow),spec.z,aim)+sway*(Math.sin(stride*2)*move*.006+land*.022)+recoil*thrust[i]*(1-aim*.46)-load*.064-extract*.02+drive*.033+sw*.05+dash*.044)
    const yaw=mix(.208,.147,narrow)
    gun.rotation.set(
      quiet*.088+sway*(heel*.012+motion*.049+land*.093-dy*.012)+recoil*impulse[i]*(1-.92*aim)+load*.216+drive*.083-settle*.092-sw*.28+dash*.085,
      quiet*yaw+sway*(walk*.016+dx*.013+tilt*.028)+recoil*.009*Math.sin(phase)*quiet+load*.36+extract*.044-sw*.156+dash*.48,
      quiet*-.092+sway*(-.059*tilt+.033*walk+.018*dx)+recoil*.038*Math.sin(phase)*(1-aim*.64)-load*(i===2?.874:1.02)+drive*.145+settle*.13+sw*.48+dash*.51,'YXZ')
    // Position and rotation converge exactly at the sight at rest. Recoil is
    // predominantly axial in ADS, so the optic remains usable throughout.
    const align=smooth(.47,.965,aim)*(1-smooth(0,.35,sw+load))
    if(align){
      target.set(0,spec.sight,spec.glass).applyQuaternion(gun.quaternion).add(gun.position)
      gun.position.x-=align*target.x;gun.position.y-=align*target.y
    }
    g.focus(aim)
    animateWeapon(g,r,recoil,since,wind,empty)
    const elapsed=since-(i===1?.137:.022)
    ejectionFrame.position.set(spec.ejection[0]-(i===1?-.148:-.083),spec.ejection[1]-.061,spec.ejection[2]+.178)
      .applyQuaternion(gun.quaternion).add(gun.position)
    ejectionFrame.quaternion.copy(gun.quaternion)
    eject(ejectionFrame,i,aim,phase,pending?elapsed:-1,dt)
    if(elapsed>=0)pending=false
    g.rotor.rotation[spec.rotorAxis]=phase-.86*recoil+time*.34+2.79*chamber+wind*.7
    if(id===next){
      g.rotor.material.map=g.receiver.material.map
      g.rotor.material.emissive.copy(glow.set(p.color??glowColors[i])).multiplyScalar(.24+.24*wind)
      g.gauge(p.ammo??spec.count,Math.max(1,p.capacity||spec.count))
    }
    hold.set(spec.action==='pump'?-.028:0,spec.supportY??(spec.action==='pump'?-.01:0),spec.support)
    if(spec.action==='pump')hold.z+=g.bolt.position.z
    if(spec.action==='break-breech')hold.sub(g.barrelRest).applyQuaternion(g.barrel.quaternion).add(g.barrel.position)
    const reach=g.reloadReach
    gripRot.setFromEuler(euler.set(.01,-.035,-.058))
    // The support hand takes the magazine with it, then returns to the
    // moving pump or fore-end. The parabolic lift clears the receiver.
    magHold.set(...spec.magGrip).applyQuaternion(g.mag.quaternion).add(g.mag.position)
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
    g.barrel.updateMatrix()
    muzzle.copy(g.muzzleLocal).applyMatrix4(g.barrel.matrix).applyQuaternion(gun.quaternion).add(gun.position)
  }
  function reset(){
    last=-1;shot=-1;since=10;pending=false
    tilt=motion=dx=dy=kick=velocity=dash=land=phase=prevSwap=0
    for(const p of root.children)if(p.name==='ejecta')p.visible=false
  }
  return {root,muzzle,update,reset}
}
