import * as T from 'three'
import {Forge,m,node,vec,side,vertical,half,pi,tau,mix,clamp,smooth,swing} from './forge.js'
import {armor,silk,helmet} from './helmets.js'
import {feather,tracks} from './weapons.js'

const {ink,black,gasket,steel,iron,silver,ceramic,brass,gold,edge,bronze,leather}=m
const sides=[-1,1],zAxis=vec(0,0,1),front=vec(0,0,-1)
const brocade=silk.map(c=>({...c,pattern:-2}))

function sunburst(b,x,y,z,r,width=.94,rot=[0,pi,0]){
  b.at([x,y,z],rot,()=>{
    b.arc(gold,0,0,0,r,r*.88,.005,.09,pi-.18,15)
    b.arc(brass,0,0,0,r*.84,.001,.005,0,pi,14)
    b.arc(edge,0,0,.003,r*.74,.001,.002,0,pi,10)
    for(let j=0;j<9;j++){
      const a=.24+j*.329
      b.fin(gold,[[Math.cos(a-.047)*r,r*Math.sin(a-.047)],[Math.cos(a+.047)*r,r*Math.sin(a+.047)],[Math.cos(a)*r*(1+width),Math.sin(a)*r*(1+width)]],0,.003)
    }
  })
}
function collar(b,h){
  const c=silk[h]
  b.at([0,0,0],vertical,()=>b.profile(c,[[.46,.318,.332],[.501,.468,.423],[.574,.422,.413],[.626,.305,.287],[.655,.225,.211]],0,true,18))
  for(let band=0;band<3;band++){
    const ribbon=(u,t,lift=0)=>{
      const a=u*tau,dx=Math.sin(a),dz=-Math.cos(a)
      const f=.31+.65*Math.sin(t*pi)
      const r=.244-band*.021+.017*Math.sin(5*a+band*3)+.022*f+lift
      return [dx*r,.498+band*.042+.081*t+.045*dx*(band%2?1:-1)+.042*dz+.017*Math.cos(3*a+band),dz*r-.013,u,t,.4+.72*f]
    }
    b.surface(c,28,5,(u,v)=>ribbon(u,v))
    if(!band||h===2)b.surface(gold,28,1,(u,v)=>ribbon(u,.18+v*.035,.002))
  }
  b.block(brass,-.15,.52,-.202,.069,.068,.044,.22,[.29,.58,-.64])
  b.block(ink,-.15,.521,-.211,.051,.052,.052,.21,[.29,.58,-.64])
  b.block(m.lines[h],-.153,.521,-.221,.026,.027,.051,.13,[.29,.58,-.64])
}
function torso(h){
  const b=new Forge(),c=armor[h],heavy=h===1
  b.at([0,0,0],vertical,()=>{
    b.profile(ink,[[-.107,.266,.202],[.026,.334,.244],[.116,.287,.193],[.298,.328,.237],[.452,.441,.263],[.539,.318,.226],[.64,.161,.176]],2)
    for(let j=0;j<3;j++){
      const z=.086+j*.056,w=.291+.022*j
      b.profile(j===2?steel:c,[[z,w,.219],[z+.031,w+.012,.243],[z+.081,w-.029,.191]],2)
      b.profile(brass,[[z,w+.005,.223],[z+.012,w+.009,.236]],1,false)
    }
    b.profile(leather,[[-.019,.369,.29],[.059,.372,.297]],1)
    b.profile(c,[[.253,.281,.223],[.289,.331,.279],[.391,.448,.345],[.46,.478,.328],[.514,.328,.274]],2)
    b.profile(brass,[[.252,.284,.226],[.266,.304,.252]],1,false)
    b.profile(black,[[.565,.157,.167],[.721,.177,.161]],0,true,12)
  })
  for(const s of sides){
    b.block(iron,s*.094,.316,-.128,.191,.096,.047,.24,[.26,-.18*s,.324*s])
    b.block(brass,s*.092,.322,-.149,.194,.034,.019,.18,[.26,-.18*s,.34*s])
    b.block(c,s*.102,.399,-.139,.206,.126,.085,.23,[.06,-.19*s,s*.22],2)
    b.block(gold,s*.127,.35,-.171,.136,.009,.016,.13,[.12,-.21*s,s*.24])
    b.block(leather,s*.149,.021,-.114,.079,.106,.089,.16,[0,-s*.61,0])
    b.block(brass,s*.155,.041,-.136,.072,.023,.074,.14,[0,-s*.61,0])
    b.block(ink,s*.185,-.017,.054,.081,.139,.094,.26,[.17,0,.12*s])
    b.block(silk[h],s*.183,.013,.056,.103,.077,.099,.23)
    b.block(gold,s*.182,.026,.063,.108,.014,.102,.16)
    b.block(c,s*.137,.307,.148,.097,.201,.123,.18,[-.16,-.08*s,-s*.084])
    b.block(ink,s*.138,.297,.204,.065,.174,.051,.2)
    for(let j=0;j<3;j++)b.block(j===1?m.lines[h]:gold,s*.139,.264+j*.029,.23,.048,.014,.007,.21)
    if(heavy){
      b.block(black,s*.204,.261,.044,.09,.203,.172,.32,[.02,-s*.14,-s*.24])
      b.block(c,s*.207,.264,.041,.093,.064,.186,.14,[.02,-s*.14,-s*.24])
    }
    // Asymmetric edge-panel badges radiate from a central protected core.
    b.block(brass,s*.132,.441,-.169,.143,.014,.018,.18,[0,-s*.19,s*.44])
    b.at([s*.157,.031,-.16],[0,-s*.51,0],()=>{
      b.block(ink,0,0,0,.081,.091,.026,.19)
      b.block(steel,0,-.004,-.009,.064,.082,.024,.16)
      b.block(black,0,-.002,-.017,.049,.071,.019,.16)
      b.block(brass,0,.016,-.026,.044,.012,.009,.17)
    })
    b.link(bronze,[s*.128,.301,.206],[s*.17,.461,.167],.021,.018,7)
    b.link(gold,[s*.128,.301,.211],[s*.17,.461,.179],.017,.015,7)
    for(let j=0;j<3;j++){
      b.block(black,s*.121,.121+j*.064,.111,.061,.034,.058,.21,[0,s*.39,0])
      b.block(brass,s*.126,.121+j*.064,.119,.053,.013,.059,.11,[0,s*.39,0])
    }
  }
  b.block(black,0,.312,.156,.232,.337,.116,.16)
  b.block(steel,0,.318,.199,.197,.306,.106,.27)
  b.block(gold,0,.343,.253,.177,.17,.011,.19,[0,0,pi*.25])
  b.block(ink,0,.343,.26,.167,.162,.009,.18,[0,0,pi*.25])
  b.surface(m.patina,5,5,(u,v)=>[(u-v)*.097,.343+(u+v-1)*.097,.265,u,v])
  feather(b,0,.362,.267,.083,[0,0,0],edge)
  b.block(m.lines[h],0,.294,.267,.042,.042,.007,.16,[0,0,pi*.25])
  b.block(gold,0,.018,-.148,.123,.085,.04,.19)
  b.block(ink,0,.018,-.165,.094,.064,.025,.13)
  b.block(m.lines[h],0,.018,-.179,.029,.029,.01,.14,[0,0,pi*.25])
  b.surface(brocade[h],7,10,(u,v)=>{
    const s=u*2-1
    const x=(.082+.074*v)*s+.089*v+.027*Math.sin(v*4)
    return [x,.027-(.34+.089*Math.sin(u*pi))*v,-.156-.119*v+.042*v*v+.021*Math.sin(u*9+v*4),u,v,.76+.29*Math.cos(u*7+v*.75)]
  })
  sunburst(b,0,.347,-.195,.068,1)
  collar(b,h)
  return b.mesh('chest')
}
function shoulder(s,h){
  const b=new Forge(),c=armor[h],heavy=h===1,shade=h===2?silk[2]:c
  b.at([0,0,0],vertical,()=>{
    for(let j=0;j<3;j++){
      const y=.008-j*.052,w=.243-j*.019
      b.profile(j===0?shade:c,[[y,w,.259],[y+.044,w-.009,.236],[y+.116,w*.48,.144],[y+.119,.024,.035]],1)
      b.profile(j===0?gold:brass,[[y-.009,w+.005,.263],[y+.009,w+.003,.264]],1,false)
    }
  })
  b.block(ink,.098*s,-.005,0,.04,.126,.155,.17,[0,0,-s*.24])
  b.block(gold,.113*s,.012,-.005,.031,.108,.111,.18,[0,s*.32,-s*.18])
  b.block(c,.124*s,.022,-.004,.024,.089,.094,.21,[0,s*.32,-s*.18])
  sunburst(b,0,.007,-.133,.032,.79,[.16,pi,0])
  if(heavy)for(let j=0;j<3;j++){
    b.block(brass,-.044*s,.012-j*.045,-.119,.056,.012,.025,.24)
    b.block(steel,.076*s,.083-j*.064,.044,.126,.079,.116,.23,[.14,s*.11,s*.48])
  }
  const mesh=b.mesh('shoulder')
  mesh.scale.setScalar(heavy?1.28:h===2?.84:.96)
  return mesh
}
function trail(s,h){
  const b=new Forge()
  const long=s>0,wide=h===2?.173:long?.104:.072
  const len=h===2?.965:long?.793:.581
  const path=(u,v,lift=0)=>{
    const a=(u-.5)*2
    const edge=1+.162*Math.sin(4*v+.32*s)
    return [s*(.071*v+.093*Math.sin(v*5.2+.2*s)+a*wide*edge),-len*v+.067*Math.sin(v*6.8)*v-.054*Math.abs(a)*v**6,
      lift+.463*v+.083*Math.sin(6*v)*v+.031*Math.cos(u*6.75+v*4.3),u,v,.73+.19*Math.sin(u*5+v*4.3)]
  }
  b.surface(brocade[h],8,16,(u,v)=>path(u,v))
  const g=b.mesh('scarf')
  // Curved folds travel down the cloth as the player runs. Vertex morphs
  // keep the surface and the shadow pass in the same position.
  const geom=g.geometry
  geom.morphTargetsRelative=true
  geom.morphAttributes.position=[0,half].map(phase=>{
    const d=[]
    for(let j=0;j<=16;j++)for(let i=0;i<=8;i++){
      const u=i/8,v=j/16,t=v*5.5+u*.83+phase
      d.push(.093*Math.sin(t)*v*v,.111*Math.sin(t+.46)*v,.08*Math.cos(t+.46)*v)
    }
    return new T.Float32BufferAttribute(d,3)
  })
  geom.computeBoundingSphere()
  g.updateMorphTargets()
  g.position.set(s*.129,.544,.163)
  return g
}
function armoredLimb(h,s,upper,leg){
  const b=new Forge(),c=armor[h],length=leg?.456:.327
  const r=(leg?.087:.067)*(upper?1.08:.92)*(h===1?1.11:1)
  b.profile(gasket,[[-.036,r,r],[0,r*1.73,r*1.84],[length*.36,2*r,2*r],[length*.88,1.54*r,1.54*r],[length+.025,1.32*r,1.24*r]],0,true,10)
  const shade=upper&&!leg?steel:c
  if(!upper)b.profile(ink,[[.042,r*1.84,r*1.93],[.123,r*2.36,r*2.15],[length-.026,r*1.59,r*1.64]],1)
  b.profile(shade,[[.031,r*1.3,r*1.04,0,-r*.46],[.091,r*2.13,r*1.69,0,-r*.32],[length*.64,r*1.95,r*1.56,0,-r*.28],[length-.054,r*1.38,r*.98,0,-r*.39]],1)
  for(const z of [.084,length-.072]){
    b.tube(upper?brass:gold,0,0,z,r*(z>.14?1.031:1.17),.016,10)
  }
  b.block(black,0,-r*1.063,length*.416,r*.64,r*.21,length*.43,.13,[.069,0,0])
  b.block(upper?brass:m.lines[h],0,-r*1.164,length*.43,r*.27,.009,length*.333,.18,[.071,0,0])
  if(leg&&!upper){
    b.block(brass,0,-r*.87,.024,r*1.52,.061,r*1.57,.25,[-.24,0,0])
    b.block(c,0,-r*.94,.021,r*1.44,.067,r*1.46,.23,[-.24,0,0])
    b.block(black,0,-r*1.41,.026,.084,.009,.036,.14,[-.24,0,0])
    b.block(gold,0,-r*1.47,.026,.058,.007,.011,.15,[-.24,0,0])
    b.block(steel,0,r*.92,.192,r*1.41,.043,.201,.19)
    b.block(ink,0,r*1.16,.199,r*.92,.025,.182,.17)
    for(let j=0;j<3;j++)b.block(j===0?gold:iron,0,r*1.34,.145+.041*j,r*.68,.012,.019,.16,[0,.21*s,0])
  }
  if(leg){
    const x=s*r*.81
    b.block(ink,x,-r*.21,.176,.033,r*1.19,length*.546,.24,[0,.063*s,0])
    b.block(c,x*1.064,-r*.208,.182,.036,r*.91,length*.51,.14,[0,.063*s,0])
    b.block(gold,x*1.213,-r*.21,.209,.01,r*.812,.013,.16,[.31,0,0])
    b.block(brass,x*1.22,-r*.21,.229,.01,r*.73,.008,.14,[.31,0,0])
    for(const sign of sides){
      b.link(brass,[sign*r*.59,-r*1.05,.108],[sign*r*.58,-r*.901,.249],.004,.0028,6)
    }
    if(upper){
      b.block(leather,0,r*.49,.304,r*1.97,r*1.06,.064,.29)
      b.block(brass,0,r*.962,.312,r*1.01,.023,.016,.15)
    }
  }
  if(!upper){
    b.tube(steel,0,0,0,r*.813,r*1.8,10,side)
    b.tube(brass,r*.93*s,0,0,r*.59,.021,10,side)
  }
  return b.mesh(leg?upper?'thigh':'shin':upper?'arm':'forearm')
}
function boot(h){
  const b=new Forge()
  b.block(gasket,0,-.053,-.04,.156,.059,.294,.23)
  b.profile(steel,[[-.198,.098,.038,0,-.024],[-.153,.152,.086,0,-.011],[-.069,.143,.091,0,-.008],[.04,.131,.117,0,.017],[.097,.142,.078]],2)
  b.block(armor[h],0,.003,-.138,.16,.057,.126,.24,[0,0,0],2)
  b.block(gold,0,.012,-.084,.151,.034,.022,.21)
  b.block(ink,0,.027,.039,.151,.114,.107,.21)
  b.block(brass,0,-.041,-.047,.153,.012,.281,.1)
  b.block(steel,0,.018,-.049,.148,.053,.055,.21,[.17,0,0])
  b.block(black,0,.039,-.044,.09,.033,.057,.19)
  b.block(gold,0,.043,-.046,.071,.029,.017,.13)
  for(let i=0;i<4;i++)b.block(black,0,-.059,-.157+.069*i,.161,.024,.025,.22)
  return b.mesh('boot')
}
function compactGun(i){
  const b=new Forge(),c=i===0?ceramic:i===1?armor[1]:armor[2],light=m.lines[i]
  const z=tracks[i].muzzle*.77
  b.block(ink,0,0,-.14,.111,.121,.482,.19)
  b.block(c,0,.006,-.081,.118,.091,.282,.21)
  b.block(steel,0,-.081,-.154,.084,.154,.087,.16)
  b.block(black,0,-.067,.018,.067,.125,.053,.16)
  b.block(c,0,-.013,.155,.092,.114,.21,.23,[-.106,0,0])
  b.block(steel,0,.026,-.386,.109,.084,.232,.2)
  b.block(gold,0,.037,-.369,.114,.044,.074,.16)
  for(const s of sides){
    b.block(ink,s*.058,.008,-.077,.015,.061,.204,.13)
    b.block(light,s*.065,.014,-.077,.009,.009,.172,.18)
    b.block(gold,s*.063,-.006,-.079,.007,.006,.116,.16)
    b.block(black,s*.052,.033,-.429,.023,.069,.121,.2)
    b.block(c,s*.061,.039,-.436,.021,.052,.105,.18)
    b.block(light,s*.071,.043,-.438,.006,.009,.083,.09)
    b.tube(gold,s*.067,.009,-.179,.025,.009,10,side)
    b.tube(ink,s*.075,.009,-.179,.018,.01,10,side)
    b.tube(light,s*.081,.009,-.179,.01,.003,8,side)
  }
  for(const x of i===1?[-.042,.042]:[0]){
    b.tube(steel,x,.017,(z-.41)/2,.04,-z-.41,10)
    b.tube(c,x,.017,z+.116,.043,.114,10)
    b.tube(black,x,.017,z+.035,.048,.072,10)
    b.tube(gold,x,.017,z+.03,.049,.022,10)
    b.tube(light,x,.017,z+.055,.049,.008,10)
    b.tube(black,x,.017,z,.034,.015,10)
  }
  if(i===0)b.ring(brass,0,.089,-.031,.046,.032,.038,14)
  if(i===1)for(let j=0;j<4;j++){
    b.tube(m.red,-.065,.047,-.154+.044*j,.02,.063,8,vertical)
    b.tube(gold,-.065,.074,-.154+.044*j,.021,.015,8,vertical)
  }
  if(i===2){
    b.block(black,0,.083,-.097,.083,.073,.171)
    b.tube(steel,0,.126,-.098,.069,.257,12)
    b.tube(gold,0,.126,-.216,.076,.024,12)
    b.tube(ink,0,.126,-.231,.057,.013,12)
  }
  return b.mesh('sidearm'+i)
}
function hand(){
  const b=new Forge()
  b.block(ink,0,0,0,.098,.099,.134,.32)
  for(let j=0;j<4;j++)b.block(steel,-.029,.015,-.049+j*.032,.067,.084,.028,.29)
  b.block(brass,-.033,.035,.006,.066,.045,.043,.21,[.35,.17,.3])
  return b.mesh('glove')
}

const cache=new Map()
function template(h){
  const root=node('ally'+h),body=node('spine',root)
  const chest=torso(h),head=helmet(h),gun=node('grip',body)
  head.position.set(0,.767,-.019)
  body.add(chest,head)
  for(let i=0;i<3;i++)gun.add(compactGun(i))
  for(const s of sides){
    const pack=node('half'+s,body),feet=node('leg'+s,root)
    pack.add(trail(s,h),shoulder(s,h),armoredLimb(h,s,true,false),armoredLimb(h,s,false,false),hand())
    feet.add(armoredLimb(h,s,true,true),armoredLimb(h,s,false,true),boot(h))
  }
  root.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  return root
}
const axis=vec(),elbow=vec(),bend=vec(),aim=vec()
function segment(mesh,a,b,l){
  mesh.position.copy(a);aim.subVectors(b,a)
  mesh.scale.z=aim.length()/l
  mesh.quaternion.setFromUnitVectors(zAxis,aim.normalize())
}
function ik(upper,lower,start,end,pole,len){
  axis.subVectors(end,start)
  const d=axis.length()
  axis.normalize()
  bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize()
  elbow.copy(start).lerp(end,.5).addScaledVector(bend,Math.sqrt(Math.max(.0001,len*len-d*d*.25)))
  segment(upper,start,elbow,len)
  segment(lower,elbow,end,len)
}

export function createAlly(hero=0){
  if(!cache.has(hero))cache.set(hero,template(hero))
  const root=cache.get(hero).clone()
  const body=root.getObjectByName('spine'),head=root.getObjectByName('helmet'),gun=root.getObjectByName('grip')
  const limbs=sides.map(s=>{
    const [scarf,guard,arm,fore,glove]=body.getObjectByName('half'+s).children
    const [thigh,shin,shoe]=root.getObjectByName('leg'+s).children
    return {s,scarf,guard,arm,fore,glove,thigh,shin,shoe}
  })
  const start=vec(),end=vec(),pole=vec(),barrel=vec(),reverse=new T.Quaternion()
  const heavy=hero===1,lean=hero===2
  body.scale.set(heavy?1.14:lean?.92:1,heavy?1.042:1,heavy?1.066:1)
  let down=0,last,impulse=0
  function update(p,dt,time){
    const i=p.gun||0,move=clamp(p.move||0),stride=(p.stride||0)*1.99
    const r=clamp(p.reload||0),ads=clamp(p.ads||0),land=clamp(p.land||0),dash=clamp(p.dash||0)
    down+=((p.down?1:0)-down)*(1-Math.exp(-dt*15))
    const pitch=clamp(p.pitch||0,-1.15,1.25)*(1-down),load=swing(0,.21,.7,1,r),handOff=swing(.085,.25,.72,.9,r)
    const flight=clamp(p.flight||0)*(1-down),rise=clamp((p.vy||0)/32,-1,1)
    const forward=p.forward||0,lateral=clamp(p.strafe||0,-1,1)
    const step=Math.sin(stride)*move*(1-down)*(1-flight)
    if(last!==undefined&&p.fire!==last)impulse=1
    last=p.fire;impulse=Math.max(0,impulse-dt*7.5)
    const crouch=(.089*move+.091*land+.13*dash)*(1-down)
    body.position.set(.019*step,.954+.047*Math.abs(step)-crouch+.004*Math.cos(time*2.6)-.457*down,.035*down)
    body.rotation.set(.26*pitch-.062-.12*move-.34*down-.13*dash,.158+.079*step,-.04*step-.13*down,'YXZ')
    body.rotation.x+=flight*(rise*.16-.16*forward)
    body.rotation.z-=flight*lateral*.21
    body.position.y+=.095*flight
    head.rotation.set(.625*pitch-.17*load-.23*down+.026*impulse,-body.rotation.y-.05*ads,-.049*ads-.014*Math.sin(time*1.6))
    gun.position.set(.117-.062*ads,.416+.06*ads-.047*load+.081*pitch,-.225-.031*ads+.048*impulse)
    // Convert the aim direction to local space before solving the wrists.
    // In particular, heavy armour scales the torso independently on each axis.
    const incline=pitch+.064*impulse+.262*load-.713*down-.43*(p.swap||0)
    barrel.set(-.017-.19*load,Math.sin(incline),-Math.cos(incline))
    barrel.applyQuaternion(reverse.copy(body.quaternion).invert()).divide(body.scale).normalize()
    gun.quaternion.setFromUnitVectors(front,barrel)
    gun.rotateZ(-.031-.762*load)
    for(let n=0;n<3;n++)gun.children[n].visible=n===i
    for(const {s,scarf,guard,arm,fore,glove,thigh,shin,shoe} of limbs){
      scarf.rotation.set(-.15-.3*move-.12*dash+.063*Math.sin(time*4+s)-down*.49,.127*s+.113*Math.sin(time*3+s),.065*Math.sin(time*2.37+s))
      scarf.rotation.x+=flight*(-.38+.55*rise)
      scarf.rotation.y-=.56*flight*lateral
      const swish=.44+.34*move+.18*dash+.18*flight
      scarf.morphTargetInfluences[0]=swish*Math.cos(time*3.5+s)
      scarf.morphTargetInfluences[1]=swish*Math.sin(time*3.5+s)
      start.set(s*.247,.455,.009)
      guard.position.copy(start);guard.rotation.z=s*(.094+pitch*.071)
      end.set(s<0?-.025:.017,s<0?-.041:-.053,s<0?-.314:.017)
      if(s<0){end.z+=.148*handOff;end.y-=handOff*(.114+.112*swing(.23,.46,.54,.71,r))}
      end.applyQuaternion(gun.quaternion).add(gun.position)
      pole.set(s*.51,-1,.013)
      ik(arm,fore,start,end,pole,.327)
      glove.position.copy(end);glove.quaternion.copy(gun.quaternion)
      const flow=s*step,foot=move*Math.max(0,-s*Math.cos(stride))
      start.set(s*.125,body.position.y-.017,body.position.z)
      end.set(s*(heavy?.19:.17)+.016*step-.108*flow*lateral,.083+foot*.186*(1-down),s*.087+flow*(.366-.199*Math.abs(lateral))+.018)
      if(p.air){end.z-=s*.116;end.y+=s>0?.22:.14}
      if(flight){
        const drift=.29*(1-.42*rise)+.14*s
        end.z=mix(end.z,drift*forward+.045*Math.sin(time*5+s),flight)
        end.x=mix(end.x,s*.163-lateral*drift*.8,flight)
        end.y=mix(end.y,.285+.074*s+.056*Math.sin(time*6+s)-.045*rise,flight)
      }
      end.z=mix(end.z,s>0?-.326:.196,down)
      end.y+=s<0?.079*down:0
      pole.set(s*.09,-.037,-1)
      ik(thigh,shin,start,end,pole,.456)
      shoe.position.copy(end);shoe.rotation.set(-.11*flow-(s<0?.47*down:0)-.41*flight,-.13*s,.012*flow)
    }
  }
  update({},0,0)
  return {root,update}
}
