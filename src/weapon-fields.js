import * as T from 'three'
import {HiveFields} from './hive-fields.js'
import {Ballistics} from './ballistics.js'
import {finitePoint} from './fx-composite.js'

const tau=Math.PI*2
const up=new T.Vector3(0,1,0)
const white=0xfff3ce,ice=0xa8eeff
const unit=n=>Number.isFinite(n)?Math.max(0,Math.min(n,1)):1

// A floating sentry has one draw call regardless of how many players place
// them. The local origin is the muzzle. Its barrel points towards -Z.
export function turretBody(){
  const pos=[],tint=[],v=new T.Vector3(),c=new T.Color()
  const iron=0x273445,brass=0xc78844,enamel=0xa74427
  function fit(shape,x,y,z,paint,tilt=0,roll=0){
    shape.rotateX(tilt);shape.rotateZ(roll)
    const {position,normal}=shape.attributes
    for(let i=0;i<shape.index.count;i++){
      const index=shape.index.getX(i)
      v.fromBufferAttribute(position,index)
      pos.push(x+v.x,y+v.y,z+v.z)
      v.fromBufferAttribute(normal,index)
      c.set(paint).multiplyScalar(.76+.39*v.y+.16*v.x-.08*v.z)
      tint.push(c.r,c.g,c.b)
    }
    shape.dispose()
  }
  const cylinder=(r,b,h)=>new T.CylinderGeometry(r,b,h,8)
  fit(cylinder(.26,.33,.38),0,0,.61,enamel)
  fit(cylinder(.32,.32,.055),0,-.081,.61,brass)
  fit(cylinder(.31,.31,.11),0,.048,.61,iron)
  fit(cylinder(.318,.318,.024),0,.064,.61,0xffc46c)
  fit(cylinder(.162,.14,.086),0,0,.194,enamel,Math.PI/2)
  fit(cylinder(.107,.153,.137),0,.34,.61,0xffdd74)
  fit(cylinder(.092,.126,.068),0,.438,.61,iron)
  fit(cylinder(.017,.06,.174),0,.546,.61,brass)
  fit(cylinder(.32,.22,.13),0,.23,.61,brass)
  fit(cylinder(.34,.14,.29),0,-.32,.61,iron)
  fit(cylinder(.15,.09,.15),0,-.51,.61,0xff944c)
  fit(cylinder(.15,.18,.44),0,0,.24,iron,Math.PI/2)
  fit(cylinder(.183,.18,.09),0,0,.094,brass,Math.PI/2)
  fit(cylinder(.074,.085,.05),0,0,.024,0xffcc69,Math.PI/2)
  for(const side of [-1,1]){
    fit(new T.BoxGeometry(.36,.09,.32),side*.38,0,.61,iron)
    fit(cylinder(.1,.17,.48),side*.52,.04,.61,brass,0,-side*.41)
    fit(cylinder(.16,.14,.12),side*.41,-.21,.61,enamel,0,-side*.41)
    fit(cylinder(.11,.144,.08),side*.575,.188,.61,iron,0,-side*.41)
    fit(cylinder(.074,.099,.104),side*.62,.292,.61,0xffc358,0,-side*.41)
    fit(cylinder(.147,.12,.058),side*.485,-.066,.61,enamel,0,-side*.41)
    fit(new T.BoxGeometry(.059,.128,.59),side*.42,.047,.79,enamel,-.45)
    fit(new T.BoxGeometry(.069,.054,.64),side*.42,.14,.79,brass,-.45)
    fit(new T.BoxGeometry(.072,.15,.57),side*.18,.27,.64,iron,0,-side*.21)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  return geo
}

// Persistent shapes have their own budget. A burst of simultaneous hits
// cannot evict the barrier or leave the player looking at expired traps.
export class WeaponFields extends Ballistics{
  constructor(world){
    super(world,8192)
    this.mesh.name='fx-deployed-weapons'
    this.hive=new HiveFields(world)
    this.rot=new T.Quaternion();this.origin=new T.Vector3()
  }
  clear(){
    super.clear()
    this.hive?.clear()
  }
  field(q,player,cam,t,high,body){
    if(!finitePoint(q)||!Number.isFinite(q.id))return
    const k=unit(q.life),mine=q.by===player.id
    const power=(.52+.48*Math.min(k*7,1))*(mine?1:.73)
    if(q.mode==='wire'||q.mode==='drill')return // separate depth-tested batch
    if(q.mode==='bulwark')return this.screen(q,power,t,high)
    if(q.mode==='sentry')return this.turret(q,power,t,body)
    if(q.mode==='frost-wire')return this.filament(q,power,t,high,cam)
    // Personal stack counts and timers are only meaningful to their owner.
    if(!mine||!this.axis(q,cam.position))return
    const n=Math.min(6,Math.max(1,Math.trunc(q.r)||1))
    const o=this.origin.copy(q)
    const size=Math.min(1.52,Math.max(.91,cam.position.distanceTo(q)*.058))
    if(q.mode==='sting'){
      if(this.detailPins)return
      const tint=player.hive==='wire'?0x43ffcf:player.hive==='drill'?0xff9b39:0xffcd3f
      for(let j=0;j<n;j++){
        const phase=j*tau/n+t*1.8
        this.c.copy(o).addScaledVector(this.polar(phase),size)
        this.ring(this.c,.148,.068,tint,power,phase,tau,6)
        if(!this.start(2,white))break
        this.a.copy(this.c).addScaledVector(this.polar(phase),-.28)
        this.edge(this.a,this.a,power)
        this.a.copy(this.c).addScaledVector(this.polar(phase+1.57),.061)
        this.b.copy(this.c).addScaledVector(this.radial,-.061)
        this.edge(this.a,this.b,power,power)
        this.a.copy(this.c).addScaledVector(this.polar(phase),.21)
        this.edge(this.a,this.a,power)
      }
    }else if(q.mode==='brand'){
      // Rotate each stamp separately. The perimeter burns down in real time.
      const phase=q.id*2.4
      o.addScaledVector(this.polar(phase),size*.91)
      const r=.29+Math.cos(phase+t*(k<.3?41:12))*.038
      this.ring(o,r,.11,k<.3?white:0xff327b,power*1.5,1.57,tau,4)
      if(k>0)this.ring(o,r+.074,.053,0xff7639,power*1.7,1.57,k*tau,20)
    }else if(q.mode==='twin'){
      for(let i=0;i<n;i++){
        const phi=(i%2?1:-1)*(.75+Math.floor(i/2)*.37)+1.57
        const r=size+.03*Math.sin(t*7+i)
        this.c.copy(o).addScaledVector(this.polar(phi),r)
        if(!this.start(2,i%2?0x96a4ff:ice))break
        this.a.copy(this.c).addScaledVector(this.y,-.17);this.edge(this.a,this.a,power)
        this.a.copy(this.c).addScaledVector(this.x,.063)
        this.b.copy(this.c).addScaledVector(this.x,-.063)
        this.edge(this.a,this.b,power*1.4,power)
        this.a.copy(this.c).addScaledVector(this.y,.21);this.edge(this.a,this.a,power)
      }
      if(n===6)this.ring(o,size+.17,.063,ice,power*1.26,0,tau,24)
    }
  }
  screen(q,k,t,high){
    const w=Number.isFinite(q.r)?Math.min(3,q.r):2.6,h=1.65
    if(w<=0||!Number.isFinite(q.yaw))return
    const {x,y,a,b}=this
    x.set(Math.cos(q.yaw),0,Math.sin(q.yaw));y.copy(up)
    const left=Math.min(6,Math.max(0,Math.trunc(q.left??6)))
    const border=q.life<.2||left<=1?0xffce70:0x53ffcf
    // Render the exact collision rectangle. Keep the middle transparent so
    // a squad can still sight a target through the shield from either side.
    for(const sign of [-1,1]){
      if(!this.start(1,border))return
      for(const axis of [-1,1]){
        a.copy(q).addScaledVector(x,w*axis);a.y+=h*sign
        b.copy(a);b.y-=sign*.083
        this.edge(a,b,k)
      }
      if(!this.start(1,border))return
      for(const axis of [-1,1]){
        a.copy(q).addScaledVector(x,w*sign);a.y+=h*axis
        b.copy(a).addScaledVector(x,-sign*.19)
        this.edge(a,b,k*1.4)
      }
    }
    // The barrier drops one inlaid marker per intercepted projectile.
    for(let j=0;j<left;j++){
      this.c.copy(q).addScaledVector(x,(j-2.5)*.314)
      this.c.y+=h-.173
      this.ring(this.c,.108,.078,border,k*1.4,Math.PI/2,tau,4)
    }
    // Diamond weave and moving front. Clip every strand at the shield rim.
    const step=high?.67:1.16
    for(const dir of [-1,1]){
      for(let y0=-h-w+step;y0<h+w;y0+=step){
        if(!this.start(1,0x67fbe7))return
        for(const z of [Math.max(-w,-h-y0),Math.min(w,h-y0)]){
          a.copy(q).addScaledVector(x,dir*z);a.y+=z+y0
          b.copy(a);b.y=Math.min(q.y+h,a.y+.033)
          this.edge(a,b,.29*k)
        }
      }
    }
    if(!this.start(1,border))return
    for(const sign of [-1,1]){
      a.copy(q).addScaledVector(x,sign*w);a.y+=(t*1.45%1*2-1)*h
      b.copy(a);b.y=Math.max(q.y-h,b.y-.6)
      this.edge(a,b,.16*k)
    }
  }
  turret(q,k,t,body){
    const yaw=Number.isFinite(q.yaw)?q.yaw:0
    const rot=this.rot.setFromAxisAngle(up,-yaw)
    body.put(q,1,1,1,0xffffff,1,rot)
    this.x.set(1,0,0).applyQuaternion(rot);this.y.copy(up)
    this.ring(q,.17,.119,0xffb255,1.1*k)
    for(let j=0;j<Math.min(6,q.left);j++)this.ring(q,.237,.058,white,k,tau*j/6,.89,4)
    this.c.set(0,-.58,.61).applyQuaternion(rot).add(q)
    this.y.set(0,0,1).applyQuaternion(rot)
    this.origin.set(0,.41,.61).applyQuaternion(rot).add(q)
    for(let j=0;j<3;j++){
      this.ring(this.origin,.63,.09,0xffb643,.9*k,-t*4+j*tau/3,1.68,9)
    }
    this.ring(this.c,.43,.101,0xff7839,k*1.45,t*3,tau,6)
    for(let i=0;i<3;i++){
      const phase=t*6+i*tau/3
      this.ring(this.c,.59,.069,white,k,phase,1.29,8)
    }
    if(!this.start(8,0xff9842))return
    for(let j=0;j<=8;j++){
      const radial=this.polar(j*tau/8)
      this.a.copy(this.c).addScaledVector(radial,.132)
      this.b.copy(this.c).addScaledVector(radial,.05)
      this.b.y-=.33+.072*Math.cos(t*16)
      this.edge(this.a,this.b,k)
    }
  }
  filament(q,k,t,high,cam){
    if(!finitePoint(q.to))return
    const len=this.axis(q,q.to)
    if(!len)return
    const {a,b,c,cross,d}=this
    cross.subVectors(cam.position,q).cross(d)
    if(cross.lengthSq()<1e-6)cross.copy(this.x)
    cross.normalize()
    const segments=Math.min(high?22:12,Math.ceil(len))
    if(!this.start(segments,ice))return
    for(let i=0;i<=segments;i++){
      const s=i/segments
      c.lerpVectors(q,q.to,s)
      a.copy(c).addScaledVector(cross,.026)
      b.copy(c).addScaledVector(cross,-.026)
      const alpha=k*(.49+.4*Math.cos(s*15-t*6))*unit((cam.position.distanceTo(c)-.6)*1.8)
      this.edge(a,b,alpha,alpha)
    }
    for(let j=0;j<segments;j+=2){
      c.lerpVectors(q,q.to,(j+.5)/segments)
      if(cam.position.distanceTo(c)<.78)continue
      this.ring(c,.144,.062,ice,k*.8,t*1.6,tau,3)
    }
  }
}
