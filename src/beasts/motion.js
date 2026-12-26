import {advanceFlap,flightPose} from '../../shared/flightpose.js'
import * as T from 'three'
import {actionCurve,ease,pulse,weakSpot,titanChest} from './targets.js'
import {TAU,sides} from './forge.js'

const {sin,cos,atan2,hypot,PI,min,max,abs,exp}=Math
const normalSpeed={guard:5.1,titan:4.4,hound:7.35,wing:4.9,ray:5.9,hawk:8.7}
const stride={guard:1.82,titan:3.02,hound:1.98,wing:2.8,ray:4.1,hawk:5.4}
const height={guard:2.19,titan:5.36,hound:1.28,wing:1.27,ray:1.22,hawk:1.42}
const sole={guard:[.31,.16],titan:[.828,.426],hound:[.268,.126]}
const V=(...a)=>new T.Vector3(...a),down=V(0,-1,0),fwd=V(0,0,-1)
const d=V(),normal=V(),knee=V(),segment=V(),end=V()
const oldDirection=V(),rotation=new T.Quaternion(),twist=new T.Quaternion()
const lerp=(a,b,t)=>a+(b-a)*t
const blend=(v,t,rate,dt)=>lerp(v,t,1-exp(-rate*dt))

function shaft(bone,start,stop,nominal,dt){
  bone.position.copy(start)
  segment.subVectors(stop,start)
  bone.scale.y=segment.length()/nominal
  segment.normalize()
  // Transport the armour's twist through a vertical strike. Re-solving the
  // absolute shortest rotation here would flip the vambrace during a wind-up.
  oldDirection.copy(down).applyQuaternion(bone.quaternion)
  rotation.setFromUnitVectors(oldDirection,segment)
  bone.quaternion.premultiply(rotation)
  twist.setFromUnitVectors(down,segment)
  bone.quaternion.slerp(twist,(1-exp(-19*dt))*ease(segment.y,.93,.43))
}
// Analytic two-link solve. The inner joint bends toward the supplied pole.
// Reach limiting keeps a hand attached to its weapon, even on a wide swing.
function limb(upper,lower,top,target,axis,a,b,dt,soft=false){
  d.subVectors(target,top)
  // Soften the reach limit on arms. Otherwise a wrist crossing the reach
  // sphere fully straightens the elbow in one frame, then abruptly folds it.
  const length=d.length(),limit=(a+b)*.996
  const reach=soft&&length>limit*.88?
    limit*(1-.12*exp(-((length/limit)-.88)/.12)):min(length,limit)
  d.normalize()
  normal.copy(axis).addScaledVector(d,-axis.dot(d)).normalize()
  const prior=upper.userData.pole
  if(prior){
    prior.addScaledVector(d,-prior.dot(d)).normalize()
    if(prior.lengthSq()>.98){
      const angle=atan2(segment.crossVectors(prior,normal).dot(d),prior.dot(normal))
      normal.copy(prior).applyAxisAngle(d,min(dt*12,max(-dt*12,angle)))
    }
    prior.copy(normal)
  }else upper.userData.pole=normal.clone()
  const t=(reach*reach+a*a-b*b)/(2*max(.001,reach))
  knee.copy(top).addScaledVector(d,t).addScaledVector(normal,Math.sqrt(max(.00001,a*a-t*t)))
  end.copy(top).addScaledVector(d,reach)
  shaft(upper,top,knee,a,dt)
  shaft(lower,knee,end,b,dt)
  return end
}

// A foot anchor remains in WORLD space during stance, including when a body
// yaws. During swing the target predicts the following stance midpoint.
function plant(a,key,x,z,ground,offset,stance,step,reach){
  const {pose:p,dt,phase,gait,moveX,moveZ}=a
  const cs=cos(p.yaw),sn=sin(p.yaw),u=(phase+offset)%1
  const wx=p.x+x*cs-z*sn,wz=p.z+x*sn+z*cs
  const foot=a.feet[key]??={x:wx,z:wz,lift:0,yaw:p.yaw,swing:false}
  const swing=u>=stance&&gait>.075&&p.phase==='move'
  const length=stride[a.kind]
  if(swing){
    const t=(u-stance)/(1-stance)
    if(!foot.swing){foot.startX=foot.x;foot.startZ=foot.z}
    const lead=length*(.5*stance+(1-t)*(1-stance))*gait
    const x2=wx+moveX*lead,z2=wz+moveZ*lead
    foot.landX=x2;foot.landZ=z2
    const f=ease(t)
    foot.x=lerp(foot.startX,x2,f)
    foot.z=lerp(foot.startZ,z2,f)
    foot.lift=sin(t*PI)*step*gait
    foot.yaw+=atan2(sin(p.yaw-foot.yaw),cos(p.yaw-foot.yaw))*min(1,dt*18)
  }else{
    // A long frame can straddle touchdown. Finish that step at its predicted
    // landing point so that the next stance does not end with a sliding boot.
    if(foot.swing&&u<stance&&p.phase==='move'&&gait>.075){
      foot.x=foot.landX;foot.z=foot.landZ
    }
    foot.lift=blend(foot.lift,0,45,dt)
    if(gait<.13||p.phase!=='move'){
      // Shift weight onto the new stance as an attack starts, instead of
      // dragging a planted foot along with the motionless body.
      const rate=p.phase==='strike'?40:14
      const shift=hypot(wx-foot.x,wz-foot.z)
      const travel=shift>length*.021?min(1,shift/(length*.13)):0
      // Lift the foot that repositions as the character pivots into attack.
      if(!foot.shift&&travel)foot.shift={x:foot.x,z:foot.z,u:0}
      if(foot.shift){
        const a=foot.shift
        a.u=min(1,a.u+dt*rate*.41)
        foot.x=lerp(a.x,wx,ease(a.u))
        foot.z=lerp(a.z,wz,ease(a.u))
        foot.lift=max(foot.lift,step*.69*travel*sin(PI*a.u))
        if(a.u===1)foot.shift=null
      }
      foot.yaw+=atan2(sin(p.yaw-foot.yaw),cos(p.yaw-foot.yaw))*min(1,dt*rate)
    }else foot.shift=null
  }
  foot.swing=swing
  const l=hypot(foot.x-wx,foot.z-wz)
  if(l>reach){
    foot.x=wx+(foot.x-wx)*reach/l;foot.z=wz+(foot.z-wz)*reach/l
    if(!swing){foot.lift=min(step,foot.lift+dt*.32);foot.yaw=p.yaw}
  }
  const dx=foot.x-p.x,dz=foot.z-p.z
  const grade=p.slope?.(foot.x,foot.z)??0
  const pos=V(dx*cs+dz*sn,ground+foot.lift+grade,-dx*sn+dz*cs)
  const u2=swing?(u-stance)/(1-stance):0
  const pitch=swing?sin(TAU*u2)*-.42*gait:blend(foot.pitch||0,0,34,dt)
  // Clip ankle rotation to available sole clearance. The god's 82 cm
  // pointed boots otherwise cut deeply through the paving during push-off.
  const span=sole[a.kind][pitch<0?0:1]
  foot.pitch=Math.sign(pitch)*min(abs(pitch),Math.asin(min(1,foot.lift/span)))
  return pos
}

function drape(a,name,n,tilt,drift,wave=.14){
  const {rig:r,time:t,gait,dt,c}=a
  for(let k=0;k<n;k++){
    const b=r[name+k],u=(k+1)/n,phase=t*5.36-1.12*k-sin(a.phase*TAU)*.17
    const x=(k===0?tilt:0)+wave*u*sin(phase)+.08*gait*cos(phase*.72)
    const z=(k===0?drift:0)+.71*wave*sin(t*3.91-u*4.7+.81*c.side)
    const lag=b.userData
    lag.pitch=blend(lag.pitch??x,x,19-8*u,dt)
    lag.roll=blend(lag.roll??z,z,18-8*u,dt)
    b.rotation.set(lag.pitch,wave*cos(phase*.7),lag.roll,'ZXY')
  }
}

function paws(a){
  const {rig:r,c,pose:p,gait,fall}=a
  const {jump,charge:q,contact:h}=c
  const leap=p.phase==='strike'&&c.action==='pounce'
  const flying=leap?ease(c.t,.015,.19)*(1-ease(c.t,.52,.75)):0
  for(const rear of [false,true])for(const s of sides){
    const key=(rear?'r':'f')+s,body=rear?r.rump:r.back
    const x=s*(rear?.219:.247),z=rear?.423:-.401
    const top=V(x,-.031,rear?0:-.064).applyQuaternion(body.quaternion).add(body.position)
    const baseX=s*((rear?.236:.272)+.072*q+.071*h)
    const baseZ=z+(rear?.036:-.052)+s*.039*(1-gait)+(rear?.085:-.127)*q
    const ankle=plant(a,key,baseX,baseZ,.082,(rear?.08:.58)+(s===1?.12:0),.322,rear?.112:.163,.43)
    if(leap){
      const sweep=ease(c.t,.23,.59)
      const reach=rear?.448-.68*sweep:-.154-.285*sweep
      ankle.z=lerp(ankle.z,baseZ+reach,flying)
      ankle.x=lerp(ankle.x,s*(.248+.137*sweep),flying)
      ankle.y=.082+jump+flying*(rear?.123:.143)+.038*flying*s
    }
    if(fall){
      ankle.x+=s*.053*fall
      ankle.z+=.161*fall*(rear?1:-1)
      ankle.y-=fall*(rear?.142:.212)
    }
    const foot=r['foot'+key],pole=V(s*.245,0,rear?-1:1)
    if(rear){
      const heel=V(.024*s,.147+.052*q-.044*flying,.212-.088*flying-.329*max(0,ankle.z-.634)).normalize().multiplyScalar(.25).add(ankle)
      const low=limb(r['thigh'+key],r['shin'+key],top,heel,pole,.366,.319,a.dt)
      shaft(r['heel'+key],low,ankle,.25,a.dt)
      foot.position.copy(ankle)
    }else{
      const low=limb(r['thigh'+key],r['shin'+key],top,ankle,pole,.353,.383,a.dt)
      foot.position.copy(low)
    }
    foot.rotation.set(a.feet[key].pitch-.214*flying+.17*h-.32*fall,
      -s*.136+atan2(sin(p.yaw-a.feet[key].yaw),cos(p.yaw-a.feet[key].yaw))*.68,.035*s)
    r['lock'+key].rotation.y=-s*(.09+.132*q)
  }
}

function hound(a){
  const {rig:r,c,time:t,spot,phase,gait,hit,fall,pose:p,arrival,settle}=a
  const {charge:q,drive:l,contact:h,jump:j,side:s,slump}=c
  const airborne=p.phase==='strike'&&c.action==='pounce'?sin(TAU*min(1,c.t/.74)):0
  const bound=sin(TAU*phase)*gait
  const rise=.036*bound+.012*sin(t*4.5)
  const fallY=.288*fall+.101*arrival+.029*settle
  r.rump.position.set(.041*bound,.648+j-.125*q+.036*l-.084*h-rise-.082*slump-fallY,.415+.169*q+.12*airborne+.052*hit)
  r.rump.rotation.set(.15*bound-.158*q+.251*airborne,.115*bound+.193*l*s,.051*bound-.087*hit)
  r.back.position.set(.05*s*q-.024*bound,.719+j+rise-.194*q-.079*l-.118*h-.104*slump+.012*hit-fallY,
    -.287+.142*q-.069*l+.058*hit)
  r.back.rotation.set(.087*bound-.218*q-.104*l+.23*airborne+.102*hit-.086*slump,
    -.086*s*q+.085*bound,.091*bound+.143*hit*s+.115*fall)
  r.back.position.y+=.137*c.call;r.back.rotation.x+=.25*c.call
  r.head.position.set(spot.x,spot.y-.41*fall,spot.z+.16*fall)
  r.head.rotation.set(-.013+.037*cos(t*3.3)-.063*q+.151*airborne-.224*h+.172*hit-.288*slump-.2*fall+.073*bound-.26*arrival+.08*settle,
    .071*sin(t*2.1)+.067*bound,.081*s*q-.14*hit*s+.082*fall+.049*bound)
  r.head.rotation.x+=.48*c.call
  r.head.position.sub(pivot.copy(r.focus.position).applyQuaternion(r.head.quaternion))
  r.jaw.rotation.x=-.108-.065*(sin(t*7)+1)-.268*q-.364*l-.331*h-.27*slump-.42*fall
  r.jaw.rotation.x-=.25*c.call
  const base=V(0,.002,-.115).applyQuaternion(r.back.quaternion).add(r.back.position)
  const neck=V(0,-.021,.074).applyQuaternion(r.head.quaternion).add(r.head.position).sub(base)
  r.neck.position.copy(base)
  r.neck.scale.z=neck.length()/.401
  r.neck.quaternion.setFromUnitVectors(fwd,neck.normalize())
  for(const side of sides){
    const ear=r['ear'+side],twitch=pulse(sin(t*1.78+side*1.31),.98,.038)
    ear.rotation.set(.106+.581*q+.351*j+.194*hit+.096*twitch+.701*arrival,
      side*(.194+.089*bound),-side*(.167+.214*q+.174*twitch))
  }
  for(let k=0;k<6;k++){
    const b=r['tail'+k],u=k/5
    const wag=.108*sin(t*4.6-u*3.49)+gait*.167*cos(phase*TAU-u*4.1)
    b.rotation.set((k?-.141:.231)+.157*cos(t*3.2-u*4.7)+.123*bound-.135*q+.101*h+.091*fall-.236*arrival+.082*settle,
      wag+s*(.081*q-.037*l),.053*cos(t*4+u*4))
  }
  drape(a,'tie',4,-.46-.82*gait-.5*j,-.38,.134)
  paws(a)
}

function boots(a,titan){
  const {rig:r,c,phase,gait,fall,pose:p}=a
  const {charge:q,drive:l,side:dir,slump,contact:h}=c
  const dash=!titan&&c.action==='slash'&&p.phase==='strike'?pulse(c.t,.196,.19):0
  for(const s of sides){
    const lead=s===dir
    const top=V(s*(titan?.396:.151),-.031,.004).applyQuaternion(r.hips.quaternion).add(r.hips.position)
    const x=s*(titan?.665+.082*q+.116*h:.232+.068*q+.071*l)
    const z=(lead?-1:1)*(titan?.227+.183*q:.114+.083*q+.186*l)*(1-.77*gait)
    const ankle=plant(a,''+s,x,z,titan?.243:.102,s===1?.5:0,titan?.495:.44,titan?.253:.183,titan?.812:.466)
    if(dash){
      ankle.x=lerp(ankle.x,x,dash)
      ankle.z=lerp(ankle.z,lead?-.384:.514,dash)
      ankle.y+=dash*(lead?.099:.188)
    }
    ankle.z+=(titan?.29:.17)*fall
    const contact=limb(r['thigh'+s],r['shin'+s],top,ankle,V(s*.311,.036,-1),
      titan?1.05:.457,titan?1.08:.453,a.dt)
    const foot=r['foot'+s],step=a.feet[s]
    foot.position.copy(contact)
    foot.rotation.set(step.pitch-.29*dash,-s*(.16+.128*q)+atan2(sin(p.yaw-step.yaw),cos(p.yaw-step.yaw))*.72,
      .045*slump*s+.117*fall*s,'YXZ')
    r['skirt'+s].rotation.set(-.156-.291*q-.11*l-.254*fall+.27*s*sin(TAU*phase)*gait,
      .063*s+.12*dir*q,s*(.067+.201*q+.183*l+.25*slump+.22*fall))
  }
}

function hand(a,s,shoulder,goal,axis,titan){
  const r=a.rig
  const top=shoulder.applyQuaternion(r.chest.quaternion).add(r.chest.position)
  const wrist=limb(r['arm'+s],r['fore'+s],top,goal,axis,titan?.96:.353,titan?.936:.323,a.dt,true)
  r['hand'+s].position.copy(wrist)
  // Broad pauldrons are allowed to float on a different pivot from the arm.
  // This keeps them seated on the collar during overhead swings.
  r['pauldron'+s].quaternion.copy(r['arm'+s].quaternion).invert()
    .multiply(r.chest.quaternion)
  r['pauldron'+s].rotateZ(s*(.071+a.c.charge*.092+.083*a.hit))
}

function guard(a){
  const {rig:r,c,phase,gait,bounce,hit,fall,time:t,spot,pose:p,arrival,settle}=a
  const {charge:q,drive:l,side:s,slump,contact:h}=c
  const running=sin(TAU*phase)*gait
  const raise=p.phase==='strike'?pulse(c.t,.257,.232):0
  const brace=.15*q+.131*l+.079*h+.133*slump+.377*fall+.111*arrival+.047*settle
  const b=.012*sin(t*3.61)
  const thrust=p.phase==='strike'?pulse(c.t,.497,.321):0
  const slide=.064*s*q-.087*s*l+.034*running
  r.hips.position.set(slide,.934-brace+bounce*.037-.023*gait,.062*q-.068*l+.047*hit+.087*fall)
  r.hips.rotation.set(-.064*gait-.064*q+.087*hit,.214*running+s*(.244*q-.281*l),-.047*running)
  r.chest.position.set(slide*1.28,1.415-brace+b+.034*bounce-.041*h,.055*q-.222*l-.08*raise+.087*hit+.118*fall)
  r.chest.rotation.set(-.086-.171*gait-.094*raise-.213*l+.187*hit-.221*slump+.219*fall,
    -.24*running+s*(-.727*q+.718*l)+.302*arrival-.103*settle,.056*running-.14*s*q+.144*s*l+.086*hit)
  r.head.position.set(spot.x,spot.y-.406*fall,spot.z+.26*fall)
  r.head.rotation.set(-.043+.016*sin(t*3.9)-.134*q+.118*raise-.127*h+.183*hit-.271*slump-.24*fall+.057*bounce-.281*arrival+.032*settle,
    .037*sin(t*2.1)-.067*running-s*.134*q+s*.079*l,-s*.102*q+.087*s*h-.114*s*hit-.039*running)
  r.head.position.sub(pivot.copy(r.focus.position).applyQuaternion(r.head.quaternion))
  const nape=V(0,-.103,.063).applyQuaternion(r.head.quaternion).add(r.head.position)
  const collar=V(0,.151,.003).applyQuaternion(r.chest.quaternion).add(r.chest.position)
  shaft(r.neck,nape,collar,.212,a.dt)
  r.jaw.rotation.x=-.028-.023*(1+sin(t*5.1))-.067*q-.22*h-.194*slump
  for(const side of sides){
    r['ear'+side].rotation.set(.047-.061*bounce+.137*q+.338*raise+.24*hit+.25*fall+.524*arrival,
      -.094*side,-side*(.116+.087*q+.071*hit+.038*sin(t*3.97+side)))
    r['braid'+side].rotation.set(-.245*gait-.457*raise-.145*sin(t*4.27+side)+.2*hit,
      0,side*.096+.128*sin(t*2.85+side))
  }
  boots(a,false)
  // Set a circular objective for the sword's grip. Body twist and the elbow
  // lead, the crescent trails until the actual strike time.
  const strike=p.phase==='strike'
  const start=strike?1-ease(c.t,.167,.52):q
  const finish=strike?ease(c.t,.52,.847):l
  // The blade passes through the centre at peak angular speed.
  const arc=s*(strike?1-2*ease(c.t,.186,.854):q-l)
  const attack=strike?1:max(q,l)
  const right=V(.546+.18*running,.983+b-.143*slump,-.329+.193*running)
    .lerp(V(.209+.617*arc,1.351+.351*start-.308*finish,-.414-.431*thrust+.445*max(0,arc)),attack)
  if(c.call)right.lerp(V(.521,1.927-.91*l,-.292-.27*l),c.call)
  if(arrival)right.lerp(V(.219,1.306,-.597),arrival)
  right.y-=.426*fall
  right.z+=.165*fall
  hand(a,1,V(.32,.057,0),right,V(.79,-.62,.248),false)
  r.hand1.rotation.set(-.265+.093*running+.266*attack+.311*start-.086*finish-.174*fall+.371*arrival-.129*settle,
    -.74*(1-attack)-1.938*arc+(.184+.168*s)*thrust+2.127*arrival-.205*settle,-.16-.166*running+.981*attack*s-.34*finish,'YXZ')
  if(c.call){
    const hand=r.hand1.rotation
    hand.set(lerp(hand.x,.96-1.88*l,c.call),lerp(hand.y,-.28,c.call),lerp(hand.z,-.15,c.call),'YXZ')
  }
  const shield=V(-.347-.116*running-.147*l,.985-.086*running+.442*q-.065*h-.218*slump-.389*fall,
    -.481-.232*q-.164*running+.212*l)
  if(c.action==='wheel')shield.lerp(V(-.63,1.02-.072*h,-.49-.065*l),l)
  if(arrival)shield.lerp(V(-.275,1.046,-.559),arrival)
  hand(a,-1,V(-.318,.044,0),shield,V(-.79,-.33,.514),false)
  r['hand-1'].rotation.set(.062+.272*slump,.39-.215*q+.544*l,.25+.4*q,'YXZ')
  r.shield.rotation.z=.227+.24*q-.409*l
  if(c.action==='wheel'){
    r['hand-1'].rotation.y-=.42*l
    r.shield.rotation.z-=.32*l
  }
  drape(a,'apron',3,.294+.24*gait+.19*q+.163*l,.081*running,.108)
  drape(a,'banner',4,-.49-.651*gait-.272*l-.38*raise,.032-.22*s*q+.51*s*l,.162)
  drape(a,'scarf',5,-.88-.648*gait-.313*raise,-.5-.31*s*q+.83*s*l,.186)
  drape(a,'tie',4,-1.061-.393*gait,-.05-.256*s*q+.438*s*l,.226)
}

function wing(a){
  const {rig:r,c,time:t,gait,hit,fall,spot,pose:p,arrival,settle}=a
  const {charge:q,drive:l,recoil:k,slump}=c
  const open=ease(c.t,.029,.81)
  const wing=p.phase==='wind'?open:p.phase==='strike'?1:p.phase==='recover'?1-open:0
  const bank=(a.moveX*cos(p.yaw)+a.moveZ*sin(p.yaw))*gait
  const flutter=sin(t*21.8+q*1.1)
  r.thorax.position.set(.037*bank,.671+.042*cos(t*4.93)+.069*q-.061*k,.019+.118*hit+.106*k)
  r.thorax.rotation.set(-.14*gait+.104*q+.138*k-.15*slump+.45*hit,
    .14*bank+.051*cos(t*2.38),-.273*bank+.109*sin(t*2.764)-.617*slump)
  r.turret.position.set(spot.x,spot.y,spot.z)
  r.turret.rotation.set(-.117+.071*hit-.076*k,.044*bank,-.126*bank+.512*slump)
  r.turret.position.sub(pivot.copy(r.focus.position).applyQuaternion(r.turret.quaternion))
  if(p.phase==='strike'){
    const prev=a.lastPhase==='strike'?a.lastStrike:0
    a.drum=((a.drum||0)+(c.t-prev)*TAU/3)%TAU
    a.lastStrike=c.t
  }
  r.drum.rotation.z=-t*.361+q*.981+k*.193-(a.drum||0)
  r.focus.rotation.z=t*.31
  for(const s of sides){
    r['shell'+s].rotation.set(-.087-.317*wing-.16*hit,
      s*(-.092-.36*wing-.151*hit),s*(.246+1.087*wing+.054*sin(t*3.7+s)+.127*k-.151*fall),'ZXY')
    r['fan'+s].rotation.set(.067+.209*gait-.191*wing,
      -s*(.254+flutter*.237+.835*arrival),s*(.158+.221*flutter+.311*wing-.572*slump-.764*fall-.552*arrival+.354*settle),'ZXY')
    r['jaw'+s].rotation.set(.058+.346*k,.168*s*wing,s*(.109+.382*wing+.12*k))
    for(let j=0;j<3;j++){
      const b=r['leg'+s+':'+j],step=sin(t*4.29+j*1.4+s)
      b.rotation.set(-.427-.331*gait-.353*wing-.15*step+.37*k,
        s*(.367-.317*j),s*(.114+.177*step+.513*wing+.184*k-.729*fall))
    }
    drape(a,'tail'+s,4,-.862-.438*gait,s*(.286+.211*wing),.216)
  }
}

function ray(a){
  const {rig:r,c,time:t,gait,hit,fall,spot,pose:p,arrival,settle}=a
  const {charge:q,contact:h,drive:k,slump}=c
  const bank=(a.moveX*cos(p.yaw)+a.moveZ*sin(p.yaw))*gait
  const glide=sin(t*4.26)
  r.thorax.position.set(.041*bank,.64+.036*glide-.14*slump,.054+.107*hit+.138*h)
  r.thorax.rotation.set(-.142*gait-.105*q+.084*k+.29*hit,.067*bank-.054*glide,
    -.363*bank+.079*sin(t*2.71)-.419*slump)
  r.turret.position.set(spot.x,spot.y,spot.z)
  r.turret.rotation.set(-.076-.065*q+.125*hit,.033*bank,-.147*bank-.184*slump)
  r.dial.rotation.z=.37*t+q*1.53+.254*k
  for(const s of sides){
    r['horn'+s].rotation.set(-.02+.26*q+.06*glide,s*(.18*q-.092*k),s*.241*glide)
    r['keel'+s].rotation.set(-.151*gait+.122*glide,s*(.164*q+.17*k),s*(.151*glide+.386*q))
    for(let i=0;i<5;i++){
      const u=i/4,beat=sin(t*5.86-.765*i)
      const wave=beat*(.24+.065*gait)*(1-.79*q)
      r['spar'+s+':'+i].rotation.set(.046*cos(t*5.86-.765*i),s*(.184*arrival+.16*fall-.031*q),
        s*(wave+(i?.069:.23)+.29*arrival-.12*settle-.34*fall-.263*slump+(i===0?-.16:.04)*q+.123*h),'ZXY')
      const dart=r['dart'+s+':'+i]
      dart.position.z=-.49+.29*u*u-.122*q+.139*h
      dart.rotation.set(.052*beat+.226*hit,-s*(.13+q*.317),s*(.14*u+.093*beat))
    }
  }
  for(let i=0;i<7;i++){
    r['spine'+i].rotation.set(.162*sin(t*4.24-.68*i)+.044+.081*h,.173*sin(t*3.93-.61*i)+.059*bank,.093*glide)
  }
}

function titan(a){
  const {rig:r,c,phase,gait,bounce,hit,fall,time:t,pose:p,arrival,settle}=a
  const {charge:q,drive:l,side:dir,slump,contact:h,recoil:k,action}=c
  const sweep=action==='sweep',rain=action==='rain',solar=action==='eclipse'
  const stride=sin(TAU*phase)*gait
  const u=titanChest(c),breath=sin(t*2.23)*.049
  r.hips.position.set(.113*stride+.42*u.x,2.146+.068*bounce-.202*q-.323*l-.12*h-.207*slump-.803*fall-.259*arrival-.083*settle,.114*q-.125*l+.114*hit+.17*fall)
  r.hips.rotation.set(-.106*gait,.196*stride+.4*u.yaw,-.087*stride+.413*u.roll)
  r.chest.position.set(u.x,u.y-1.068*fall,u.z+.366*fall)
  r.chest.rotation.set(u.pitch+.389*fall,u.yaw,u.roll,'YXZ')
  const spine=V(0,.245,.011).applyQuaternion(r.hips.quaternion).add(r.hips.position)
  const upper=V(0,-.197,.022).applyQuaternion(r.chest.quaternion).add(r.chest.position)
  shaft(r.column,upper,spine,1.12,a.dt)
  r.head.position.y=1.087+breath-.112*q-.25*slump+.09*hit-.16*arrival
  r.head.rotation.set(-.151-.68*u.pitch-.214*slump+.126*hit-.416*arrival+.102*settle,-.71*u.yaw+.085*stride,-.7*u.roll+.048*cos(t*1.98))
  r.irisRing.rotation.z=t*.24+.33*q-.368*h
  for(const key of ['ring','gear']){
    const g=r[key]
    g.position.y=4.061+.106*sin(t*1.65)+.223*q-.199*l-.31*slump-1.03*fall
    g.position.z=.861+.203*q+.112*hit
    g.rotation.set(.097+.092*hit+.191*fall,u.yaw*.22,(key==='ring'?-.161:.249)*t+(q+arrival*5.74)*(key==='ring'?.19:-.329),'YXZ')
    if(solar){
      g.rotation.z+=(key==='ring'?1:-1)*q*q*3.8
      g.position.y+=.38*q
    }
    g.scale.setScalar(1-.486*arrival+.074*settle+(solar?.16*q:0))
  }
  for(let j=0;j<12;j++){
    const ray=r['ray'+j],angle=j*TAU/12
    ray.rotation.set(-.218+.114*sin(t*2.69+angle)-.344*q+.14*k-.342*fall,0,angle-PI/2,'ZXY')
    ray.scale.y=1+.196*sin(t*3.17+angle)+.49*q+.51*k
  }
  boots(a,true)
  for(const s of sides){
    const attack=p.phase==='strike'
    const pull=attack?1-ease(c.t,.11,sweep?.46:.60):q
    const follow=attack?ease(c.t,sweep?.46:.60,.83):l
    const hold=attack?1:max(q,l)
    const handPos=V(s*(1.45+.179*stride*s),2.473+.086*stride*s+.064*bounce-.16*slump,
      -.773+s*.454*stride)
    let twist=-.463*s-.076*stride,pitch=-.742+.112*s*stride,roll=-s*.134
    if(solar){
      // Raise both hammers in an arc, then wrench them apart on release.
      const lift=attack?1-ease(c.t,0,.41):q
      const flare=lift*(1-lift)*4
      handPos.lerp(V(s*(2.33-1.04*lift+.24*flare),3.15+2.2*lift,
        -.82+.58*lift-.41*flare),hold)
      pitch=lerp(pitch,-.87+2.39*lift,hold)
      twist=lerp(twist,s*(.53*lift-.86),hold)
      roll+=s*(1.14*lift-.57)*hold
    }else if(rain){
      handPos.lerp(V(s*(1.819-.224*k),5.104-.296*k,-.321-.446*k),hold)
      pitch=lerp(pitch,1.092-.248*k,hold);twist=lerp(twist,-.363*s,hold)
      roll+=s*k*.234
    }else if(sweep){
      const n=dir*(attack?1-2*ease(c.t,.136,.784):q-l)
      const extension=attack?pulse(c.t,.46,.292):0
      const lead=dir===s
      handPos.lerp(V(s*(lead?.631:1.496)+n*(lead?1.42:.417),
        (lead?3.269-.814*extension:2.627)+.42*pull-.173*follow,
        lead?-.576-extension*1.677:.377-.528*pull),hold)
      twist=lerp(twist,lead?-n*1.88+s*.51*extension:-s*1.09,hold)
      pitch=lerp(pitch,lead?.229*pull-.137*follow-.632*extension:-1.094,hold)
      roll+=s*hold*1.17
    }else{
      const downstroke=attack?ease(c.t,.176,.615):l
      handPos.lerp(V(s*(1.188-.328*pull),1.587+3.97*pull-.473*h,
        -1.58+1.885*pull-.391*h),hold)
      pitch=lerp(pitch,1.949-2.832*downstroke,hold)
      twist=lerp(twist,-s*.128,hold)
      roll+=s*hold*.157
    }
    if(arrival){
      handPos.lerp(V(s*1.353,3.107,-1.245),arrival)
      pitch=lerp(pitch,-.412,arrival)
      twist=lerp(twist,s*.586,arrival)
    }
    handPos.y-=.937*fall+.12*settle
    hand(a,s,V(s*.928,.128,.063),handPos,V(s*.886,-.413,.249),true)
    r['hand'+s].rotation.set(pitch,twist,roll,'YXZ')
    drape(a,'tabard'+s,4,.27+.159*gait+.114*l,.047*s+.133*stride,.086)
    drape(a,'robe'+s,5,-.41-.3*gait-.416*u.pitch,s*(.148+.116*gait)+.268*u.yaw,.122)
    drape(a,'band'+s,4,-.322-.41*q,s*(.149+.319*q),.137)
  }
}

function hawk(a){
  const {rig:r,pose:p,c,time:t,spot,hit,dt,fall}=a
  const {charge:q,recoil:k,slump}=c
  let pose=p
  if(p.beat===undefined){
    // The isolated model viewer supplies movement only.
    const preview=a.preview??={}
    Object.assign(preview,p);advanceFlap(preview,dt,c)
    pose=preview
  }
  const {side,gait,dive,sweep,wingbeat,flap,arc,rise,center,chest,upper,lower}=flightPose(pose,c)
  r.thorax.position.set(...center)
  r.thorax.rotation.set(...chest)
  r.head.rotation.set(-.14-.19*q-.13*dive-.071*k+.15*hit,.04*side,-.166*side+.052*flap,'YXZ')
  r.head.position.set(spot.x,spot.y,spot.z).sub(pivot.copy(r.focus.position).applyQuaternion(r.head.quaternion))
  r.beak.rotation.x=-.065-.39*q-.177*k
  for(const s of sides){
    r['elbow'+s].rotation.set(...upper(s))
    r['wrist'+s].rotation.set(...lower(s))
    for(let i=0;i<6;i++){
      const u=i/5
      r['covert'+s+':'+i].rotation.set(.07*arc,-s*(1.248-.274*u-.14*dive),s*(.036*u+.053*arc))
    }
    for(let i=0;i<8;i++){
      const u=i/7
      r['primary'+s+':'+i].rotation.set(-.12*arc+.098*k,-s*(-.13+u*(.94+.24*q-.29*dive)+.212*sweep),
        s*(.153*rise*sin(wingbeat-1.1-u*.37)-.06*u+.031*sin(17*t+u)))
    }
    r['leg'+s].rotation.x=-.65-.28*gait-.36*dive+.73*q+.61*fall
    r['claw'+s].rotation.x=.72-.66*q+.123*flap
  }
  for(let i=-3;i<=3;i++){
    const fan=i*(.171+.069*q-.092*dive)
    r['tail'+i].rotation.set(-.036*arc,-PI*.5+fan,-.043*abs(i)+.081*flap+.175*q-.074*gait,'YXZ')
  }
}

const animate={hound,guard,wing,ray,hawk,titan}
const supports={hound:['footf1','footf-1','footr1','footr-1'],guard:['foot1','foot-1'],titan:['foot1','foot-1']}
const depth={guard:.102,titan:.243,hound:.082}
const pivot=V()
// An interruption should start at the exact sampled pose, including a
// machine killed in mid-air. Stuns still track the live authoritative lens.
function interrupt(a,dying){
  const {pose:p,rig:r}=a
  if(a.lastPhase===p.phase)return
  a.blendFrom=null
  if(!dying&&p.phase!=='stun')return
  const liveAnchor=r.head&&a.kind!=='titan'?r.head:r.turret||r.chest
  a.blendFrom=a.mesh.skeleton.bones
    .filter(b=>dying||b!==liveAnchor&&b!==r.focus&&!(a.kind==='hawk'&&/^(thorax|elbow|wrist)/.test(b.name)))
    .map(b=>[b,b.position.clone(),b.quaternion.clone(),b.scale.clone()])
}
function collapse(a,side,dying){
  const {kind,rig:r,c,pose:p,fall}=a
  const base=r.base,fly=kind==='wing'||kind==='ray'||kind==='hawk',dog=kind==='hound'
  const shrink=dying?ease(c.t,.786,1):0,scale=1-.999*shrink
  const twitch=dying?.158*pulse(c.t,.221,.193):0
  const pitch=fly?1.66*fall:dog?.081*fall:.983*fall
  base.rotation.set(pitch+twitch,side*fall*(dog?.23:.568),side*fall*(fly?2.43:dog?1.475:.579),'YXZ')
  let y=0
  if(fall&&fly){
    // Rotate the beetle about its own thorax, never about the floor below it.
    const centre=pivot.copy(r.thorax.position).applyQuaternion(base.quaternion).y
    y=.67-centre-((p.y??1.63)-.087)*fall+.081*pulse(c.t,.757,.1)
  }else if(fall){
    // Pick the load-bearing boot as the fallen weight changes sides.
    for(const key of supports[kind]){
      const floor=pivot.copy(r[key].position).applyQuaternion(base.quaternion).y
      y=max(y,depth[kind]-floor)
    }
  }
  base.position.set(.21*side*fall,fly?y*scale-(p.y??1.63)*(1-scale):y*scale,height[kind]*.077*fall)
  base.scale.setScalar(scale)
  if(a.blendFrom){
    const left=1-ease(c.t,0,dying?.309:.218)
    if(left)for(const [bone,pos,orientation,size] of a.blendFrom){
      bone.position.lerp(pos,left)
      bone.quaternion.slerp(orientation,left)
      bone.scale.lerp(size,left)
    }
    else a.blendFrom=null
  }
}
export function control(a,p,dt,time){
  dt=max(.00001,min(.12,dt))
  const {kind,uniform}=a
  const seed=(p.seed||0)%997
  const speed=normalSpeed[kind],vx=p.vx||0,vz=p.vz||0
  const actual=hypot(vx,vz),walk=p.phase==='move'?min(1,actual/speed):0
  a.gait=blend(a.gait??walk,walk,14,dt)
  // Large guardians take shorter steps relative to the length of their legs.
  // Use the same effective stride here and in plant() at every gait.
  const cadence=min(actual/max(.24,a.gait),speed*1.37)/stride[kind]
  a.phase=((a.phase??(seed*.61803)%1)+dt*cadence)%1
  a.bounce=-cos(a.phase*TAU*2)*a.gait
  if(actual>.011){a.moveX=vx/actual;a.moveZ=vz/actual}
  else if(a.moveX===undefined){a.moveX=0;a.moveZ=-1}
  a.feet??={}
  a.pose=p;a.dt=dt;a.time=time+seed*.136
  const c=a.c=actionCurve(kind,p)
  a.spot=weakSpot(kind,p,c)
  const impact=max(0,min(1,p.impact||0))
  a.hit=blend(a.hit||0,impact,28,dt)
  const dying=p.phase==='dead',born=p.phase==='spawn'
  // Assemble from a folded stance. The overshoot propagates through the
  // hands, helmet and cloth after the loading scan reaches the shoulders.
  a.arrival=born?1-ease(c.t,.086,.795):0
  a.settle=born?pulse(c.t,.735,.25):0
  a.fall=dying?ease(c.t,.069,.721):0
  const side=seed%2?1:-1
  const charge=c.charge+.51*c.contact+.73*c.recoil
  const off=dying?1-ease(c.t,.25,.86):1
  uniform.value.set((charge+(born?1.34*(1-c.t):0))*off,impact,Number(!!p.elite),
    off*(.92+.126*sin(a.time*4.5)+.4*(1-min(1,p.hp??1))))
  a.phaseUniform.value.set(born?c.t:1,dying?c.t:0,height[kind])
  interrupt(a,dying)
  animate[kind](a)
  collapse(a,side,dying)
  a.lastPhase=p.phase
}
