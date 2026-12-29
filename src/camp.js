import * as T from 'three'
import {Masonry,TAU,at} from './scenery/craft.js'

// Soft contact and radiance use a single generated alpha mask for the whole camp.
function falloff(){
  const size=64,pixels=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const d=Math.hypot((i%size+.5)/32-1,(Math.floor(i/size)+.5)/32-1)
    pixels.fill(255,4*i,4*i+3)
    pixels[i*4+3]=Math.round((1-T.MathUtils.smoothstep(d,.13,1))*255)
  }
  const texture=new T.DataTexture(pixels,size,size)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  return texture
}
function radiance(root,material,x,y,z,size){
  const halo=new T.Sprite(material)
  halo.name='Radiance'
  halo.position.set(x,y,z)
  halo.scale.setScalar(size)
  root.add(halo)
  return halo
}

// Each rigid part is a single batch of coloured faces and its luminous inlays.
// No per-prop lights, textures, hit targets or game state live in this layer.
const ink=0x17202e,iron=0x475064,bronze=0x995632,gold=0xf5b848,ivory=0xffe4af
const jade=0x15b6a7,teal=0x10536a,red=0xba3228
const sun=[-1,0xffc038,3.5],heart=[-1,0xffe99c,4.2],coal=[-1,0xff4a17,3],mint=[-1,0x49ffdb,1.7]
const sides=[-1,1],inert=()=>{}

function batch(parent,materials,name){
  const group=new T.Group(),shell=new Masonry(),light=new Masonry()
  group.name=name
  parent.add(group)
  return {shell,light,finish(x=0,y=0,z=0){
    group.position.set(x,y,z)
    group.add(shell.mesh(materials.shell,name+' · relief'))
    if(light.coords.length)group.add(light.mesh(materials.light,name+' · inlay'))
    return group
  }}
}

function lozenge(b,color,x,y,z,w,h,d){
  b.relief(color,[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]],[0,0,d],[x,y,z+d*.45])
}

// A tiered solar reliquary. The dial revolves independently of the suspended
// lantern so the lock and the gilded wings always face the approach.
function blessing(root,materials){
  const {shell:b,light:l,finish}=batch(root,materials,'Sun dais')
  b.profile(ink,0,0,0,[[-.12,.62],[.1,.62],[.2,.53],[.34,.36],[.44,.47]],10)
  b.drum(bronze,0,.095,0,.64,.08,10,.94)
  l.drum(sun,0,.17,0,.57,.023,10)
  b.profile(gold,0,0,0,[[.38,.43],[.48,.54],[.5,.54],[.51,.37]],10)
  l.drum(heart,0,.51,0,.34,.02,10)
  for(const side of sides){
    for(let i=0;i<3;i++){
      const x=side*(.45+i*.073),h=1.25-i*.18
      b.relief(i===1?bronze:gold,[[x,.45,0],[x+side*.1,h-.28,0],[x+side*.24,h,0],
        [x+side*.18,.64,0],[x+side*.055,.4,0]],[0,0,.12],[x+side*.12,.72,.06])
      l.strut(sun,[x+side*.061,.54,.072],[x+side*.172,h-.16,.05],.017,.004,4)
    }
  }
  finish()
  const dial=batch(root,materials,'Sun clock')
  for(let i=0;i<12;i++){
    const a=TAU*i/12
    dial.shell.arc(gold,0,0,0,.545,.59,.068,a-.24,a+.24,4)
    dial.light.arc(sun,0,0,.036,.563,.576,.007,a-.22,a+.22,4)
    dial.shell.relief(i%3?bronze:gold,[at(0,0,0,.59,a-.078),at(0,0,0,i%3?.672:.76,a),
      at(0,0,0,.59,a+.078)],[0,0,.047])
    dial.light.strut(heart,at(0,0,.06,.49,a),at(0,0,.06,.55,a),.007,.019,4)
  }
  const ring=dial.finish(0,1.29,-.16)
  const box=batch(root,materials,'Dawn lantern')
  box.shell.profile(ink,0,0,0,[[-.52,.014],[-.31,.28],[-.23,.32],[.2,.32],[.28,.28],[.43,.02]],6)
  box.light.drum(sun,0,0,0,.33,.37,6)
  for(let i=0;i<6;i++){
    const a=TAU*i/6
    box.shell.strut(gold,[.325*Math.sin(a),-.247,.325*Math.cos(a)],[.325*Math.sin(a),.25,.325*Math.cos(a)],.042,.024,5)
  }
  for(const d of sides){
    box.shell.drum(gold,0,d*.233,0,.357,.075,6,1)
    box.light.drum(heart,0,d*.312,0,.28,.021,6)
    lozenge(box.shell,bronze,0,0,d*.344,.18,.271,.03*d)
    lozenge(box.shell,ink,0,0,d*.371,.148,.235,.04*d)
    lozenge(box.light,heart,0,0,d*.404,.077,.157,.045*d)
  }
  box.shell.drum(gold,0,.45,0,.061,.073,6)
  box.shell.arc(gold,0,.54,0,.055,.088,.039,0,TAU,16)
  const halo=radiance(root,materials.amber,0,1.24,.59,1.28)
  const lantern=box.finish(0,1.22,.105)
  return (t,age)=>{
    const land=Math.max(0,1-age/.6)
    lantern.position.y=1.22+.059*Math.sin(2.4*t)+land*land*1.9
    lantern.rotation.y=.29*Math.sin(t*1.15)
    halo.position.y=lantern.position.y
    halo.scale.setScalar(1.3+.27*Math.cos(2.4*t))
    ring.rotation.z=t*.31
    return false
  }
}

function peddler(root,materials){
  const {shell:b,light:l,finish}=batch(root,materials,'Caravan of the kingfisher')
  // The awning dips in the middle, with segmented cloth and a scalloped hem.
  for(let i=0;i<9;i++){
    const x=-.81+i*.18,u=x+.18,hem=v=>1.844+.138*v*v
    const cloth=i%2?teal:jade
    b.face(cloth,[x,2,-.53],[u,2,-.53],[u,2.19,0],[x,2.19,0])
    b.face(cloth,[x,2.19,0],[u,2.19,0],[u,hem(u),.55],[x,hem(x),.55])
    b.face(gold,[x,hem(x),.55],[u,hem(u),.55],[u,hem(u)-.025,.55],[x,hem(x)-.025,.55])
    b.face(cloth,[x,hem(x)-.025,.55],[u,hem(u)-.025,.55],[x+.09,hem(x+.09)-.147,.55])
    b.drum(gold,x+.09,hem(x+.09)-.143,.55,.017,.034,6)
  }
  for(const side of sides){
    const x=.688*side
    b.strut(bronze,[x,-.062,.035],[x,2.22,.035],.045)
    b.strut(gold,[x,1.72,.04],[x,1.96,.5],.023)
    b.strut(gold,[x,1.94,.4],[x,1.55,.4],.011)
    b.drum(ink,x,1.46,.4,.119,.224,6)
    l.profile(mint,x,1.46,.4,[[-.09,.1],[0,.14],[.09,.1]],6)
    b.drum(gold,x,1.28,.4,.021,.137,6,1.72)
    b.strut(ink,[x*.88,0,.36],[x*.88,.79,.36],.048)
  }
  // Feather-hatted merchant in a travelling cloak.
  b.profile(teal,0,0,-.126,[[-.07,.376],[.81,.242],[1.07,.31],[1.24,.183]],10)
  const hat=batch(root,materials,'Kingfisher')
  hat.shell.drum(ink,0,1.328,-.109,.19,.34,9)
  b.profile(jade,0,0,-.109,[[1.147,.29],[1.23,.26],[1.306,.19]],10)
  hat.shell.profile(ink,0,0,-.109,[[1.455,.39],[1.49,.39],[1.63,.142],[1.745,.036]],12)
  hat.shell.drum(gold,0,1.482,-.109,.41,.026,12)
  hat.shell.drum(gold,0,1.608,-.109,.194,.04,12,.77)
  hat.shell.strut(jade,[.123,1.566,-.021],[.322,1.82,-.066],.06,.006,5)
  hat.shell.strut(gold,[0,1.387,.046],[0,1.274,.231],.084,.008,5)
  for(const side of sides){
    lozenge(hat.light,mint,side*.088,1.393,.065,.035,.023,.013)
    b.strut(teal,[side*.217,1.119,-.122],[side*.364,.924,.088],.13,.101)
    b.strut(jade,[side*.364,.924,.088],[side*.24,.855,.276],.101,.061)
    b.strut(gold,[side*.24,.855,.276],[side*.215,.84,.302],.064,.067)
  }
  const head=hat.finish()
  lozenge(b,gold,0,1.13,.212,.062,.078,.03)
  for(const side of sides){
    const x=.688*side
    radiance(root,materials.aqua,x,1.46,.56,.6)
    for(const sign of sides) b.strut(gold,[x+sign*.073,1.367,.484],[x+sign*.073,1.555,.484],.008)
    b.strut(gold,[side*.16,1.214,.129],[0,1.127,.212],.012)
  }
  // Cabinet, fabric runner, bottles, bullion, and tied scrolls.
  b.block(ink,0,.42,.332,1.29,.68,.342,0,.03)
  b.block(bronze,0,.782,.332,1.46,.08,.522,0,.05)
  b.block(gold,0,.754,.332,1.45,.018,.532,0,.05)
  b.block(teal,0,.485,.53,.51,.64,.064)
  b.face(teal,[-.255,.165,.562],[.255,.165,.562],[0,.053,.562])
  lozenge(b,gold,0,.48,.578,.185,.227,.018)
  lozenge(b,ink,0,.48,.593,.148,.177,.016)
  l.arc(mint,0,.48,.612,.061,.083,.01,0,TAU,16)
  for(const side of sides){
    b.block(gold,side*.212,.507,.569,.02,.571,.017)
    b.block(jade,side*.445,.527,.523,.269,.296,.05,0,.019)
    lozenge(b,gold,side*.445,.527,.557,.05,.072,.017)
  }
  for(let i=0;i<3;i++){
    const x=.25+i*.138,h=i===1?.06:0
    l.profile([mint,sun,coal][i],x,.82,.454,[[0,.056],[.111+h,.067],[.14+h,.028],[.18+h,.028]],7)
    b.drum(gold,x,1+h,.454,.043,.037,7)
    b.drum(ink,x,.892,.454,.068,.03,7)
    b.strut(ivory,[-.57,.875+i*.067,.3],[-.364,.875+i*.067,.524],.043)
    b.strut(red,[-.49,.875+i*.067,.386],[-.455,.875+i*.067,.424],.046)
    b.drum(gold,-.167+.103*i,.84+i*.017,.4,.057,.041+i*.034,10)
  }
  finish()
  const charm=batch(root,materials,'Merchant scales')
  charm.shell.arc(gold,0,0,0,.087,.11,.038,0,TAU,18)
  lozenge(charm.light,mint,0,0,.024,.04,.069,.032)
  const token=charm.finish(0,1.05,.42)
  return t=>{
    head.rotation.y=.29*Math.sin(t*1.2)
    head.position.y=.012*Math.sin(t*2.1)
    token.rotation.y=t*1.5
    token.position.y=1.027+.046*Math.sin(t*2.1)
    return false
  }
}

function smithy(root,materials){
  const {shell:b,light:l,finish}=batch(root,materials,'Cinder armourer')
  // Stone hearth and black iron brazier.
  b.profile(iron,.485,0,-.192,[[-.098,.339],[.12,.339],[.197,.27],[.823,.238],[.944,.34]],8)
  b.drum(ink,.485,.986,-.192,.35,.116,8)
  l.drum(coal,.485,1.043,-.192,.326,.039,8)
  for(let i=0;i<8;i++){
    const a=i*TAU/8,x=.485+.272*Math.sin(a),z=-.192+.272*Math.cos(a)
    b.strut(bronze,[x,.834,z],[x,1.173,z],.063,.007,5)
  }
  // Workbench, tapered anvil horn, and the blade on the block.
  b.profile(bronze,-.156,0,.43,[[-.053,.31],[.665,.254]],10)
  for(const y of [.14,.54])b.drum(ink,-.156,y,.43,.32-y*.079,.072,10)
  b.block(iron,-.156,.69,.43,.524,.076,.327,0,.035)
  b.block(ink,-.156,.761,.43,.327,.105,.22,0,.03,.72)
  b.block(iron,-.156,.851,.43,.56,.093,.313,0,.029)
  b.strut(iron,[.07,.85,.43],[.41,.887,.43],.094,.011,6)
  b.strut(ink,[-.69,.917,.43],[-.354,.917,.43],.035)
  b.block(gold,-.402,.917,.43,.053,.08,.23)
  l.strut(sun,[-.365,.921,.43],[.281,.921,.43],.046,.012,5)
  for(let i=0;i<5;i++){
    const angle=(i-2)*.423
    b.strut(ink,[-.156+.315*Math.sin(angle),.117,.43+.315*Math.cos(angle)],
      [-.156+.272*Math.sin(angle),.621,.43+.272*Math.cos(angle)],.005)
    for(const y of [.141,.54]){
      const r=.32-.079*y
      b.drum(bronze,-.156+r*Math.sin(angle),y,.43+r*Math.cos(angle),.02,.03,5)
    }
  }
  b.drum(bronze,.485,.264,-.192,.268,.067,8)
  b.drum(ink,.485,.73,-.192,.266,.044,8)
  lozenge(b,bronze,.485,.497,.069,.154,.197,.045)
  lozenge(l,coal,.485,.497,.102,.063,.111,.023)
  // Masked smith, layered leather apron, two horned pauldrons.
  b.profile(ink,-.13,0,-.237,[[-.035,.328],[.839,.266],[1.324,.397],[1.414,.195]],9)
  b.block(red,-.13,.843,.044,.493,.89,.082,0,.013,1.17)
  b.block(bronze,-.13,1,.112,.526,.129,.092)
  lozenge(b,gold,-.13,1,.17,.108,.094,.018)
  b.drum(ink,-.13,1.566,-.167,.204,.368,9)
  b.profile(iron,-.13,0,-.167,[[1.604,.226],[1.773,.192],[1.86,.08]],9)
  b.drum(gold,-.13,1.624,-.167,.237,.036,9)
  lozenge(b,bronze,-.13,1.494,.073,.132,.167,.047)
  for(const s of sides){
    b.strut(gold,[-.13+s*.156,1.684,-.22],[-.13+s*.336,1.835,-.241],.065,.043)
    b.strut(ivory,[-.13+s*.336,1.835,-.241],[-.13+s*.291,1.986,-.176],.043,.002)
    b.profile(iron,-.13+s*.321,1.38,-.188,[[-.119,.175],[.076,.154],[.164,.051]],7)
    b.drum(bronze,-.13+s*.321,1.31,-.188,.18,.059,7)
    l.strut(sun,[-.13+s*.044,1.558,.057],[-.13+s*.131,1.58,.02],.019,.023,5)
    b.strut(gold,[-.13+s*.187,1.368,.042],[-.13+s*.149,1.043,.121],.022)
  }
  b.strut(red,[.214,1.321,-.154],[.331,1.074,.121],.114,.099)
  b.strut(ink,[.331,1.074,.121],[.275,1.015,.388],.103,.08)
  b.strut(gold,[.293,1.044,.301],[.283,1.034,.347],.111)
  finish()

  b.arc(bronze,-.13,1.129,.133,.067,.092,.017,0,TAU,13)
  b.strut(gold,[-.13,1.067,.152],[-.13,1.192,.152],.009)
  for(const sign of sides) b.strut(iron,[-.13+sign*.062,1.45,.035],[-.13+sign*.121,1.335,.137],.04,.014)
  const firelight=radiance(root,materials.amber,.47,1.22,.109,1.27)
  const arm=batch(root,materials,'Tempering stroke')
  arm.shell.strut(red,[0,0,0],[-.102,-.22,.178],.126,.108)
  arm.shell.strut(ink,[-.102,-.22,.178],[.099,-.236,.355],.112,.091)
  arm.shell.strut(bronze,[.011,-.235,.281],[.055,-.235,.322],.124)
  arm.shell.strut(bronze,[.038,-.211,.221],[.215,-.316,.708],.033,.029)
  arm.shell.block(iron,.215,-.302,.674,.193,.287,.164,0,.034)
  arm.shell.block(gold,.215,-.307,.674,.203,.059,.172,0,.034)
  arm.shell.block(ink,.215,-.409,.674,.214,.072,.193,0,.024)
  const swing=arm.finish(-.451,1.405,-.211)

  // Flames and impact sparks share one draw. Their fixed pool follows local
  // phase, so skipping a frame cannot leave an ember hanging in midair.
  const count=32,flames=11
  const motes=new T.InstancedMesh(new T.OctahedronGeometry(1),materials.fire,count)
  motes.name='Hot iron'
  motes.boundingSphere=new T.Sphere(new T.Vector3(0,1.24,0),1.34)
  for(let i=0;i<count;i++)motes.setColorAt(i,new T.Color(i<8?0xff4212:0xffcc4e).multiplyScalar(3))
  motes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(motes)
  const pose=new T.Object3D()
  const period=1.87
  let previous=-1
  return (t,age)=>{
    const cycle=Math.floor(age/period),phase=age/period-cycle
    const strike=cycle>0&&cycle!==previous&&phase<.16
    previous=cycle
    const lift=T.MathUtils.smoothstep(phase,.14,.77)-T.MathUtils.smootherstep(phase,.78,1)
    firelight.scale.setScalar(1.2+.115*Math.sin(t*9))
    swing.rotation.x=-1.37*lift-.091*Math.sin(Math.min(1,phase*9)*Math.PI)
    motes.count=cycle>0&&phase<.25?count:flames
    for(let i=0;i<motes.count;i++){
      const a=i*2.4
      if(i<flames){
        const h=.17+.115*Math.sin(a+t*9)+.048*Math.cos(a+t*18)+(i<8?0:.082)
        const radius=i<8?.15:.058
        pose.position.set(.485+radius*Math.cos(a),1.08+h*.49,-.192+radius*Math.sin(a))
        pose.scale.set(.091,h,.091)
        pose.rotation.z=.33*Math.cos(a+t*5)
      }else{
        const f=phase*4
        const r=f*(.265+i*.009)
        pose.position.set(-.236+r*Math.cos(a),.971+(1-f)*f*(1.385+i*.038),.463+r*Math.sin(a))
        pose.scale.set(.011,.034,.011).multiplyScalar(1-f)
        pose.rotation.z=-Math.sin(a)*f*3
      }
      pose.updateMatrix()
      motes.setMatrixAt(i,pose.matrix)
    }
    motes.instanceMatrix.needsUpdate=true
    return strike
  }
}

const build={blessing,peddler,smithy}
export class Camp{
  constructor(scene){
    this.scene=scene
    this.disposed=false
    this.parts=new Map()
    this.mask=falloff()
    const glow={map:this.mask,transparent:true,depthWrite:false,blending:T.AdditiveBlending}
    this.materials={
      shadow:new T.MeshBasicMaterial({map:this.mask,color:0x291427,transparent:true,depthWrite:false,opacity:.7}),
      amber:new T.SpriteMaterial({...glow,color:0xff8829,opacity:.38}),
      aqua:new T.SpriteMaterial({...glow,color:0x38ffdf,opacity:.29}),
      shell:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.68,metalness:.2}),
      light:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
      fire:new T.MeshBasicMaterial()
    }
  }
  update(stations,time,eye){
    if(this.disposed)return false
    let strike=false
    for(const part of this.parts.values())part.active=false
    if(Array.isArray(stations)&&Number.isFinite(time))for(const station of stations){
      if(!station||typeof station.kind!=='string'||!Object.hasOwn(build,station.kind))continue
      const {kind,x,y,z,yaw=0}=station
      if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)||!Number.isFinite(yaw))continue
      let part=this.parts.get(kind)
      if(!part){
        const root=new T.Group()
        root.name='Camp · '+kind
        part={root,animate:build[kind](root,this.materials),since:time}
        const shade=new T.Mesh(new T.PlaneGeometry(1.98,1.93),this.materials.shadow)
        shade.position.y=.029
        shade.rotation.x=-Math.PI/2
        root.add(shade)
        root.traverse(child=>{child.raycast=inert})
        this.parts.set(kind,part)
        this.scene.add(root)
      }
      if(part.active)continue
      const {root}=part
      if(part.since===null||time<part.since)part.since=time
      root.position.set(x,y,z)
      root.rotation.y=yaw
      // The lantern already descends. Bring the two full-sized projections
      // in from their footings alongside it, even if the player faces them.
      if(kind!=='blessing')root.scale.setScalar(.01+.99*T.MathUtils.smoothstep(time-part.since,0,.48))
      part.active=true
      // Projections have no collision. Walking through one must not put the
      // camera inside a mask or canopy. Keep animation phase across the pass.
      root.visible=!eye||Math.abs(eye.y-y)>2.42||Math.hypot(eye.x-x,eye.z-z)>.69
      if(part.animate(time,time-part.since))strike=true
    }
    for(const part of this.parts.values())if(!part.active){
      part.root.visible=false
      part.since=null
    }
    return strike
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    for(const {root} of this.parts.values()){
      root.removeFromParent()
      root.traverse(child=>{
        if(child.isInstancedMesh)child.dispose()
        if(child.isMesh)child.geometry.dispose()
      })
    }
    this.parts.clear()
    this.mask.dispose()
    for(const material of Object.values(this.materials))material.dispose()
  }
}
