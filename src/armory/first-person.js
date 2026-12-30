import {SIDEARM} from '../../shared/weapons.js'
import * as T from 'three'
import {vec,node,mix,clamp,smooth,swing} from './forge.js'
import {weapon,tracks,visuals,animateWeapon} from './weapons.js'
import {glove} from './gloves.js'
import {castingHand} from './relics.js'
import {ejector} from './ejection.js'

const speed=[43,28,33],glowColors=[0x6efbea,0xffb353,0xbbadff]
const impulse=[.046,.115,.079],thrust=[.041,.084,.07]
const spring=(dt,w,t,v)=>{
  const a=v+t*w,k=Math.exp(-w*dt)
  return [(t+a*dt)*k,(v-a*w*dt)*k]
}

let openPalm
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
  const grip=trigger.palm.geometry,underhand=support.palm.geometry
  const target=vec(),hold=vec(),magHold=vec()
  const roll=new T.Quaternion(),gripRot=new T.Quaternion(),looseRot=new T.Quaternion()
  const euler=new T.Euler(),ejectionFrame={position:vec(),quaternion:new T.Quaternion()}
  let last=-1,prevSwap=0,shot=-1,since=10,phase=0,tilt=0,motion=0,dx=0,dy=0,kick=0,velocity=0
  let dash=0,land=0,pending=false,shellHold=0,offhand=false

  function update(p,dt,time){
    const aim=clamp(p.ads||0),sw=clamp(p.swap||0),move=clamp(p.move||0),stride=(p.stride||0)*1.99
    // Gameplay switches immediately. Exchange models only once the old
    // receiver is below the screen, or if a delayed frame skipped the dip.
    const family=Number.isInteger(p.gun)&&tracks[p.gun]?p.gun:0
    const next=Number.isInteger(p.catalog)&&(visuals[p.catalog]||p.catalog===SIDEARM)?p.catalog:family
    const id=last>=0&&sw>0&&sw<.94&&sw>=prevSwap?last:next
    const g=getGun(id),spec=g.spec,i=spec.family,gun=g.root,weight=spec.mass
    const aspect=Math.max(.2,p.aspect||1.78),r=clamp(p.reload||0),wind=clamp(p.wind||0)
    const empty=r>0?!!(p.reloadEmpty??(p.ammo===0)):p.ammo===0
    prevSwap=sw
    dt=clamp(dt,0,.08)
    if(last!==id){
      for(const v of guns)if(v)v.root.visible=g===v
      trigger.palm.geometry=id===6?(openPalm??=castingHand()):grip
      support.palm.geometry=id===17?grip:underhand
      support.palm.scale.x=id===17?-1:1
      last=id;offhand=false;kick=velocity=shellHold=0;since=10;shot=p.fire??0;pending=false
    }
    const fired=(p.fire??0)>shot
    shot=p.fire??0
    if(fired){
      since=0
      offhand=id===17&&shot%2===0
      pending=spec.eject
      velocity+=speed[i]*Math.E*(p.recoil||1)
      phase+=(i===1?Math.PI/2:1.2566)
    }
    since+=dt
    ;[kick,velocity]=spring(fired?Math.min(.021,dt):dt,speed[i],kick,velocity)
    const recoil=Math.min(1.23,kick)
    const skill=p.alt?swing(0,.097,.19,.49,since):0
    const rightKick=offhand?0:recoil
    const k=1-Math.exp(-dt*(14/weight))
    dx+=k*(clamp(p.dx||0,-4.3,4.3)-dx);dy+=k*(clamp(p.dy||0,-3.6,3.6)-dy)
    motion+=k*(clamp((p.vy||0)*.14,-1,1)-motion)
    tilt+=k*(clamp(p.strafe||0,-1,1)-tilt)
    dash+=(1-Math.exp(-dt*32))*(clamp(p.dash||0)*(1-aim)-dash)
    land+=(1-Math.exp(-dt*46))*(clamp(p.land||0)-land)
    // Repeating shell reloads keep a steady shoulder position. Only the
    // feed hand repeats its full stroke, even when the magazine is extended.
    if(id===1){
      shellHold+=(1-Math.exp(-dt*22))*((r>0&&r<1?.45:0)-shellHold)
      if(fired||aim>.1)shellHold=0
    }
    const load=id===1?shellHold:swing(0,.24,.69,1,r)*(id===6?.29:id===9?.63:id===14?.26:id===15?.34:id===17?.51:1)
    const extract=swing(.221,.475,.515,.72,r)
    const drive=swing(.681,.738,.76,.846,r)*(id===1?.22:1),chamber=empty?swing(.776,.859,.87,.935,r):0
    const settle=swing(.846,.942,.952,1,r)*(id===1?.22:1)
    const walk=Math.sin(stride)*move,heel=Math.cos(stride*2+.24)*move
    const quiet=(1-aim)**1.32,sway=quiet*clamp(p.motion??1),breath=Math.sin(time*2.48)*.0036
    const [x,y,z]=spec.hip
    const narrow=clamp((aspect-.45)/.72),px=mix(x*.51,x,narrow)
    gun.position.set(
      mix(px,0,aim)+sway*(walk*.012+tilt*.011-dx*.005+breath)-load*.084+drive*.011-sw*.062-dash*.095,
      mix(y,-spec.sight,aim)+sway*(heel*.009+breath+.004*move-.01*motion-dy*.004-land*.034)-load*.085-drive*.019-settle*.018-sw*.388-dash*.088,
      mix(z-.058*(1-narrow),spec.z,aim)+sway*(Math.sin(stride*2)*move*.006+land*.022)+rightKick*thrust[i]*(1-aim*.46)-load*.064-extract*.02+drive*.033+sw*.05+dash*.044)
    const yaw=mix(.208,.147,narrow)
    gun.rotation.set(
      quiet*.088+sway*(heel*.012+motion*.049+land*.093-dy*.012)+rightKick*impulse[i]*(1-.92*aim)+load*.216+drive*.083-settle*.092-sw*.28+dash*.085,
      quiet*yaw+sway*(walk*.016+dx*.013+tilt*.028)+rightKick*.009*Math.sin(phase)*quiet+load*.36+extract*.044-sw*.156+dash*.48,
      quiet*-.092+sway*(-.059*tilt+.033*walk+.018*dx)+rightKick*.038*Math.sin(phase)*(1-aim*.64)-load*(i===2?.874:1.02)+drive*.145+settle*.13+sw*.48+dash*.51,'YXZ')
    // Rotations are applied before collimation. Hip-fire arcs fade as the
    // sight locks on, without adding dispersion to the simulated shot.
    if(id===9){
      const cut=swing(0,.185,.23,.55,since)*quiet
      gun.rotation.x+=quiet*(.91-1.31*load)-cut*1.26
      gun.rotation.y+=quiet*(-.08-.34*load)+cut*.84
      gun.rotation.z+=quiet*(.08+load*.13)+cut*.54
      gun.position.x+=quiet*(1-narrow)*.072+load*.13-cut*.34
      gun.position.z-=quiet*(1-narrow)*.184
      gun.position.y+=cut*.082
    }else if(id===6){
      const cast=swing(0,.086,.12,.34,since)*quiet
      gun.rotation.z-=quiet*.08+cast*.33
      gun.rotation.x+=quiet*.056-cast*.13
      gun.position.z-=cast*.11
      gun.position.y+=quiet*(.019*Math.sin(2.82*time)-.078*load)+cast*.031
    }else if(id===11){
      gun.rotation.x-=quiet*load*.24
      gun.rotation.z+=quiet*load*.83
    }else if(id===5){
      gun.rotation.z-=quiet*recoil*.123
      gun.rotation.x+=quiet*.056*recoil
    }else if(id===3){
      gun.position.z+=quiet*wind*.019
      gun.rotation.z+=quiet*wind*.087
    }
    if(id===12){
      gun.rotation.z+=quiet*(.61*load-.13*recoil)
      gun.position.y-=load*.057
      gun.position.x+=quiet*.05*load
    }else if(id===13){
      gun.rotation.x+=quiet*(.067*recoil-.28*load)
      gun.rotation.z+=quiet*.51*load
      gun.position.y-=load*.047
    }else if(id===14){
      // Cant the bow at the hip. The nocking hand draws along the string.
      gun.rotation.z+=quiet*(-.28+.14*wind+.58*load-.22*skill)
      gun.rotation.y-=quiet*(.052+.33*load)
      gun.rotation.x-=quiet*(.05+.15*load)
      gun.position.z-=quiet*wind*.072
    }else if(id===15){
      gun.rotation.z+=quiet*(load*.87-recoil*.17)
      gun.rotation.x-=quiet*.21*load
      gun.position.y-=quiet*(.08*recoil+.045*skill)
    }else if(id===16){
      gun.rotation.z+=quiet*(.071*recoil-.18*load+.33*skill)
      gun.position.z+=quiet*.032*recoil
    }else if(id===17){
      gun.rotation.z+=quiet*(-.061+.29*rightKick)-.36*load
      gun.rotation.x+=quiet*.093*rightKick
      gun.position.z+=quiet*.043*rightKick
    }
    // Position and rotation converge exactly at the sight at rest. Recoil is
    // predominantly axial in ADS, so the optic remains usable throughout.
    const align=smooth(.47,.965,aim)*(1-smooth(0,.35,sw+load))
    if(align){
      target.set(0,spec.sight,spec.glass).applyQuaternion(gun.quaternion).add(gun.position)
      gun.position.x-=align*target.x;gun.position.y-=align*target.y
    }
    g.focus(aim,wind)
    animateWeapon(g,r,rightKick,since,wind,empty)
    if(id===17){
      // Derive the left pistol independently in view space and convert to
      // gun space so the shared pose and the wrist IK use the same transform.
      const leftKick=offhand?recoil:0
      roll.copy(gun.quaternion).invert()
      g.bolt.position.set(-mix(px,.335,aim)+sw*.064+load*.061,
        mix(y,-.181,aim)-sw*.388-load*.125+quiet*.009*heel,
        mix(z-.058*(1-narrow),-.47,aim)+.093*leftKick-load*.065)
        .sub(gun.position).applyQuaternion(roll)
      g.bolt.rotation.set(.081*quiet+.14*leftKick+load*.27-sw*.28,-yaw-.35*load,.155-.29*leftKick+1.35*load,'YXZ')
      g.bolt.quaternion.premultiply(roll)
    }
    if(skill){
      if(id===12){
        g.barrel.rotation.z-=skill*2.094
        g.bolt.rotation.z+=skill*1.047
      }else if(id===13){
        g.hatch.rotation.x+=skill*.4
        g.bolt.rotation.x-=skill*.41

      }else if(id===15){
        g.hatch.scale.x+=skill*.61
        g.bolt.scale.x+=skill*.61
        g.bolt.rotation.z-=skill*.31
        g.hatch.rotation.z+=skill*.31
      }else if(id===16){
        g.bolt.rotation.z=skill*1.57
        g.barrel.scale.x+=skill*.71
      }else if(id===17){
        g.hatch.position.z+=.105*skill
        g.bolt.rotation.x+=skill*.19
      }
    }
    const pulse=1-smooth(.05,.23,since)
    if(id===6){
      const beat=time*1.42+.67*recoil+load*4
      g.barrel.rotation.z=beat
      g.bolt.rotation.z-=beat*1.63
      g.hatch.rotation.y+=beat*1.27
      g.barrel.scale.x=g.barrel.scale.y=1+.27*pulse-.23*load
      g.rotor.position.y=.011*Math.sin(time*3)
    }else if(id===5){
      g.barrel.rotation.z=.31*pulse
    }else if(id===11){
      const widen=.066*load+.024*pulse
      g.barrel.position.x+=widen
      g.bolt.position.x-=widen
    }
    const elapsed=since-(i===1?.137:.022)
    ejectionFrame.position.set(spec.ejection[0]-(i===1?-.148:-.083),spec.ejection[1]-.061,spec.ejection[2]+.178)
      .applyQuaternion(gun.quaternion).add(gun.position)
    ejectionFrame.quaternion.copy(gun.quaternion)
    eject(ejectionFrame,i,aim,phase,pending?elapsed:-1,dt)
    if(elapsed>=0)pending=false
    g.rotor.rotation[spec.rotorAxis]=phase-.86*recoil+time*.34+2.79*chamber+wind*.7
    if(id===next){
      g.rotor.material.map=g.receiver.material.map
      const vent=id===11&&p.ammo>0&&p.ammo<=2
      g.rotor.material.emissive.copy(glow.set(vent?0xff7311:(p.color??glowColors[i])))
        .multiplyScalar(vent?.76+.31*Math.sin(16*time):.24+.24*wind)
      g.gauge(p.ammo??spec.count,Math.max(1,p.capacity||spec.count))
    }
    hold.set(spec.action==='pump'?-.028:0,spec.supportY??(spec.action==='pump'?-.01:0),spec.support)
    if(spec.action==='pump')hold.z+=g.bolt.position.z
    if(spec.action==='break-breech')hold.sub(g.barrelRest).applyQuaternion(g.barrel.quaternion).add(g.barrel.position)
    const reach=id===14?0:g.reloadReach
    support.palm.visible=support.sleeve.visible=(id!==6&&id!==9)||reach>.02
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
    if(id===6){
      trigger.palm.rotation.set(-.31+.46*pulse,-.48,.12+.38*pulse)
    }
    if(id===14){
      trigger.palm.position.set(.039,.058,.046).applyQuaternion(g.mag.quaternion).add(g.mag.position)
      trigger.palm.rotation.set(-.13,-.24,.12-.12*wind)
    }else if(id===17){
      support.palm.position.set(0,.001,.004).applyQuaternion(g.bolt.quaternion).add(g.bolt.position)
      support.palm.quaternion.copy(g.bolt.quaternion)
    }
    support.follow(gun,aspect,p.hero,load)
    trigger.follow(gun,aspect,p.hero,load)
    const emitter=offhand?g.bolt:g.barrel
    emitter.updateMatrix()
    muzzle.copy(g.muzzleLocal).applyMatrix4(emitter.matrix).applyQuaternion(gun.quaternion).add(gun.position)
  }
  function reset(){
    last=-1;shot=-1;since=10;pending=false
    tilt=motion=dx=dy=kick=velocity=dash=land=phase=prevSwap=shellHold=0
    for(const p of root.children)if(p.name==='ejecta')p.visible=false
  }
  return {root,muzzle,update,reset}
}
