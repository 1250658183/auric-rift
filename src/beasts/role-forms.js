import * as T from 'three'
import {Forge,sides,steel,black,bronze,gold,pale,fire} from './forge.js'
import {ease,pulse} from './targets.js'
import {enemyRoles,enemyAffixes} from '../../shared/enemy-roles.js'

// Decorative armour must never introduce another apparent weak point.
const tint=(m,hex,light=0)=>({...m,color:new T.Color(hex).toArray(),surface:[m.surface[0],m.surface[1],.28,light]})
const iron=tint(steel,0x33313d),edge=tint(pale,0xc9ad7c)
const factories=new Map()
const families={bulwark:'guard',mender:'wing',runner:'hound',weaver:'wing',spotter:'wing',jammer:'ray',stalker:'hound'}
const load=p=>p.phase==='wind'?ease(p.progress||0,0,.96):p.phase==='strike'?1-ease(p.progress||0,.15,1):0
const contact=p=>p.phase==='strike'?pulse(p.progress||0,.24,.24):0
const copy=(to,from)=>{to.position.copy(from.position);to.quaternion.copy(from.quaternion);to.scale.copy(from.scale)}
function plate(f,m,points,out,rim=edge){
  f.plate(m,points,out,rim,.12)
  f.plate(iron,points.slice().reverse(),out.map(x=>-x*.45),bronze,0)
}

function bulwark(f,m,signal){
  // Raised ceramic border surrounds amber glass lamellae. Each half opens
  // with its arm on the release, always leaving the faceplate exposed.
  const amber=tint(gold,0xff9212,.68),rim=tint(pale,0xffedbb,.32)
  for(const s of sides){
    f.on('mount')
    f.rod(iron,[s*.16,-.16,-.08],[s*.25,-.25,-.34],.052,.047,6)
    f.bone('shield'+s,'mount',[s*.12,-.19,-.31])
    const p=(x,y,z=0)=>[s*x,y,z]
    plate(f,m,[p(-.13,.32),p(.32,.30),p(.48,.16),p(.45,-.45),p(.12,-.66),p(-.13,-.53)],[0,0,-.065])
    f.plate(amber,[p(-.06,.23,-.07),p(.23,.22,-.07),p(.39,.09,-.07),p(.34,-.37,-.07),p(.09,-.56,-.07),p(-.06,-.44,-.07)],[0,0,-.016],iron,.14)
    for(let i=0;i<3;i++){
      const y=.05-.16*i
      f.path(i===1?iron:rim,[p(.01,y-.09,-.095),p(.24,y,-.096),p(.30,y+.074,-.095)],.022,5)
    }
    f.rod(signal,p(-.09,.16,-.09),p(-.09,-.42,-.09),.023,.023,5)
  }
}
function mender(f,m,signal){
  // Open, ribbed healing wings and a U crown; no solid floating orb.
  f.on('mount')
  f.path(bronze,[[-.21,.13,.24],[0,.24,.29],[.21,.13,.24]],.045,6)
  f.path(edge,[[-.18,.43,.26],[-.13,.57,.27],[0,.39,.29],[.13,.57,.27],[.18,.43,.26]],.026,5)
  for(const s of sides){
    f.bone('healingWing'+s,'mount',[s*.26,.18,.23])
    // Raised outer ribs clear the stock doors; the centre stays an open U.
    f.path(iron,[[0,0,0],[s*.48,.24,.05],[s*.86,.62,.09],[s*.86,.94,.12,.012]],.04,6)
    for(let j=0;j<3;j++){
      const x=.24+j*.20,y=.12+j*.16
      plate(f,m,[[s*x,y,.02],[s*(x+.10),y+.21,.02],[s*(x+.19),y+.36,.08],
        [s*(x+.18),y+.10,.11],[s*(x+.09),y-.06,.07]],[0,.012,-.028])
      f.path(signal,[[s*(x+.02),y+.035,-.015],[s*(x+.10),y+.17,-.016],[s*(x+.17),y+.29,.043,.003]],.012,5)
    }
  }
}
function runner(f,m,signal){
  f.on('mount')
  // Twin ribbed charge canisters hang to either side of the lower saddle.
  const lava=tint(fire,0xff4907,1.3)
  for(const s of sides){
    f.on('mount')
    f.bone('fuel'+s,'mount',[s*.29,.11,.24])
    f.orb(lava,[0,0,0],[.175,.196,.38],12,8)
    for(const z of [-.19,0,.19])f.ring(iron,[0,0,z],z===0?.194:.176,.025,'z',12,4)
    f.on('mount')
    f.path(iron,[[s*.12,.18,-.14],[s*.16,.24,.19],[s*.12,.17,.59]],.058,6)
    f.path(signal,[[s*.10,.24,-.1],[s*.13,.285,.2],[s*.09,.23,.55]],.015,5)
  }
  for(let j=0;j<4;j++){
    f.bone('burningSpine'+j,'mount',[0,.20,-.09+j*.19])
    const h=.35-j*.025
    for(const s of sides){
      const p=(x,y,z)=>[s*x,y,z]
      plate(f,m,[p(.015,0,-.05),p(.13,.055,-.04),p(.10,h,.14),p(.035,h-.06,.20),p(.018,.02,.12)],[s*.023,0,0])
      f.path(fire,[p(.047,.05,-.026),p(.073,h*.56,.07),[...p(.066,h-.06,.14),.003]],.012,5)
    }
  }
}
function weaver(f,m,signal){
  // Stagger the four forks laterally, not just in depth. Their lower open
  // tines sit outside the stock fans even head-on; no broad filled web sheet.
  for(const s of sides)for(let j=0;j<2;j++){
    const reach=.52+j*.43,drop=-.22+j*.08
    f.bone(`webArm${s}:${j}`,'mount',[s*.42,-.13,-.02+j*.25])
    f.path(iron,[[0,0,0],[s*reach*.58,.025,.03],[s*reach,drop,-.06]],.045,6)
    plate(f,m,[[0,.025,-.04],[s*reach*.58,.075,-.005],[s*reach,drop+.045,-.055],
      [s*reach*.77,drop+.01,-.095],[s*.07,-.015,-.08]],[0,.026,-.016])
    f.bone(`webFork${s}:${j}`,`webArm${s}:${j}`,[s*reach,drop,-.06])
    f.path(bronze,[[0,0,0],[s*.10,-.24,-.13],[s*.13,-.36,-.23,.012]],.03,5)
    for(const k of sides)f.path(edge,[[s*.10,-.23,-.13],[s*(.13+.12*k),-.35,-.23],
      [s*(.12+.11*k),-.56,-.30,.002]],.023,5)
    f.path(signal,[[s*.04,-.365,-.245],[s*.22,-.42,-.285],[s*.04,-.42,-.285],[s*.22,-.365,-.245]],.007,4)
  }
}
function spotter(f,m,signal){
  f.on('mount')
  plate(f,iron,[[-.13,.06,.20],[.13,.06,.20],[.10,.18,.32],[-.10,.18,.32]],[0,.026,0])
  f.bone('signalMast','mount',[0,.13,.27])
  f.rod(iron,[0,0,0],[0,1.40,0],.047,.024,7)
  for(const y of [.12,.25,.38])f.ring(bronze,[0,y,0],.044,.01,'y',10,4)
  f.bone('antenna','signalMast',[0,1.28,0])
  // A narrow, unlit asymmetric T above the opened elytra, not a second lens.
  f.rod(iron,[-.31,0,0],[.31,0,0],.026,.026,5)
  for(const s of sides){
    f.rod(iron,[s*.23,0,0],[s*.23,s<0?.26:.12,.02],.023,.01,5)
    f.rod(bronze,[s*.19,.01,-.017],[s*.19,s<0?.14:.08,-.017],.008,.005,4)
    plate(f,m,[[s*.08,-.05,-.015],[s*.22,-.05,-.015],[s*.22,.04,0],[s*.08,.06,0]],[0,0,-.015])
  }
}
function jammer(f,m,signal){
  for(const s of sides){
    f.bone('forkWing'+s,'mount',[s*.24,.10,.17])
    plate(f,iron,[[0,-.04,0],[s*.20,-.035,.02],[s*.33,.10,.18],[s*.21,.18,.17],[0,.06,.03]],[0,.025,-.02])
    // Twin separated tines frame the sky. Flat metal blades, never gems.
    for(let j=0;j<2;j++){
      f.bone(`jammerTine${s}:${j}`,'forkWing'+s,[s*.19,.07,.09+j*.24])
      const p=(x,y,z)=>[s*x,y,z]
      plate(f,m,[p(0,-.025,0),p(.12,.19,.04),p(.39,.33,.20),p(.35,.20,.25),p(.09,.015,.12)],[0,.026,-.03])
      f.path(signal,[p(.05,.025,-.015),p(.14,.16,.055),[...p(.33,.26,.177),.003]],.012,5)
    }
  }
}
function stalker(f,m){
  f.on('mount')
  // A low horizontal saddle and paired unlit sickles below the forehead.
  plate(f,iron,[[-.20,.06,-.20],[.20,.06,-.20],[.22,.09,.20],[0,.15,.36],[-.22,.09,.20]],[0,.03,0],bronze)
  for(const s of sides){
    f.bone('shadowBlade'+s,'mount',[s*.23,-.15,-.12])
    const p=(x,y,z)=>[s*x,y,z]
    f.rod(black,p(0,0,.06),p(.04,-.02,-.17),.047,.04,6)
    plate(f,m,[p(-.035,.025,-.09),p(.075,.035,-.15),p(.15,-.025,-.39),p(.07,-.13,-.51),p(.06,-.055,-.29),p(-.035,-.015,-.19)],[s*.014,0,0],bronze)
    f.path(edge,[p(.072,.021,-.17),p(.133,-.027,-.375),[...p(.072,-.113,-.477),.002]],.009,5)
  }
}
const builds={bulwark,mender,runner,weaver,spotter,jammer,stalker}
function affixPart(f,key){
  const m=tint(steel,enemyAffixes[key].color)
  f.bone('affix','mount',[0,.17,.20])
  if(key==='plated'){
    plate(f,m,[[-.22,0,0],[.22,0,0],[.18,.12,.08],[0,.18,.12],[-.18,.12,.08]],[0,.025,0])
  }else if(key==='skirmisher'){
    for(const s of sides)plate(f,m,[[s*.06,0,0],[s*.17,.07,.04],[s*.12,.18,.29],[s*.06,.055,.18]],[s*.015,.014,0])
  }else{
    f.shell(iron,[[0,.09,.08],[.04,.12,.10],[.21,.10,.09],[.26,.075,.075]],8,.7)
    for(const s of sides)f.rod(m,[s*.105,.05,-.07],[s*.085,.21,-.065],.014,.011,5)
    f.ring(bronze,[0,.22,0],.085,.013,'y',10,4)
  }
}
function animate(role,r,p,time){
  const q=load(p),h=contact(p),u=p.progress||0
  for(const s of sides){
    if(role==='bulwark'){
      const b=r['shield'+s],release=p.phase==='strike'?ease(u,.13,.65):p.phase==='recover'?1-ease(u):0
      b.position.set(s*(.12+.08*release),-.19+.045*q,-.31-.06*q)
      b.rotation.set(-.16*q,s*(.035+.14*q+.76*release),s*(-.035-.06*q))
    }else if(role==='runner'){
      r['fuel'+s].scale.setScalar(1+.11*Math.sin(time*9)+.36*q)
    }else if(role==='mender'){
      r['healingWing'+s].rotation.set(-.12*q,-s*(.09+.16*q),s*(.09+.46*q+.055*Math.sin(time*3+s)))
    }else if(role==='weaver'){
      for(let j=0;j<2;j++){
        r[`webArm${s}:${j}`].rotation.set(-.30*q+.52*h,-s*(.12+.37*q),s*(.07+.19*q))
        r[`webFork${s}:${j}`].rotation.set(.36*q-.45*h,s*(.12+.22*q),-.09*s*q)
      }
    }else if(role==='jammer'){
      r['forkWing'+s].rotation.set(.12*q,-s*(.11+.52*q),s*(.04+.27*q))
      for(let j=0;j<2;j++)r[`jammerTine${s}:${j}`].rotation.set(-.11*h,s*(j?-.10:.10)*(q+h),s*.025*Math.sin(time*4+j))
    }else if(role==='stalker'){
      r['shadowBlade'+s].rotation.set(-.13*q+.23*h,-s*(.08+.28*q-.12*h),s*(-.035-.11*q))
    }
  }
  if(role==='runner')for(let j=0;j<4;j++){
    const b=r['burningSpine'+j]
    b.rotation.set(.10+.53*q-.35*h,0,.028*Math.sin(time*5-j))
    b.scale.y=1-.24*q+.13*h
  }
  if(role==='spotter'){
    r.signalMast.rotation.set(-.14*q+.12*h,.22*Math.sin(time*1.7)*(1-q),0)
    r.antenna.rotation.y=.32*Math.sin(time*2.3)*(1-q)
    r.signalMast.scale.y=1+.06*q
  }
}

export function createRoleForm(actor,requestedRole,requestedAffix){
  const role=families[requestedRole]===actor.kind?requestedRole:null
  const affix=Object.hasOwn(enemyAffixes,requestedAffix)?requestedAffix:null
  if(!role&&!affix)return null
  const key=actor.kind+':'+(role||'')+':'+(affix||'')
  if(!factories.has(key)){
    const f=new Forge()
    f.bone('mount')
    if(role){
      const m=tint(steel,enemyRoles[role].color,role==='spotter'?0:.33),signal=tint(gold,enemyRoles[role].color,.86)
      builds[role](f,m,signal)
    }
    if(affix)affixPart(f,affix)
    factories.set(key,f.finish('Role · '+(role||actor.kind),2.6,actor.phaseUniform.value.z))
  }
  const layer=factories.get(key)(),{root,mesh,rig}=layer
  const source=actor.rig[role==='runner'||role==='stalker'?'back':actor.rig.chest?'chest':actor.rig.thorax?'thorax':'rump']
  root.userData.role=role;root.userData.affix=affix
  root.userData.decorative=mesh.userData.decorative=true
  mesh.castShadow=false
  actor.rig.base.add(root)
  let disposed=false
  function sync(){
    copy(rig.mount,source)
    layer.uniform.value.copy(actor.uniform.value)
    layer.phaseUniform.value.copy(actor.phaseUniform.value)
    layer.veil.value=actor.veil.value
    layer.elementUniform.value.copy(actor.elementUniform.value)
  }
  sync();animate(role,rig,{phase:'move',progress:0},0)
  return {
    // Only non-target bones receive the low stalker stance. control() resets
    // these each frame; head/focus and every authoritative anchor stay live.
    poseRig(pose){
      if(disposed||role!=='stalker'||!['move','wind','strike','recover'].includes(pose.phase))return
      const q=load(pose)
      actor.rig.back.position.y-=.055+.025*q
      actor.rig.rump.position.y-=.045+.02*q
      for(const s of sides)actor.rig['ear'+s].rotation.z=-s*(.68+.18*q)
    },
    update(pose,time,held=false){
      if(disposed)return
      sync()
      root.visible=mesh.visible=!pose.cloaked&&((pose.hp??1)>0||pose.phase==='dead'&&(pose.progress||0)<.48)
      if(!held)animate(role,rig,pose,time)
    },
    dispose(){
      if(disposed)return
      disposed=true;layer.dispose()
      // Geometry belongs to the bounded species/role/affix factory cache,
      // just like the stock skins. It must outlive other pack members.
    }
  }
}
