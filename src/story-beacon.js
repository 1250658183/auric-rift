import * as T from 'three'
import {beasts} from '../shared/rules.js'
import {guardian} from '../shared/guardians.js'
import {Masonry,TAU,at} from './scenery/craft.js'

const ink=0x181123,bronze=0xac4c12,gold=[-1,0xffb132,1.72],shine=[-1,0xffe7a2,2.4]
const accents=[[-1,0x40ffe9,1.56],[-1,0x90c9ff,1.76],[-1,0xff6953,1.94]]
const inert=()=>{}

function jewel(b,color,x,y,z,w,h,d){
  b.relief(color,[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]],[0,0,d],[x,y,z+d])
}

// A dark enamel inset and two separate gold bevels stay legible against
// bright skies as well as the night altar. Local +Z faces the player.
function housing(){
  const b=new Masonry()
  jewel(b,ink,0,0,-.09,.54,.65,.065)
  jewel(b,bronze,0,0,-.04,.495,.6,.042)
  jewel(b,gold,0,.025,.013,.47,.544,.045)
  jewel(b,ink,0,0,.072,.376,.445,.034)
  for(const side of [-1,1]){
    b.strut(shine,[0,.56,.032],[side*.392,.092,.032],.021,.012,5)
    b.strut(gold,[side*.448,.033,.005],[side*.574,.123,-.056],.047,.018,5)
    b.strut(bronze,[side*.574,.123,-.056],[side*.574,-.115,-.056],.012,.009,4)
    jewel(b,shine,side*.574,-.136,-.039,.047,.079,.018)
  }
  b.arc(gold,0,.632,-.038,.045,.084,.041,0,TAU,14)
  return b
}

function seal(id){
  const b=new Masonry(),accent=accents[id]
  if(id===0){
    // 借灯人 · The blue pilot light between the bronze caps.
    for(const side of [-1,1]){
      b.strut(gold,[-.124,side*.18,.144],[.124,side*.18,.144],.028,.028,6)
      b.strut(shine,[side*.157,-.114,.144],[side*.157,.114,.144],.014,.014,5)
    }
    jewel(b,accent,0,0,.162,.129,.171,.041)
    jewel(b,shine,0,-.026,.216,.05,.102,.023)
  }else if(id===1){
    // 无声车队 · A wheel with six spokes under the axle cap.
    b.arc(accent,0,0,.148,.146,.207,.049,0,TAU,24)
    for(let i=0;i<6;i++)b.strut(shine,[0,0,.15],at(0,0,.15,.16,i*TAU/6),.023,.014,4)
    jewel(b,gold,0,0,.19,.073,.087,.02)
  }else{
    // 伪日 · A broken corona, with a sliver of white fire on one side.
    b.arc(accent,0,0,.14,.106,.18,.049,.27,TAU-.27,22)
    b.arc(shine,0,0,.157,.102,.178,.034,TAU-.83,TAU+.35,8)
    for(let i=0;i<8;i++){
      const a=i*TAU/8
      b.strut(gold,at(0,0,.154,.195,a),at(0,0,.154,i%2?.225:.277,a),.024,.005,4)
    }
  }
  return b
}

function pointer(){
  const b=new Masonry()
  for(const s of [-1,1]){
    b.relief(ink,[[0,-.09,0],[s*.289,.066,0],[s*.289,-.106,0],[0,-.304,0]],[0,0,.044])
    b.relief(gold,[[0,-.142,.016],[s*.244,0,.016],[s*.244,-.085,.016],[0,-.247,.016]],[0,0,.012])
  }
  return b
}

export class StoryBeacon{
  constructor(scene){
    this.root=new T.Group()
    this.root.name='Story lantern'
    this.root.visible=false
    this.material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,fog:false,toneMapped:false})
    const mount=(batch,name)=>{
      const mesh=batch.mesh(this.material,name)
      mesh.raycast=inert
      mesh.userData.decorative=true
      this.root.add(mesh)
      return mesh
    }
    this.shell=mount(housing(),'Lantern frame')
    this.arrow=mount(pointer(),'Courier pointer')
    this.seals=accents.map((_,i)=>mount(seal(i),'Seal '+i))
    scene.add(this.root)
  }
  clear(){this.root.visible=false}
  update(s,cam,time){
    const story=s?.story,id=story?.id,mark=story?.mark
    this.clear()
    if(this.disposed||s?.phase!=='play'||s.wait||!Number.isInteger(id)||id<0||id>=this.seals.length||
      !Number.isSafeInteger(mark)||mark<=0||!Array.isArray(s.mobs)||!Number.isFinite(time))return
    const e=s.mobs.find(m=>m?.id===mark)
    if(!e||e.cloaked||!(e.hp>0)||e.phase==='dead'||!Object.hasOwn(beasts,e.kind)||
      !Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.z))return

    // Anchor to the same interpolated pose as the nameplate. Lift along
    // screen up, not world Y, so the seal clears the target on steep shots.
    const root=this.root,h=(guardian(e)??beasts[e.kind]).h
    const focus=s.signals?.some(q=>q.mob===mark)
    root.position.set(e.x,e.y+h+(focus?.94:.24),e.z)
    const view=cam.matrixWorldInverse.elements
    const depth=-(view[2]*e.x+view[6]*root.position.y+view[10]*e.z+view[14])
    if(!(depth>.18))return
    const size=.091*depth/cam.projectionMatrix.elements[5]
    if(!Number.isFinite(size)||size<=0)return
    root.quaternion.copy(cam.quaternion)
    root.scale.setScalar(size)
    // Final stragglers gain a separate distance label just above the head.
    const last=s.total-s.fallen<=2&&depth>21
    root.translateY(size*(last?2.38:1.84))
    const remaining=story.until-s.time
    const urgent=remaining>0&&remaining<=3
    const beat=.5+.5*Math.cos(time*(urgent?10:4.1))
    this.shell.rotation.y=.24*Math.sin(time*2.1)
    this.arrow.position.y=-.62-.101*beat
    for(let i=0;i<this.seals.length;i++)this.seals[i].visible=i===id
    const glyph=this.seals[id]
    glyph.rotation.y=this.shell.rotation.y
    glyph.rotation.z=id===1?time*.83:0
    glyph.scale.setScalar(1+beat*(urgent?.135:.064))
    root.visible=true
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.clear()
    this.root.removeFromParent()
    for(const child of this.root.children)child.geometry.dispose()
    this.material.dispose()
  }
}
