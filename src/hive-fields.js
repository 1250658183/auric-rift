import * as T from 'three'
import {Ballistics} from './ballistics.js'
import {finitePoint} from './fx-composite.js'
import {hiveReady} from '../shared/hive.js'
import {line} from '../shared/rules.js'
import {weaponId} from '../shared/weapons.js'

const teal=0x43ffcf,ice=0xe3fff3,dark=0x082c36
const gold=0xff9b39,scarlet=0xff5436,hot=0xfff2af,iron=0x3c1520
const tau=Math.PI*2
const clamp=x=>Math.min(1,Math.max(0,x))
const visible=(cam,p)=>clamp((cam.position.distanceTo(p)-.51)*1.85)
const hiveMode=q=>q.mode==='wire'||q.mode==='drill'
const contactTime={break:.34,timeout:.24,hit:.19,set:.18}

// One depth-tested batch for every hive. Normal blending gives the bright
// reticle a dark backing on sunlit sand. It must never write scene depth or
// participate in a shot. Contact particles spend only the remaining budget.
export class HiveFields extends Ballistics{
  constructor(scene){
    super(scene,8192)
    this.mesh.name='fx-hive'
    this.mesh.material.blending=T.NormalBlending
    this.mesh.renderOrder=2;this.mesh.raycast=()=>{}
    this.origin=new T.Vector3()
    this.contacts=[]
  }
  clear(){
    super.clear()
    if(this.contacts)this.contacts.length=0
  }
  event(e,id){
    if(e.type!=='hive'||!hiveMode(e)||!finitePoint(e.pos)||!Object.hasOwn(contactTime,e.intent))return
    // A teammate cannot detonate another player's marked target.
    if(e.mode==='drill'&&e.by!==id)return
    if(this.contacts.length>=20)this.contacts.shift()
    this.contacts.push({intent:e.intent,mode:e.mode,mine:e.by===id,pos:e.pos,age:0})
  }
  draw(state,p,cam,dt,t,high,map){
    this.begin()
    if(state.wait||state.phase&&state.phase!=='play'&&state.phase!=='forge'){this.clear();return}
    const traces=state.traces||[]
    if(!traces.length&&!this.contacts.length){this.flush();return}
    // Local aiming geometry takes priority. Wires remain useful to the
    // entire squad as the place to lure a pursuer.
    for(let pass=0;pass<2;pass++)for(const q of traces){
      if(!hiveMode(q)||q.gun!==12||(q.by===p.id)!==(pass===0)||!finitePoint(q))continue
      if(!(q.life>0&&Number.isFinite(q.life))||!(q.r>0&&q.r<=2))continue
      if(q.mode==='wire'){
        if(finitePoint(q.to))this.wire(q,cam,t,high,pass===0,map)
      }else if(!pass&&p.hp&&weaponId(p)===12&&p.hive==='drill'){
        const host=state.mobs?.find(e=>e.id===q.mob)
        if(!host?.hp||host.cloaked||!line(cam.position,q,map))continue
        this.drill(q,cam,t,high,host?.kind==='titan')
      }
    }
    if(p.hp&&weaponId(p)===12&&(p.hive==='wire'||p.hive==='drill')&&
       traces.some(q=>q.by===p.id&&q.mode==='sting'&&finitePoint(q))){
      const ready=hiveReady(p,traces,map)
      if(ready.mode==='wire'&&finitePoint(ready.from)&&finitePoint(ready.to))this.preview(ready,cam,t)
      if(ready.mode==='drill'&&finitePoint(ready.from))this.brackets(ready.from,cam,gold,t)
    }
    for(let i=this.contacts.length-1;i>=0;i--){
      const f=this.contacts[i]
      if(!state.paused)f.age+=dt
      const u=f.age/contactTime[f.intent]
      if(u>=1){this.contacts.splice(i,1);continue}
      if(line(cam.position,f.pos,map))this.contact(f,cam,u,high)
    }
    this.flush()
  }
  // The preview is an interrupted guide. A live field, in contrast, has a
  // continuous bright filament and an end cap counting down at either end.
  preview({from,to},cam,t){
    const length=this.axis(from,to)
    if(!length)return
    this.cross.subVectors(cam.position,from).cross(this.d)
    if(this.cross.lengthSq()<1e-6)this.cross.copy(this.x)
    this.cross.normalize()
    const n=Math.min(26,Math.ceil(length*2.4))
    for(let j=0;j<n;j++){
      if(!this.start(1,teal))break
      for(let i=0;i<2;i++){
        this.c.lerpVectors(from,to,(j+.16+i*.42)/n)
        this.a.copy(this.c).addScaledVector(this.cross,.017)
        this.b.copy(this.c).addScaledVector(this.cross,-.017)
        const a=visible(cam,this.c)*(.51+.21*Math.cos(t*6-j*.7))
        this.edge(this.a,this.b,a,a)
      }
    }
    this.brackets(from,cam,teal,t);this.brackets(to,cam,teal,t)
  }
  brackets(p,cam,color,t){
    const k=visible(cam,p),d=this.axis(p,cam.position)
    if(!k||!d)return
    const r=Math.min(1.16,.73+d*.013)+.027*Math.cos(t*5)
    for(let j=0;j<2;j++){
      const angle=j*Math.PI-.47
      this.ring(p,r,.085,dark,k*.86,angle,.94,8)
      this.ring(p,r-.016,.049,color,k,angle,.94,8)
    }
  }
  wire(q,cam,t,high,mine,map){
    const len=this.axis(q,q.to)
    if(!len)return
    const life=clamp(q.life),k=(mine?1:.56)*(.53+.47*clamp(life*9))
    const hue=mine?teal:0x6cb8bc,hotspot=life<.16?0xffda87:ice
    const {a,b,c,d,cross}=this
    cross.subVectors(cam.position,q).cross(d)
    if(cross.lengthSq()<1e-6)cross.copy(this.x)
    cross.normalize()
    const count=Math.min(high?64:30,Math.max(12,Math.ceil(len*(high?6:3))))
    const loops=Math.min(count/6,Math.max(1,Math.round(len*.68)))
    // Actual fixed segment plus a pair of counter-phased helical threads.
    // A broad, dim sheath and travelling bright nodes separate it from frost.
    for(let j=0;j<5;j++){
      if(!this.start(count,j===0?dark:j===4?hotspot:hue))break
      const w=j===0?.051:j===1?.146:j===4?.021:.025
      for(let i=0;i<=count;i++){
        const s=i/count,phase=s*loops*tau-5.3*t
        c.lerpVectors(q,q.to,s)
        if(j===2||j===3)c.addScaledVector(this.polar(phase+j*Math.PI),.126*Math.sin(Math.PI*s))
        a.copy(c).addScaledVector(cross,w);b.copy(c).addScaledVector(cross,-w)
        const bead=Math.pow(.5+.5*Math.cos(s*3*tau-9*t),6)
        const alpha=visible(cam,c)*k*(j===1?.16+.13*bead:j===4?.8+.2*bead:.84)
        this.edge(a,b,alpha,alpha)
      }
    }
    // Lamps chase each other between the locked points, irrespective of
    // where either host has moved since activation.
    for(let i=0;i<3;i++){
      const u=(t*.73+i/3)%1,alpha=k*1.13*Math.sin(Math.PI*u)
      c.lerpVectors(q,q.to,u)
      if(!this.start(2,hue))break
      a.copy(c).addScaledVector(d,-.27)
      this.edge(a,a,0)
      a.copy(c).addScaledVector(cross,.099);b.copy(c).addScaledVector(cross,-.099)
      this.edge(a,b,alpha*visible(cam,c),alpha*visible(cam,c))
      a.copy(c).addScaledVector(d,.108)
      this.edge(a,a,alpha*visible(cam,c))
    }
    if(high&&mine){
      // Short travelling arcs, at the true 3D radius, leave the sight open.
      for(let j=0;j<3;j++){
        const u=(t*.56+j/3)%1
        c.lerpVectors(q,q.to,u)
        const alpha=.58*visible(cam,c)*k*Math.sin(Math.PI*u)
        for(let i=0;i<3;i++)this.ring(c,q.r,.033,hue,alpha,t*2+i*tau/3,.88,7)
      }
    }
    for(const end of [q,q.to]){
      const range=this.axis(end,cam.position),alpha=k*visible(cam,end)
      if(!range||!alpha||!line(cam.position,end,map))continue
      const shift=Math.min(.98,range*.58)
      const socket=this.origin.copy(end).addScaledVector(d,shift)
      const r=Math.min(.39,.252+.004*range)*(1-shift/range)
      this.ring(socket,r,.32*r,dark,alpha,0,tau,6)
      this.ring(socket,r*.94,.18*r,hue,alpha,0,tau,6)
      this.ring(socket,r*.68,.24*r,hotspot,alpha,t*2,tau,6)
      this.ring(socket,r*1.29,.19*r,hue,alpha,Math.PI/2,life*tau,24)
    }
  }
  // The authoritative point may be inside the chest mesh. Move the marker
  // towards the eye along that exact ray and shrink it proportionally. The
  // inner edge still subtends the collision sphere; no marker through walls.
  drill(q,cam,t,high,boss){
    const dist=this.axis(q,cam.position),life=clamp(q.life)
    if(dist<=q.r||dist<.58)return
    const shift=Math.min(dist*.62,boss?2.35:.91)
    const o=this.origin.copy(q).addScaledVector(this.d,shift)
    const r=q.r*(dist-shift)/Math.sqrt(dist*dist-q.r*q.r)
    const k=visible(cam,q),rush=life<.22
    const halo=rush?scarlet:gold
    const phase=t*(rush?3.2:1.64)
    const w=Math.min(.34,Math.max(.208,dist*.014))*r
    this.ring(o,r+w*1.6,w*1.6,iron,k,0,tau,32)
    // A solid hairline keeps the aperture legible against bright armour.
    this.ring(o,r+w,w,hot,k,0,tau,32)
    // Each petal rises above the socket, with illuminated leading edge and
    // a pointed bronze back. Never fill the target's open centre.
    for(let i=0;i<6;i++){
      const a=phase+i*tau/6
      const radius=2.02+.15*Math.sin(t*8+i*.9)
      if(!this.start(2,iron))break
      this.c.copy(o).addScaledVector(this.polar(a-.33),r*1.25)
      this.edge(this.c,this.c,k)
      this.a.copy(o).addScaledVector(this.polar(a+.26),r*1.29)
      this.b.copy(o).addScaledVector(this.polar(a-.18),r*radius).addScaledVector(this.d,.22*r)
      this.edge(this.a,this.b,k,k)
      this.c.copy(o).addScaledVector(this.polar(a+.41),r*radius)
      this.edge(this.c,this.c,k)
      if(!this.start(1,i%2?hot:halo))break
      this.color.multiplyScalar(1.85)
      this.edge(this.a,this.b,k,k*.91)
      this.edge(this.c,this.c,k)
      if(high)this.ring(o,r*1.67,r*.37,halo,k,a-.31,.67,5)
      if(!this.start(1,hot))break
      this.color.multiplyScalar(2.18)
      this.a.copy(o).addScaledVector(this.polar(a-.18),r*radius)
      this.b.copy(o).addScaledVector(this.polar(a+.14),r*radius)
      this.c.copy(o).addScaledVector(this.polar(a+.07),r*1.52)
      this.edge(this.a,this.b,k,k);this.edge(this.c,this.c,k*.8)
    }
    const clockR=r*2.43
    this.ring(o,clockR+.035*r,w*1.52,iron,.94*k,0,tau,40)
    this.ring(o,clockR,w,halo,k,Math.PI/2,life*tau,40)
  }
  contact(f,cam,u,high){
    const p=f.pos,range=this.axis(p,cam.position)
    if(!range)return
    const drill=f.mode==='drill',wire=!drill
    const hue=drill?gold:teal,k=visible(cam,p)*(f.mine?1:.54)*(1-u)
    const o=this.origin.copy(p).addScaledVector(this.d,Math.min(.72,range*.45))
    if(f.intent==='timeout'||f.intent==='set'){
      const grow=f.intent==='set'
      this.ring(o,grow?.41+.54*u:.16+.38*(1-u),.063,grow?hue:0x9eacc3,k*.65,u,tau,6)
      return
    }
    const n=high?12:6,radius=(wire?.62:.94)*Math.sqrt(u)
    for(let i=0;i<n;i++){
      const angle=i*tau/n+.19*u
      if(!this.start(1,i%2?hue:drill?hot:ice))break
      const reach=.19+radius*(i%2?.79:1.13)
      this.a.copy(o).addScaledVector(this.polar(angle-.072),reach*.67)
      this.b.copy(o).addScaledVector(this.polar(angle+.072),reach*.67)
      this.c.copy(o).addScaledVector(this.polar(angle),reach).addScaledVector(this.d,.24*u)
      this.edge(this.a,this.b,k,k*.75);this.edge(this.c,this.c,k)
    }
  }
}
