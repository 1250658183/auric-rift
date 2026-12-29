import * as T from 'three'
import {Forge,TAU,sides,black,pale,gold,bronze} from './forge.js'
import {ease,pulse} from './targets.js'
import {enemyRoles,enemyAffixes} from '../../shared/enemy-roles.js'

// All marks are attached to existing bones, never the reverse. Instancing
// these as rigid batches keeps them out of the weak-point and IK solves.
const {cos,sin,PI}=Math
const vivid=hex=>({...gold,color:new T.Color(hex).toArray()})
const ice=vivid(0xd1fbff),gilt=vivid(0xffd65e),brine=vivid(0x1cc7bc),spark=vivid(0xff4818)
const iris=vivid(0xad7bff),dune=vivid(0xbd632c)
const assets=new Map()
const lacquer=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.25,side:T.DoubleSide})
const neon=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide})
function batch(name,draw,material=neon){
  if(!assets.has(name)){
    const f=new Forge()
    draw(f)
    const geometry=f.geometry(name)
    for(const field of ['skinIndex','skinWeight','uv','alloy'])geometry.deleteAttribute(field)
    assets.set(name,geometry)
  }
  const mesh=new T.Mesh(assets.get(name),material)
  mesh.name=name;mesh.userData.decorative=true
  return mesh
}

const localSpecies={
  stalker:[0,'back'],spotter:[0,'thorax'],bulwark:[1,'chest'],mender:[1,'thorax'],
  runner:[2,'back'],weaver:[2,'thorax'],jammer:[3,'thorax'],guard:[3,'chest'],bounty:[-1,'back']
}
function regalia(f,key){
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    if(key==='stalker'){
      // Desert runner. Overlapping crescent blades rake the sand beside the shoulders.
      for(let i=0;i<3;i++){
        const z=-.1+.23*i,h=.16*i
        f.plate(dune,[p(.17,.07,z),p(.4,.14+h,z),p(.69,.28+h,z+.25),
          p(.56,-.06+h,z+.22),p(.18,-.13,z+.12)],[s*.033,.06,-.06],gilt)
      }
    }else if(key==='spotter'){
      // Split pennants flutter high above the shell on dune signal masts.
      for(const y of [1.1,1.43]){
        f.grid(y>1.2?gilt:dune,8,2,(u,v)=>p(.54*u,y+.095*u-.23*v*(1-.82*u),.29+.07*sin(6*u)))
      }
    }else if(key==='bulwark'){
      // Ridged conches growing along the shieldbearer's outer shoulders.
      for(let i=0;i<5;i++){
        const a=PI*i/8
        f.path(i%2?brine:ice,[p(.23,.1,.14),[...p(.46+.25*sin(a),.26+.13*cos(a),.23),.12],
          [...p(.58+.27*sin(a),.19+.56*cos(a),.39),.007]],.065,7)
      }
    }else if(key==='mender'){
      // Tendrils, tapering fan tips, and banded jellyfish bells.
      f.orb(brine,p(.46,-.14,.34),[.186,.15,.23],12,5)
      for(let i=0;i<3;i++){
        const x=.38+.095*i
        f.path(i===1?ice:brine,[p(x,-.19,.34),p(x+.13,-.53,.37),
          p(x,-.82,.39),[...p(x+.16,-1.34+i*.16,.44),.003]],.043,6)
      }
    }else if(key==='runner'){
      // Hot exhaust chimneys, bevelled flanges and a vent slot.
      f.rod(black,p(.22,.19,.50),p(.35,.72,.66),.12,.14,9)
      for(const h of [.26,.43,.6,.72])f.ring(h===.72?spark:bronze,p(.22+(h-.19)*.25,h,.5+(h-.19)*.3),.145,.033,'y',10,5)
      f.orb(spark,p(.35,.72,.66),[.12,.07,.12],10,4)
    }else if(key==='weaver'){
      for(let j=0;j<3;j++){
        const x=.79+j*.28,y=-.17-j*.067
        f.rod(black,p(x,y,.11),p(x,y-.3,.11),.105,.134,6)
        for(const lift of [.12,.24])f.ring(spark,p(x,y-lift,.11),.13,.028,'y',8,4)
        f.rod(spark,p(x,y-.3,.11),p(x,y-.5,.11),.09,.004,5)
      }
    }else if(key==='jammer'){
      // An open split phase lattice. The crosshair remains on the turret.
      for(let j=0;j<3;j++){
        const x=.27+.37*j,y=.79-.12*j
        f.path(j===1?ice:iris,[p(x,.30,.31),p(x+.14,y,.32),p(x,y+.31,.31),p(x-.14,y,.29),p(x,.30,.31)],.04,5)
      }
    }else if(key==='guard'){
      for(let i=0;i<4;i++){
        const x=.31+.15*i
        f.plate(i%2?iris:ice,[p(x,.23,.19),p(x+.29,.79-.13*i,.35),p(x+.14,.18,.24),p(x+.04,-.18,.17)],
          [s*.02,.04,-.05],black)
      }
    }else if(key==='bounty'){
      // Square, slatted coffers, handles, and a mint's punched coins.
      const x=s*.365
      f.shell(gilt,[[0,.203,.32,x,.36],[.09,.24,.34,x,.36],[.42,.24,.34,x,.36],[.52,.17,.29,x,.36]],8,.34)
      for(const z of [.13,.55]){
        f.path(bronze,[[x-.238,.01,z],[x-.238,.44,z],[x,.52,z],[x+.238,.44,z],[x+.238,.01,z]],.033,5)
        f.ring(gilt,[x,.59,z],.13,.045,'z',12,5)
      }
      f.plate(black,[[x-.1,.45,.003],[x+.1,.45,.003],[x+.1,.19,.003],[x,.1,.003],[x-.1,.19,.003]],[0,0,-.034],bronze)
    }
  }
}

// A sigil on each of three orbiting facets, readable from either side.
const marks={
  plated:[[[-3,3],[3,3],[3,-1],[0,-4],[-3,-1],[-3,3]]],
  skirmisher:[[[-3,3],[0,0],[-3,-3]],[[0,3],[3,0],[0,-3]]],
  volatile:[[[-3,-2],[-1,2],[3,3],[2,-1],[-2,-3],[-3,-2]],[[2,2],[4,4]]],
  barrier:[[[-4,1],[-2,3],[2,3],[4,1],[2,-3],[-2,-3],[-4,1]]],
  cinder:[[[-3,-2],[-1,3],[0,0],[2,2],[3,-2],[0,-4],[-3,-2]]],
  conductor:[[[-3,0],[3,0]],[[0,3],[0,-3]]],
  fury:[[[2,4],[-3,0],[2,0],[-2,-4]]],
  mirror:[[[-4,0],[-2,3],[0,0],[-2,-3],[-4,0]],[[4,0],[2,3],[0,0],[2,-3],[4,0]]],
  bounty:[[[-3,0],[0,3],[3,0],[0,-3],[-3,0]]]
}
function orbit(f,key){
  const tint=vivid(enemyAffixes[key]?.color??0xffcf31)
  for(let i=0;i<3;i++){
    const a=TAU*i/3
    const pt=(x,y,d=1)=>[cos(a)*d+sin(a)*x*.041,y*.041,sin(a)*d-cos(a)*x*.041]
    f.ring(tint,[0,.012,0],1,.019,'y',17,4,-a+.27,TAU/3-.54)
    f.ring(tint,[0,-.046,0],.98,.013,'y',6,4,-a+.27,.51)
    const rim=[[-6,-2],[-6,2],[-3,5],[0,7],[3,5],[6,2],[6,-2],[3,-5],[0,-7],[-3,-5]]
    f.plate(black,rim.map(([x,y])=>pt(x,y)),[cos(a)*.01,0,sin(a)*.01],tint,.125)
    for(const path of marks[key]??marks.bounty)f.path(tint,path.map(([x,y])=>pt(x,y,1.031)),.022,6)
  }
}

function reticle(f,color){
  const tint=vivid(color)
  for(let i=0;i<4;i++){
    const a=PI*i/2
    f.ring(tint,[0,0,0],.6,.03,'z',10,5,a+.2,PI/2-.4)
    f.rod(ice,[cos(a)*.49,sin(a)*.49,0],[cos(a)*.73,sin(a)*.73,0],.017,.042,6)
  }
}

// The bottom of the rift is on the deck even when its owner is flying.
// Rising ribbons contract on the last beat; pose.progress is server time.
function rift(f){
  f.ring(ice,[0,0,0],.98,.024,'y',52,4)
  for(let i=0;i<6;i++){
    const a=TAU*i/6
    const at=(u,w=1,d=0)=>[w*cos(a+.72*u+d),u,w*sin(a+.72*u+d)]
    f.grid(i%2===0?pale:ice,8,1,(u,v)=>at(u,1-.36*u,.13*(1-u)*v))
    f.plate(ice,[at(0,1.15,-.085),at(0,1.15,.085),at(0,.997)],[0,.05,0],ice,0)
    for(let j=0;j<3;j++){
      const u=.13+.31*j
      f.rod(ice,at(u,1.17),at(u+.085,1.17),.031,.002,4)
    }
  }
}
const neutral={guard:0x935336,wing:0x4798c7,hound:0xa4683a,hawk:0xe65c2c}
const enamel={...neutral,bulwark:0xd7ebff,spotter:0x16c3db}
export function addInsignia(actor,role,affix,glow){
  const {kind,root,rig}=actor
  const kit=enemyRoles[role]?.family===kind?role:kind
  const color=enamel[kit]??enemyRoles[kit]?.color??0xff8844
  const coat=actor.heraldry.value
  const tint=new T.Color(color)
  if(!actor.fauna)coat.set(tint.r,tint.g,tint.b,neutral[kit] ? .45 : 1)
  glow.material.color.setHex(kit==='bulwark'?0xffaf27:color)
  let ornament,seal,sight,gate,treasure=false
  if(kind==='ray'&&!actor.fauna){
    sight=batch('Sight · '+kit,f=>reticle(f,color))
    rig.turret.add(sight)
    sight.position.z=-.34
  }
  return {
    update(p,t){
      const alive=!p.cloaked&&p.phase!=='dead'&&(p.hp??1)>0
      const stage=p.progress||0,charge=p.phase==='wind'?ease(stage):0
      if(p.bounty&&!treasure){
        treasure=true
        glow.material.color.setHex(0xffda47)
        coat.set(1,.56,.02,1.4)
      }
      if(sight){
        sight.visible=alive
        sight.scale.setScalar(1.18-.39*charge)
        sight.rotation.z=t*.78+charge*PI
      }
      if(kit==='runner')coat.w=1.17+.36*sin(t*10)+charge*.87
      const key=treasure?'bounty':kit,spec=localSpecies[key]
      if(!ornament&&spec&&(treasure||p.biome===spec[0])){
        ornament=batch('Mantle · '+key,f=>regalia(f,key),lacquer)
        rig[spec[1]].add(ornament)
      }
      if(ornament){
        ornament.visible=alive
        ornament.rotation.z=.058*sin(t*4+actor.phase*TAU)
        ornament.scale.y=1+.045*sin(t*5)+.14*charge
      }
      if(!seal&&(p.elite||treasure)){
        const glyph=treasure?'bounty':Object.hasOwn(enemyAffixes,affix)?affix:'plated'
        seal=batch('Orbit · '+glyph,f=>orbit(f,glyph))
        rig.base.add(seal)
      }
      if(seal){
        seal.visible=alive
        const waist=kind==='guard' ? 1.1 : kind==='hound' ? .35 : .16
        seal.position.y=waist+actor.c.jump+.07*sin(t*3)
        seal.rotation.set(.10*sin(t*2),t*1.36+(p.seed||0)%997*.12,.145*cos(t*1.6))
        seal.scale.setScalar((kind==='wing'||kind==='ray'?1.42:1.06)+charge*.12)
      }
      if(p.phase==='spawn'&&alive){
        if(!gate){
          gate=batch('Rift arrival',rift)
          gate.material=new T.MeshBasicMaterial({color:treasure?0xffdc43:color,vertexColors:true,
            toneMapped:false,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending})
          root.add(gate)
        }
        const y=(p.base??p.y??0)-(p.y??0)
        gate.position.y=y+.098
        gate.material.opacity=.91*(1-ease(stage,.77,1))
        gate.rotation.y=stage*4+stage**3*6
        const radius=.92+.23*pulse(stage,.14,.14)+.42*ease(stage,.78,1)
        gate.scale.set(radius,.1+(2.6-y)*pulse(stage,.61,.58),radius)
      }else if(gate){
        gate.removeFromParent();gate.material.dispose();gate=null
      }
    },
    dispose(){
      gate?.material.dispose()
      for(const mesh of [gate,seal,sight,ornament])mesh?.removeFromParent()
    }
  }
}
