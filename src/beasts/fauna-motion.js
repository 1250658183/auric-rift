import {motion as sand} from './sand-cast.js'
import {motion as tide} from './tide-cast.js'
import {motion as forge} from './forge-cast.js'
import {motion as star} from './star-cast.js'
import {actionCurve,ease,pulse,weakSpot} from './targets.js'
import {sides,TAU} from './forge.js'
const {sin,cos,PI}=Math

// Controls are driven by interpolated server phases. Only gait, suspended
// appendages and the planetary orbits run on the local clock.
function dig(a,{t,wind,strike,rest},time){
  const r=a.rig,free=1-wind-strike-rest
  const sink=wind*ease(t,.08,.64)+strike*(1-ease(t,0,.12))
  const thrust=strike*pulse(t,.16,.16)
  const sweep=strike*ease(t,0,.12)*(1-ease(t,.27,.88))
  const drift=sin(time*2.7)
  r.back.position.y=.54-.40*sink+.25*thrust-.14*a.c.slump+.02*drift
  r.back.rotation.x=.15*thrust-.12*sink
  // The face follows the exposed eye instead of disappearing below the deck.
  r.prow.position.set(a.spot.x,a.spot.y-.085,a.spot.z+.225)
  for(const s of sides){
    for(let j=0;j<4;j++){
      const id=s+':'+j,step=a.phase*TAU+PI*(j+(s>0?1:0))
      const lift=Math.max(0,sin(step))*free*a.gait
      const hip=r['hip'+id]
      hip.position.y=.42-.42*sink+.09*thrust
      hip.rotation.set(0,s*.36*cos(step)*free*a.gait,s*(.28*lift-.14*sink))
      r['knee'+id].rotation.z=s*(.12*lift+.56*sink+.42*thrust)
    }
    const claw=r['claw'+s]
    claw.position.y=.57-.50*sink+.32*thrust
    claw.rotation.set(-.14*sink+.18*thrust,s*(-.06-.49*sink+.38*sweep),s*(.23*thrust+.06*drift))
    r['palm'+s].rotation.set(.47+.04*drift+.37*sweep,s*.08,s*.43)
    r['pincer'+s].rotation.y=s*(.56+.25*sink-.84*sweep+.065*drift)
  }
  for(let j=0;j<6;j++){
    const pivot=r['tail'+j]
    const bend=j===0?.32:-.38
    pivot.rotation.set(bend+(j===0?.64:.21)*sink-(j===0?.99:-.081)*sweep,
      .028*sin(time*3-j*.42),j===0?.23*sin(time*2.3)+.53*sink:.02*drift)
  }
  r.sting.rotation.x=-.37-.49*sweep
}
function unfold(a,{t,wind,strike,rest},time){
  const r=a.rig
  const tide=a.c.action==='tide'
  const brace=wind*ease(t)+strike*(1-ease(t,0,.1))
  const open=tide?(strike*ease(t,0,.1)+rest*(1-ease(t))):a.c.recoil
  const roll=sin(time*1.83)
  r.thorax.position.y=.61+.055*roll+.086*open-.124*a.c.slump
  r.shell.rotation.set(.19*open,.15*roll,.24*roll-1.1*brace+.86*open)
  for(const s of sides){
    r['operculum'+s].rotation.set(.12*roll,-s*(.45+.85*brace-.59*open),s*(.28*open+.17*roll))
  }
  for(let i=0;i<8;i++){
    const angle=TAU*i/8,phase=time*4+angle
    for(let j=0;j<4;j++){
      const b=r['feel'+i+':'+j]
      const curl=j===0?.24-.20*brace+.83*open:.16*cos(phase-j*.65)-.36*open
      b.rotation.set(-sin(angle)*curl+.09*sin(phase-j*.53),0,cos(angle)*curl+.062*cos(phase-j*.23))
    }
  }
}
function hammer(a,{t,wind,strike,rest},time){
  const r=a.rig
  const lift=wind*ease(t,0,.81)+strike*(1-ease(t,0,.08))
  const fall=strike*ease(t,0,.08)+rest*(1-ease(t,.04,.90))
  const stomp=strike*(pulse(t,.08,.08)+.46*pulse(t,.4,.1)+.24*pulse(t,.726,.12))
  const step=a.phase*TAU,pace=a.gait*(1-wind-strike-rest)
  r.chest.position.y=1.33+.04*Math.abs(sin(step))*pace-.29*lift-.17*fall-.14*a.c.slump
  r.chest.rotation.set(.04*lift,0,.032*pace*sin(step))
  for(const s of sides){
    const leg=r['strut'+s],up=Math.max(0,s*sin(step))*pace
    leg.rotation.x=s*.41*cos(step)*pace
    // Compensate the ankle's arc on the support side. Only the leg on the
    // return stroke should lift away from the supporting plane.
    leg.position.y=.78+.12*up-.51*(1-cos(leg.rotation.x))
    r['boot'+s].rotation.x=-leg.rotation.x
    r['stack'+s].position.y=.28+.127*lift-.14*stomp+.02*sin(time*7+s)
  }
  r.shoulder1.rotation.set(.16+2.04*lift+.54*fall,0,.28-.57*lift-.28*fall,'ZXY')
  r.fore1.rotation.x=.62-.17*lift-.02*fall
  // A fixed shaft in the fist. Sweep the head all the way to the floor on
  // the first contact, then let the chimney pistons echo the ground cracks.
  r.maul.rotation.set(-1.01-1.30*lift-2.136*fall,0,-.61*(1-lift-fall))
  r['shoulder-1'].rotation.set(.17-.46*lift+.71*fall,0,-.23-.77*lift)
  r['fore-1'].rotation.x=.67+.26*lift+.13*stomp
}
function align(a,{t,wind,strike,rest},time){
  const r=a.rig
  const aim=wind*ease(t)+strike*(1-ease(t,0,.08))
  const flash=strike*pulse(t,.09,.09)
  const release=strike*ease(t,0,.08)+rest*(1-ease(t))
  r.thorax.rotation.z=time*.29+aim*.41-release*.52
  r.thorax.scale.setScalar(1-.15*aim+.18*flash-.12*a.c.slump)
  for(let j=0;j<12;j++){
    const b=r['sector'+j]
    b.rotation.set(.14*sin(time*1.8+j),.34+.83*aim-.56*release,j*TAU/12,'ZYX')
    b.scale.x=1+.25*release
  }
  // Lock three free gyroscopes into a single circular sight just before firing.
  for(let j=0;j<3;j++){
    const b=r['orbit'+j],sign=j===1?-1:1
    const angle=time*(.93+.26*j)*sign+j*TAU/3
    b.rotation.set((.38+.24*j)*cos(angle)*(1-aim),.78*sin(angle)*(1-aim),angle+2.4*release)
    const k=r['planet'+j]
    k.rotation.x=time*sign*2
    k.scale.setScalar(1+.52*aim+.89*flash)
  }
}
const motion={...sand,...tide,...forge,...star,sapper:dig,conch:unfold,smith:hammer,oracle:align}
export function controlFauna(a,p,dt,time){
  const c=a.c=actionCurve(a.kind,p)
  const r=a.rig,t=c.t
  const wind=+(p.phase==='wind'),strike=+(p.phase==='strike'),rest=+(p.phase==='recover')
  const fall=p.phase==='dead'?ease(t,0,.72):0,born=p.phase==='spawn'?t:1
  const speed=Math.hypot(p.vx||0,p.vz||0)
  const seed=(p.seed||0)%997
  a.gait=Math.min(1,speed/5)
  a.phase=((a.phase??seed*.618)+Math.min(.1,dt)*speed*.47)%1
  // Keep a fallen creature's last articulation. Snapping a raised hammer
  // or a buried tail back to idle would look like another attack.
  if(p.phase!=='dead'){
    a.spot=weakSpot(a.kind,p,c)
    r.focus.position.set(a.spot.x,a.spot.y,a.spot.z)
    motion[a.fauna](a,{t,wind,strike,rest},time+seed*.067)
  }
  r.base.scale.y=1-.74*fall
  r.base.rotation.z=.95*fall
  r.base.position.y=-(p.y||0)*fall
  a.uniform.value.set(.88*wind*ease(t)+.94*strike*pulse(t,.1,.1)+(1-born)*.6,
    p.impact||0,+!!p.elite,(1-fall)*(.92+.1*sin(time*5)))
  a.phaseUniform.value.x=born
  a.phaseUniform.value.y=fall
}
