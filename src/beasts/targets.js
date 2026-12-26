// Shared with the simulation. Right handed, metres, -Z forward. All offsets
// below are in the actor's local space, BEFORE applying its yaw and root.y.
//
//         body width × height (m)      weak centre at rest          radius
// hound       .92 × 1.28, length 1.85    0, .97, -.77                .235
// guard      1.06 × 2.19                 0,1.93, -.18                .260
// wing       1.26 × 1.27                 0, .67, -.49                .245
// ray        1.38 × 1.22                 0, .63, -.63                .286
// hawk       1.38 × 1.42                 0,1.107,-.859               .298
// titan      2.74 × 5.36                 0,3.56, -.78                .510
// Ears, banners, halos, outer feathers and weapons are decorative. The
// hawk's two armoured spars per wing share their pose with the hit test.
// Wing origin is the BOTTOM of its hovering body, not the floor below it.
// Recommended contact times as fractions of the STRIKE phase.
export const contacts={
  pounce:[.70], howl:[.49], slash:[.52], invoke:[.49], shot:[.12,.48,.84], strafe:[.13,.50,.87],
  slam:[.60], sweep:[.46], rain:[.14,.49,.84], lance:[.22], eclipse:[.04]
}
export function ease(x,a=0,b=1){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export const pulse=(x,centre,spread)=>1-ease(Math.abs(x-centre),0,spread)

// Only this lift moves a ground creature's entire hit volume. The root itself
// stays on the ground. The returned weakSpot already includes the lift.
export function bodyLift(kind,pose){
  if(kind!=='hound'||pose.phase!=='strike'||pose.action&&!['pounce','leap'].includes(pose.action))return 0
  const t=Math.min(1,Math.max(0,(pose.progress||0)/.74))
  return 3.52*t*(1-t)
}

// The wind, contact and follow-through envelopes are continuous at the phase
// boundaries. Never drive a shootable anchor with local wall time, damage
// flashes, procedural noise or an extra layer of client-only interpolation.
export function actionCurve(kind,pose){
  const phase=pose.phase,t=pose.progress||0,side=pose.side<0?-1:1
  const action=pose.action||({hound:'pounce',guard:'slash',wing:'shot',ray:'lance',titan:'slam'})[kind]
  const wind=phase==='wind',strike=phase==='strike',recover=phase==='recover'
  const fire=contacts[action]||[.5],at=fire[0]
  const fade=recover?1-ease(t,.02,1):0
  if(kind==='guard'&&action==='wheel'&&(wind||strike||recover)){
    // Raise the blade, slam the hilt down at release, then hold the
    // shield low. The faceplate follows two pulses of the turning wheel.
    const press=wind?ease(t,.78,1):strike?1:fade
    const rise=wind?ease(t,.03,.73)*(1-press):0
    const beat=strike?Math.sin(t*4*Math.PI):0
    const contact=wind?ease(t,.9,1):strike?1-ease(t,0,.078):0
    return {charge:rise,drive:press*(.84+.106*beat),contact,
      recoil:strike?(.31+.24*beat)*ease(t,0,.035)*ease(t,1,.965):0,jump:0,slump:0,side,t,action,call:rise+press}
  }
  const multi=fire.length>1
  const charge=wind?ease(t,0,.96):strike?1-ease(t,multi?.86:at*.28,multi?1:at+.11):0
  const drive=strike?ease(t,.02,at+.12):fade
  const contact=strike?pulse(t,at,action==='pounce'?.21:Math.min(at,.18)):0
  const recoil=strike&&multi?Math.max(...fire.map(x=>pulse(t,x,.112))):0
  const jump=bodyLift(kind,pose)
  const slump=phase==='stun'?ease(t,0,.16)*(1-ease(t,.32,1)):0
  const call=action==='howl'||action==='invoke'
    ?(wind?ease(t,.13,1):strike?1:fade):0
  return {charge,drive,contact,recoil,jump,slump,side,t,action,call}
}

// The war god's core is mounted 78 cm in front of a turning breastplate.
// Reuse this exact transform for both the armour rig and the ray target.
export function titanChest(c){
  const {charge:q,drive:a,contact:h,recoil:k,side:s,action,slump}=c
  const sweep=action==='sweep',rain=action==='rain'||action==='eclipse'
  const yaw=s*(sweep?1.08*q-.94*a:.21*q-.18*a)
  const pitch=rain?.21*q+.061*k:sweep?-.082*q-.21*a:.27*q-.43*a-.18*h
  const roll=s*(sweep?-.11*q+.12*a:.038*q-.086*a)
  const x=s*(sweep?.284*q-.25*a:.10*q-.093*a)
  const y=3.56+(rain?.214*q:.088*q)-(sweep?.237:rain?.044:.49)*a-.187*h-.34*slump
  const z=.107*q-(rain?.04:.23)*a+.104*slump
  return {x,y,z,yaw,pitch:pitch-.24*slump,roll}
}

export function weakSpot(kind,pose={},c=actionCurve(kind,pose)){
  const {charge:q,drive:a,contact:h,recoil:k,jump:j,side:s,slump}=c
  if(kind==='hound')return {
    x:s*(.075*q-.048*a),y:.97+j-.258*q-.17*a-.126*h-.155*slump+.41*c.call,
    z:-.77+.185*q-.12*a-.103*j+.068*slump+.128*c.call,r:.235
  }
  if(kind==='guard')return {
    x:s*(.112*q-.135*a),y:1.93-.203*q-.158*a-.074*h-.21*slump,
    z:-.18+.123*q-.249*a+.091*slump,r:.26
  }
  if(kind==='wing')return {
    x:0,y:.67+.098*q-.072*k-.09*slump,z:-.49-.109*q+.134*k+.07*slump,r:.245
  }
  if(kind==='ray')return {
    x:0,y:.63+.041*q-.106*k-.17*slump,z:-.63-.149*q+.146*k+.091*slump,r:.286
  }
  if(kind==='hawk')return {
    x:0,y:1.107+.119*q-.154*a-.046*k-.283*slump,z:-.859+.085*q-.127*a+.058*k+.14*slump,r:.298
  }
  const p=titanChest(c),len=.78*Math.cos(p.pitch)
  return {x:p.x-len*Math.sin(p.yaw),y:p.y+.78*Math.sin(p.pitch),
    z:p.z-len*Math.cos(p.yaw),r:.51}
}
