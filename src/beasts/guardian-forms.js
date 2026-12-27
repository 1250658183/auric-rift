import * as T from 'three'
import {Forge,sides,ribbon,steel,bronze,gold,pale,bone,azur,fire,sun,TAU} from './forge.js'
import {ease,pulse} from './targets.js'

// These skins carry only regalia. Mounts follow the solved bones; none of the
// lens, planted limbs, hurt volumes or attack timing are driven from here.
const {sin,cos,PI}=Math
const tint=(m,hex,light=0)=>({...m,color:new T.Color(hex).toArray(),surface:[m.surface[0],m.surface[1],.14,light]})
const sandstone=tint(bone,0xc58b56),iron=tint(steel,0x352f40),coral=tint(azur,0x25566a)
const nacre=tint(pale,0xafded6),tide=tint(azur,0x80ffe8,.58),slag=tint(fire,0xfe6c37,.76)
const idle={phase:'move'},mix=(a,b,t)=>a+(b-a)*t

function facet(f,m,rim,edge,x,y,z){
  f.plate(m,edge,[x,y,z],rim,.12)
  f.plate(iron,edge.slice().reverse(),[-x*.64,-y*.64,-z*.64],rim,0)
}

function jackal(f){
  f.bone('mount')
  f.bone('tailMount')
  for(const s of sides){
    // Scored sandstone plates ride on a second set of exposed bronze ribs.
    for(let j=0;j<3;j++){
      const z=-.14+.232*j,k=1-j*.11
      f.on('mount')
      f.path(bronze,[[0,.21,z],[s*.24,.285,z+.06],[s*.34,.094,z+.107]],.042,6)
      f.path(sun,[[s*.045,.244,z],[s*.218,.315,z+.068],[s*.312,.179,z+.096]],.014,5)
      f.bone(`mane${s}:${j}`,'mount',[s*.17,.18,z])
      const p=(x,y,z)=>[s*x*k,y*k,z]
      facet(f,sandstone,gold,[p(-.09,.01,-.06),p(.17,-.11,-.012),p(.43,.11,.12),
        p(.30,.45,.287),p(.025,.27,.176)],s*.041,.105,-.028)
      f.path(pale,[p(.02,.115,-.044),p(.221,.187,.047),[...p(.326,.379,.231),.003]],.015,5)
    }
  }
  // A rising, articulated counterweight and twin sickles distinguish the
  // jackal from the normal hound even when all its flank plates are closed.
  for(let j=0;j<4;j++){
    const r=.122-j*.019
    f.bone('coil'+j,j?'coil'+(j-1):'tailMount',[0,j?0:.063,j?.28:.169])
    f.shell(j%2?bronze:iron,[[0,r*.7,r],[.065,r,r*1.12],[.208,r*.89,r],[.30,r*.63,r*.76]],8,.74,'z')
    f.ring(gold,[0,0,.203],r*.97,.015,'z',10,4)
  }
  for(const s of sides){
    f.bone('sickle'+s,'coil3',[s*.033,0,.226])
    const p=(y,z)=>[s*.035,y,z]
    facet(f,bronze,pale,[p(-.053,-.046),p(.105,.021),p(.241,.191),p(.144,.367),p(.099,.185),p(-.057,.07)],s*.074,0,0)
    f.path(pale,[p(.046,.013),p(.177,.143),[...p(.144,.335),.003]],.015,5)
  }
}

function shoal(f){
  f.bone('mount')
  f.shell(iron,[[.19,.31,.27],[.39,.44,.315],[.65,.375,.26],[.93,.11,.09],[1,.016,.017]],12,.85,'z')
  for(let i=0;i<4;i++)f.ring(i%2?nacre:tide,[0,0,.42+i*.112],.38-i*.056,.018,'z',16,4)
  for(const s of sides){
    f.bone('valve'+s,'mount',[s*.135,.117,.27])
    const shell=(u,v)=>[s*(.017+.9*u),.117+.28*sin(PI*u)*(1-.47*v)-.112*v+.12*u*u,
      .54*v+(.42+.037*cos(v*PI*6))*u*u]
    f.grid(coral,9,10,(u,v)=>shell(u*.94,v))
    f.grid(nacre,2,10,(u,v)=>shell(.94+.06*u,v))
    for(const v of [.08,.33,.59,.88]){
      f.path(nacre,Array.from({length:6},(_,i)=>{
        const p=shell(i*.19,v);p[1]+=.017;return p
      }),.017,5)
    }
    f.bone('mantle'+s,'mount',[s*.28,-.034,.30])
    const wing=(u,v)=>[s*.86*u,.14*u*u+.112*sin(PI*u)-.096*v,.386*u*u+v*(.32+.17*sin(PI*u))]
    f.grid(iron,8,2,(u,v)=>wing(u,v*.17))
    f.grid(coral,8,4,(u,v)=>wing(u,.17+.76*v))
    f.grid(tide,8,1,(u,v)=>wing(u,.93+.07*v))
    f.bone('elbow'+s,'mantle'+s,[s*.85,.14,.387])
    f.orb(bronze,[0,0,.11],[.15,.077,.219],8,5)
    // Split paddle tips can fan separately, leaving slots against the sky.
    for(let j=0;j<3;j++){
      f.bone(`lobe${s}:${j}`,'elbow'+s,[-s*.075*j,-.047*j,.104*j])
      const ray=(u,v)=>[s*(.7-.095*j)*u,.044*sin(u*PI)+(.19-.051*j)*u*u-.031*v*(1-u),
        (.23+.22*j)*u*u+(.115+.17*sin(PI*u))*(1-u)*v]
      f.grid(j===1?iron:coral,8,3,(u,v)=>ray(u,.12+.88*v))
      f.grid(j===1?tide:nacre,8,1,(u,v)=>ray(u,.12*v))
    }
    ribbon(f,'tassel'+s+':','mount',[s*.26,-.142,.63],s<0?.72:.84,.086,3,coral)
  }
}

function furnace(f){
  f.bone('mount')
  for(const s of sides){
    f.on('mount')
    f.rod(iron,[s*.174,.052,.13],[s*.27,.113,.455],.104,.119,6)
    f.bone('yoke'+s,'mount',[s*.229,.108,.435])
    // Squared anvil shoulders, with a finned face under each breakaway shutter.
    f.shell(iron,[[s*-.11,.09,.126],[0,.191,.198],[s*.34,.219,.213],[s*.539,.143,.161],[s*.572,.012,.014]],8,.37,'x')
    f.shell(bronze,[[s*.38,.221,.22],[s*.42,.221,.224],[s*.455,.201,.201]],8,.37,'x')
    for(let j=0;j<4;j++){
      const y=.12-.073*j
      f.rod(steel,[s*.077,y,-.204],[s*.406,y,-.203],.037,.036,4)
      f.rod(slag,[s*.104,y-.025,-.229],[s*.36,y-.025,-.227],.011,.012,4)
    }
    f.bone('shutter'+s,'yoke'+s,[s*.062,.005,-.233])
    const p=(x,y,z=0)=>[s*x,y,z]
    facet(f,iron,bronze,[p(-.037,-.16),p(.335,-.16),p(.426,-.079),p(.426,.091),p(.32,.184),p(-.045,.167)],0,.023,-.075)
    f.path(gold,[p(.063,.126,-.061),p(.283,.127,-.068),p(.368,.055,-.048)],.018,4)
    f.path(bronze,[p(.297,.112,-.049),p(.205,.012,-.077),p(.252,-.12,-.051)],.014,4)
    f.bone('stack'+s,'yoke'+s,[s*.245,.084,.082])
    const cap=s<0?.58:.42
    // The piston remains seated in the anvil when the chimney telescopes.
    f.rod(steel,[0,-.45,0],[0,.095,0],.073,.079,6)
    f.ring(bronze,[0,-.09,0],.078,.017,'y',10,4)
    f.shell(iron,[[0,.122,.124],[.115,.13,.116],[cap-.102,.105,.102],[cap-.073,.152,.143],[cap,.145,.136]],8,.38)
    f.shell(bronze,[[cap-.055,.15,.143],[cap,.151,.144],[cap,.103,.102],[cap-.082,.103,.102]],8,.4)
    for(const k of sides){
      f.rod(gold,[k*.097,.087,-.104],[k*.09,cap-.086,-.109],.017,.015,4)
      f.rod(slag,[k*.046,.144,-.115],[k*.047,cap-.12,-.112],.017,.009,4)
    }
  }
}

const load=(p,u)=>p.phase==='wind'?ease(u,.05,.96):p.phase==='strike'?1-ease(u,.2,1):0
function jackalMotion(r){
  const mane=sides.map(s=>[0,1,2].map(j=>r[`mane${s}:${j}`]))
  const coil=[r.coil0,r.coil1,r.coil2,r.coil3],sickles=[r['sickle-1'],r.sickle1]
  return (p,u,t,open,flare,snap,gait)=>{
    const l=load(p,u),leap=p.action==='leap',dive=leap&&p.phase==='strike'?pulse(u,.36,.4):0
    for(let i=0;i<2;i++){
      const s=sides[i]
      for(let j=0;j<3;j++){
        const plate=mane[i][j],lag=sin(t*4.1-j*.81+s*.32)
        plate.position.x=s*(.17+open*(.084+.018*j)+.047*snap)
        plate.rotation.set(.035*lag+.25*l*(leap?1:-.4)+.47*dive-.23*flare*j,
          s*(-.12*open-.27*flare-.11*snap),s*(.05+.57*open-.88*flare-.31*dive))
        plate.scale.setScalar(1-flare*(.14+.13*(j===1)))
      }
      sickles[i].rotation.set(-.21*open-.18*l,s*(.12+.63*flare),s*(.08+.45*flare+.24*snap))
    }
    for(let j=0;j<4;j++)coil[j].rotation.set(-.48-.12*open+.43*dive+(j===0?-.38:.24)*flare+.06*cos(t*5.17-j*.69),
      (.09+.12*gait)*sin(t*4.2-j*.73),0)
  }
}
function shoalMotion(r){
  const valves=sides.map(s=>r['valve'+s]),mantles=sides.map(s=>r['mantle'+s]),elbows=sides.map(s=>r['elbow'+s])
  const lobes=sides.map(s=>[0,1,2].map(j=>r[`lobe${s}:${j}`]))
  const tassels=sides.map(s=>[0,1,2].map(j=>r[`tassel${s}:${j}`]))
  return (p,u,t,open,flare,snap)=>{
    const l=load(p,u),current=p.action==='storm'?-l:p.action==='fissure'?-.6*l:l
    // The volley and the tidal sweep use different fin strokes, but not a
    // second charge clock. Recovery relaxes back toward the swimming pose.
    for(let i=0;i<2;i++){
      const s=sides[i],swim=sin(t*4.1+s*.49)
      valves[i].position.x=s*(.135+.154*open+.045*snap)
      valves[i].rotation.set(-.06+.18*flare,-s*(.18+.51*open+.23*flare),s*(.12+.88*open-.29*flare+.13*l))
      mantles[i].rotation.set(.06*swim+.22*current,-s*(.21-.12*open+.19*flare),s*(.04+.17*swim-.19*flare+.25*current))
      elbows[i].rotation.set(0,-s*(.1+.27*open-.29*flare),s*(.14*sin(t*4.1-1.3)-.19*current))
      for(let j=0;j<3;j++){
        lobes[i][j].rotation.set(.04*j,-s*(.08*j+flare*.27*j),s*(.08*sin(t*4.1-j)+(.23-.19*j)*flare))
        tassels[i][j].rotation.set((j?0:-.72)+.23*sin(t*3.87-.9*j)+l*.12,s*.07,s*(.11+flare*.15))
      }
    }
  }
}
function furnaceMotion(r){
  const yokes=sides.map(s=>r['yoke'+s]),doors=sides.map(s=>r['shutter'+s]),stacks=sides.map(s=>r['stack'+s])
  return (p,u,t,open,flare,snap)=>{
    const l=load(p,u),rush=p.action==='rush'?l:0
    const ratchet=p.action==='wheel'&&p.phase==='strike'?sin(u*TAU*2):0
    for(let i=0;i<2;i++){
      const s=sides[i]
      yokes[i].position.x=s*(.229+.083*open-.061*flare)
      yokes[i].rotation.set(.26*rush-.14*flare,-s*(.22*open+.25*rush),s*(.02+.24*open+.21*flare))
      doors[i].position.y=.005+.15*open-.23*flare
      doors[i].position.x=s*(.062+.132*open+.047*snap)
      doors[i].rotation.set(-.14*l-.72*flare,-s*(.17+.97*open+.11*ratchet),s*(.05+.35*open-.64*flare))
      stacks[i].position.y=.084+.11*open+.36*flare+open*(.023*sin(t*5.6+s)+.056*ratchet)
      stacks[i].rotation.z=s*(.09*open-.2*flare)
    }
  }
}

// Shards are a single small, depth-tested batch. They fly sideways and aft
// from the armour rather than projecting an effect through the aiming lens.
function shards(mount,color,wide,back){
  const count=14,position=new T.BufferAttribute(new Float32Array(count*9),3).setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry().setAttribute('position',position)
  const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Armour splinters';mesh.visible=false;mesh.frustumCulled=false
  mount.add(mesh)
  return {
    update(age,stage){
      mesh.visible=age>=0&&age<.65
      if(!mesh.visible)return
      const u=age/.65,a=position.array
      material.opacity=.82*(1-ease(u,.38,1))
      for(let i=0;i<count;i++){
        const s=i%2?1:-1,k=i*9,j=(i*.618)%1
        const x=s*(wide+.205*j+u*(.21+j*.65)),y=.16+.19*j+(.68+.34*j)*u-.79*u*u
        const z=back+.094*i+.44*u,spin=i+u*10*s,scale=(.035+.047*j)*(1-.62*u)*(stage===3?1.18:1)
        const dx=cos(spin)*scale,dy=sin(spin)*scale
        a[k]=x-dx;a[k+1]=y-dy;a[k+2]=z
        a[k+3]=x+dy;a[k+4]=y-dx;a[k+5]=z+scale*.7
        a[k+6]=x+dx*1.7;a[k+7]=y+dy*1.7;a[k+8]=z+scale*.2
      }
      position.needsUpdate=true
    },
    dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}
  }
}

const forms=[
  {build:jackal,motion:jackalMotion,bone:'back',name:'Dune Jackal · scorpion mail',r:2.8,color:0xffd69b,wide:.38,back:.08},
  {build:shoal,motion:shoalMotion,bone:'thorax',name:'Sea Queen · split mantle',r:3.2,color:0xb5fff0,wide:.6,back:.32},
  {build:furnace,motion:furnaceMotion,bone:'chest',name:'Forge King · anvil yoke',r:2.6,color:0xffa86b,wide:.46,back:.44,damping:.62}
]
const upright=new T.Quaternion()
const copy=(out,bone)=>{
  out.position.copy(bone.position);out.quaternion.copy(bone.quaternion);out.scale.copy(bone.scale)
}
// The room advances at these same thresholds but can defer while channeling.
// A supplied authoritative stage takes priority over this presentation fallback.
const hpStage=hp=>hp<.34?3:hp<.7?2:1
const progress=p=>Number.isFinite(p)?Math.min(1,Math.max(0,p)):0

export function createGuardianForm(actor,aspect){
  const spec=forms[aspect]
  if(!spec)return null
  const builder=new Forge()
  spec.build(builder)
  const layer=builder.finish(spec.name,spec.r,actor.phaseUniform.value.z)()
  const {rig,root,mesh}=layer,source=actor.rig[spec.bone]
  root.name=spec.name
  // Keep the stock creature's shadow budget. Armour still writes depth and
  // receives shadows; the transition flakes never write into scene depth.
  mesh.castShadow=false
  actor.rig.base.add(root)
  const animate=spec.motion(rig),burst=shards(rig.mount,spec.color,spec.wide,spec.back)
  let stage,age=1,open=0,flare=0,fromOpen=0,fromFlare=0,cracking=false
  const sync=()=>{
    copy(rig.mount,source)
    // The forge yoke rides on a collar; its shutters must not follow the full
    // sword wind-up across the side view of the independently solved mask.
    if(spec.damping)rig.mount.quaternion.slerp(upright,spec.damping)
    if(rig.tailMount)copy(rig.tailMount,actor.rig.rump)
    layer.uniform.value.copy(actor.uniform.value)
    layer.phaseUniform.value.copy(actor.phaseUniform.value)
  }
  sync();animate(idle,0,0,0,0,0,0)
  let disposed=false
  return {
    update(pose,dt){
      if(disposed)return
      sync()
      if(pose.phase==='dead'){
        burst.update(-1,stage)
        return // Freeze the broken plates while the authoritative rig collapses.
      }
      const hinted=Number.isInteger(pose.stage)&&pose.stage>=1&&pose.stage<=3
      const hp=Number.isFinite(pose.hp)?pose.hp:1
      const next=hinted?pose.stage:hpStage(hp)
      if(stage===undefined){ // Late join: show the sampled form, don't replay the break.
        stage=next;open=fromOpen=+(next>1);flare=fromFlare=+(next>2)
      }else if(next!==stage&&(hinted||next>stage)){
        cracking=next>stage;stage=next;age=0;fromOpen=open;fromFlare=flare
      }
      age=Math.min(1,age+(Number.isFinite(dt)?Math.max(0,Math.min(dt,.12)):0))
      open=mix(fromOpen,+(stage>1),ease(age,.015,.54))
      flare=mix(fromFlare,+(stage>2),ease(age,fromOpen<.5?.16:.045,.81))
      const snap=cracking?pulse(age,.126,.126):0
      animate(pose,progress(pose.progress),actor.time,open,flare,snap,actor.gait)
      burst.update(cracking?age:-1,stage)
    },
    dispose(){
      if(disposed)return
      disposed=true;burst.dispose();layer.dispose();mesh.geometry.dispose()
    }
  }
}
