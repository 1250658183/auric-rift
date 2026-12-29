import * as T from 'three'
import {finitePoint} from './fx-composite.js'

const tau=2*Math.PI,up=new T.Vector3(0,1,0),east=new T.Vector3(1,0,0)
const unit=n=>Number.isFinite(n)?Math.min(1,Math.max(n,0)):0

// A single indexed emissive surface for all player projectiles. Each strip
// has a hard leading edge and an independently attenuated trailing edge.
// Allocations stay fixed through level changes and quality switches.
class Strips{
  constructor(root,capacity){
    this.capacity=capacity
    const geo=new T.BufferGeometry()
    this.pos=new T.BufferAttribute(new Float32Array(capacity*3),3)
    this.rgba=new T.BufferAttribute(new Float32Array(capacity*4),4)
    this.index=new T.BufferAttribute(new Uint16Array(capacity*3),1)
    this.attributes=[this.pos,this.rgba,this.index]
    for(const a of this.attributes)a.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',this.pos);geo.setAttribute('color',this.rgba);geo.setIndex(this.index)
    const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false,forceSinglePass:true})
    this.mesh=new T.Mesh(geo,mat)
    this.mesh.name='fx-weapon-ribbons';this.mesh.frustumCulled=false;this.mesh.renderOrder=1
    this.color=new T.Color()
    root.add(this.mesh)
    this.begin();this.flush()
  }
  begin(){this.vertices=this.indices=0}
  start(segments,color){
    if(this.vertices+(segments+1)*2>this.capacity)return false
    this.color.set(color);this.base=this.vertices
    return true
  }
  edge(a,b,intensity,tail=0){
    const i=this.vertices,c=this.color
    this.pos.setXYZ(i,a.x,a.y,a.z);this.pos.setXYZ(i+1,b.x,b.y,b.z)
    this.rgba.setXYZW(i,c.r,c.g,c.b,intensity);this.rgba.setXYZW(i+1,c.r,c.g,c.b,tail)
    this.vertices+=2
    if(i===this.base)return
    const k=this.indices,m=this.index.array
    m[k]=i-2;m[k+1]=i;m[k+2]=i-1
    m[k+3]=i-1;m[k+4]=i;m[k+5]=i+1;this.indices+=6
  }
  flush(){
    this.mesh.visible=!!this.indices
    this.mesh.geometry.setDrawRange(0,this.indices)
    if(this.indices)for(const a of this.attributes){
      a.clearUpdateRanges()
      a.addUpdateRange(0,a===this.index?this.indices:this.vertices*a.itemSize)
      a.needsUpdate=true
    }
  }
  clear(){this.begin();this.flush()}
}

export class Ballistics extends Strips{
  constructor(world,capacity=12288){
    super(world,capacity)
    this.d=new T.Vector3();this.x=new T.Vector3();this.y=new T.Vector3()
    this.a=new T.Vector3();this.b=new T.Vector3();this.c=new T.Vector3()
    this.radial=new T.Vector3();this.cross=new T.Vector3()
    this.barrel=new T.Vector3()
    this.clear()
  }
  clear(){
    super.clear()
    this.ready=false;this.ads=0;this.adsTracers=false;this.gun=-1
  }
  setBarrel(pos,ads,adsTracers,gun){
    this.ready=finitePoint(pos)
    if(this.ready)this.barrel.copy(pos)
    this.ads=unit(ads);this.adsTracers=!!adsTracers;this.gun=gun
  }
  axis(start,end){
    this.d.subVectors(end,start)
    const length=this.d.length()
    if(length<.001)return 0
    this.d.multiplyScalar(1/length)
    this.x.crossVectors(this.d,Math.abs(this.d.y)>.98?east:up).normalize()
    this.y.crossVectors(this.x,this.d)
    return length
  }
  polar(angle){return this.radial.copy(this.x).multiplyScalar(Math.cos(angle)).addScaledVector(this.y,Math.sin(angle))}
  ring(center,r,width,color,k,phase=0,arc=tau,steps=24){
    if(!this.start(steps,color))return
    for(let i=0;i<=steps;i++){
      const u=i/steps,rad=this.polar(phase+u*arc)
      this.a.copy(center).addScaledVector(rad,r)
      this.b.copy(center).addScaledVector(rad,r-width)
      this.edge(this.a,this.b,arc===tau?k:k*Math.sin(u*Math.PI))
    }
  }
  // Projectiles originate at the eye on the server. Reproject only the
  // player's muzzle segment, never the impact or a reflected leg.
  ray(f,fade,t,cam,high){
    const {weapon,mode,color}=f
    if(!(weapon>=12)&&mode!=='scatter'&&mode!=='blade-rain'&&mode!=='charge'&&mode!=='tether')return false
    const local=f.local&&this.ready
    if(local&&(this.ads>=.86&&!this.adsTracers||this.gun!==weapon))return true
    if(local&&(mode==='tether'||!f.reprojected)){
      // Keep the muzzle in front of the impact at point-blank range. A
      // depth-only change preserves its projection over the weapon mesh.
      const depth=cam.position.distanceTo(this.barrel)
      const ratio=Math.min(1,.68*cam.position.distanceTo(f.b)/Math.max(.001,depth))
      f.a.lerpVectors(cam.position,this.barrel,ratio);f.reprojected=true
      // Two authoritative pistol shots can arrive in one snapshot. Mirror
      // only the earlier one if its hand differs from the current pose.
      if(mode==='twin'&&(f.hand===-1||f.hand===1)){
        const right=this.cross.copy(east).applyQuaternion(cam.quaternion)
        const lateral=this.c.subVectors(f.a,cam.position).dot(right)
        if(lateral*f.hand<0)f.a.addScaledVector(right,-2*lateral)
      }
    }
    const origin=f.a,end=f.b
    const length=this.axis(origin,end)
    if(!length)return true
    const visibility=local?1-.62*this.ads:1
    const {a,b,c,d,x,y}=this
    const u=1-fade
    if(weapon>=12){
      this.skirmish(f,cam,length,u,fade*visibility,high)
      return true
    }
    if(mode==='charge'||mode==='tether'){
      const beam=mode==='tether',level=unit(beam?f.heat:f.charge)
      const k=visibility*(beam?Math.min(1,fade*4):fade)
      const radius=Math.min(length*.06,beam?.078+.145*level:.08+.19*level)
      // Crossed core ribbons and two coils with opposing phase. Heat opens
      // the gap and broadens the white filament without faking extra reach.
      const n=high?36:18
      for(let strand=0;strand<4;strand++){
        const core=strand<2
        if(!this.start(n,core?0xedffff:f.vent?0xffcc66:color))break
        for(let i=0;i<=n;i++){
          const s=i/n,profile=Math.sin(Math.PI*s)
          const phase=(beam?t*13:u*3.4)+s*(beam?13:19)+strand*Math.PI
          const radial=this.polar(phase)
          c.lerpVectors(origin,end,s)
          if(beam){
            const sway=radius*.97*profile
            c.addScaledVector(x,sway*Math.cos(phase*2+t*3))
            c.addScaledVector(y,sway*Math.sin(phase*2+t*5))
          }
          if(core){
            const side=strand?x:y,w=radius*(.2+.1*level)*(.42+.58*profile)
            a.copy(c).addScaledVector(side,w);b.copy(c).addScaledVector(side,-w)
            this.edge(a,b,k*.84,k*.84)
          }else{
            const r=radius*(.23+.77*profile)
            a.copy(c).addScaledVector(radial,r)
            b.copy(c).addScaledVector(radial,-r*.27)
            this.edge(a,b,k*(.61+.37*level),.05*k)
          }
        }
      }
      const total=beam?2:level>.9?5:2
      for(let i=0;i<total;i++){
        const z=beam?(t*2.6+i/total)%1:(.06+.15*i+.14*u)
        c.lerpVectors(origin,end,z)
        const r=beam?radius*.96:radius*(1.13+u*3.35)
        this.ring(c,r,r*(beam?.45:.17),color,k*(beam?.65:.89),0,tau,high?24:12)
      }
      return true
    }
    if(mode==='scatter'||mode==='blade-rain'){
      const blade=mode==='blade-rain',width=Math.min(length*.043,blade?.21:.057)
      this.cross.subVectors(cam.position,origin).cross(d)
      if(this.cross.lengthSq()<1e-7)this.cross.copy(x)
      this.cross.normalize()
      // Each incandescent streak ends on its own sampled pellet. Keep the
      // projected fan close to the muzzle even when shooting at the horizon.
      const z=blade?length:Math.min(length,16)*(.3+.7*Math.min(1,u*2.8))
      for(let j=0;j<2;j++){
        if(!this.start(4,j?0xfff7d8:color))break
        for(let i=0;i<=4;i++){
          const s=i/4,q=(1-s)*(.62+.38*Math.sin(s*Math.PI)),w=width*(j?.25:1)*q
          c.copy(origin).addScaledVector(d,z-s*Math.min(z,blade?5:11))
          if(blade)c.addScaledVector(y,-q*.24)
          a.copy(c).addScaledVector(this.cross,w);b.copy(c).addScaledVector(this.cross,-w)
          this.edge(a,b,fade*visibility*(1-s),fade*visibility*(1-s))
        }
      }
      return true
    }
    return false
  }
  skirmish(f,cam,length,u,k,high){
    const {a,b,c,d,cross,x,y}=this
    const {mode,weapon,color}=f
    const recall=mode==='swarm',arrow=weapon===14,barrage=weapon===15,split=weapon===17
    const hue=split&&f.hand===-1?0x5cfaff:color
    const ember=weapon===16
    const width=Math.min(.065*length,ember?.093:barrage?.11:arrow?.084:split?.045:.055)
    // Whorls and feather barbs stay on the confirmed segment. Only the
    // retrieval trail bows away between two actual swarm endpoints.
    cross.subVectors(cam.position,f.a).cross(d)
    if(cross.lengthSq()<1e-6)cross.copy(x)
    cross.normalize()
    const travel=recall?Math.min(1,u*1.7+.14):1
    const n=high?16:10
    const side=split&&f.hand===-1?-1:1
    const bend=recall?Math.min(.69,length*.17):0
    for(let j=0;j<2;j++){
      if(!this.start(n,j?0xffffff:hue))return
      for(let i=0;i<=n;i++){
        const s=i/n,phase=s*31-u*18,alpha=1-s
        const z=travel*length*(1-s)
        c.copy(f.a).addScaledVector(d,z)
        if(bend)c.addScaledVector(y,Math.sin(Math.PI*z/length)*bend)
        if(ember)c.addScaledVector(x,width*.86*Math.sin(phase)*Math.sin(s*Math.PI))
        if(split)c.addScaledVector(x,side*width*1.45*Math.sin(s*2*tau)*Math.sin(s*Math.PI))
        const shape=barrage?Math.sin(s*Math.PI):ember?.4+.6*Math.abs(Math.sin(phase)):.87
        const w=width*shape*(j?.28:1)
        a.copy(c).addScaledVector(cross,w);b.copy(c).addScaledVector(cross,-w)
        const power=k*(j?.65:.92)*(.36+.64*alpha)
        this.edge(a,b,power,j?power:.04)
      }
    }
    if(arrow){
      // Split diamond fletching and a faceted frost head. Only a fully
      // drawn longbow leaves the game-state wire rendered in WeaponFields.
      const thick=width*(1.5+unit(f.charge))
      for(let j=0;j<3;j++){
        if(!this.start(2,hue))return
        const radial=this.polar(tau*j/3+u*2)
        this.edge(f.b,f.b,k)
        const r=Math.min(.52,length*.13)
        c.copy(f.b).addScaledVector(d,-r)
        a.copy(c).addScaledVector(radial,thick)
        this.edge(a,c,k,k*.38)
        c.addScaledVector(d,-r);this.edge(c,c,k)
      }
      this.ring(f.b,thick*(1+u*2),thick*.48,hue,k,Math.PI/4,tau,4)
    }else if(weapon===12||weapon===13||ember){
      c.lerpVectors(f.a,f.b,travel)
      const r=width*(2.4+u*3)
      this.ring(c,r,width*1.7,hue,k,u*4,tau,weapon===12?6:ember?4:12)
    }else if(barrage){
      // The edge sends a second crescent along the same line.
      c.lerpVectors(f.a,f.b,.38+.62*u)
      this.ring(c,width*1.53,width*.81,hue,k,.38,2.32,8)
    }else if(split){
      c.lerpVectors(f.a,f.b,.32+.68*u)
      this.ring(c,width*2.2,width*.93,hue,k,u*tau*side,4.9,8)
    }
  }
  projectile(trace,history,color,t,fade,high){
    const {mode}=trace
    if(!history||!Number.isFinite(trace.id)||mode!=='return'&&mode!=='lob'&&mode!=='homing'&&mode!=='flak')return
    const {a,b,c,x,y,d}=this
    const prev=history.count>1&&history.p[history.count-2]
    if(!prev||!this.axis(prev,trace)){d.set(0,0,-1);x.copy(east);y.copy(up)}
    if(mode==='return'){
      // Canted crescent. Taper both ends and sweep a second edge behind the
      // leading one so the cut stays visible when viewed along the flight.
      const angle=.38*Math.sin(t*8+trace.id)+.38
      this.cross.copy(this.polar(angle))
      const n=high?26:14
      for(let j=0;j<2;j++){
        if(!this.start(n,j?0xf0ffff:color))break
        for(let i=0;i<=n;i++){
          const s=2*i/n-1,k=1-s*s
          a.copy(trace).addScaledVector(this.cross,s*1.52*fade)
            .addScaledVector(d,(.14-s*s*.91-j*.06)*fade).addScaledVector(y,-s*s*.33*fade)
          b.copy(a).addScaledVector(d,-(j?.16:.71)*k*fade).addScaledVector(y,(j?.05:.26)*k*fade)
          this.edge(a,b,k*fade*(j?1:.89),j?.22*fade:0)
        }
      }
    }else if(mode==='lob'){
      const pulse=1+.14*Math.sin(t*29)
      if(trace.well){
        // A planted orb winds inward. No area marker for the airborne shell.
        for(let j=0;j<3;j++){
          const n=high?24:12
          if(!this.start(n,j===0?0xffb36e:color))break
          for(let i=0;i<=n;i++){
            const u=i/n,theta=j*tau/3+t*7+u*3.1,r=2.5*(1-u)+.2
            const dx=Math.cos(theta),dz=Math.sin(theta),lift=.12+u*.32
            a.set(trace.x+dx*r,trace.y+lift,trace.z+dz*r)
            b.set(trace.x+dx*(r+.27),trace.y+lift+.11,trace.z+dz*(r+.27))
            this.edge(a,b,u*.82)
          }
        }
      }
      this.ring(trace,.34*fade*pulse,.16*fade,color,1.25*fade)
      for(let j=0;j<3;j++)this.ring(trace,.49*fade,.12*fade,0xffb851,fade,t*9+j*tau/3,1.7,12)
      // Corkscrew exhaust follows the recorded ballistic trajectory.
      if(history.count<2||!this.start(history.count-1,color))return
      for(let i=0;i<history.count;i++){
        const s=i/(history.count-1),p=history.p[i]
        a.copy(p).addScaledVector(this.polar(i*.94-t*17),(.17+.18*(1-s))*fade)
        this.edge(a,p,s*fade)
      }
    }else{
      // Three orbiting throwing blades, each with its own split tail.
      for(let j=0;j<3;j++){
        const theta=t*8+j*tau/3
        c.copy(trace).addScaledVector(this.polar(theta),.28*fade)
        this.cross.crossVectors(d,this.radial)
        if(!this.start(3,j?color:0x63edff))break
        for(let i=0;i<=3;i++){
          const w=i===1?.114:i===2?.056:0
          a.copy(c).addScaledVector(d,(.35-i*.26)*fade).addScaledVector(this.radial,(.1-i*.064)*fade)
            .addScaledVector(this.cross,(.19-i*.167+w)*fade)
          b.copy(a).addScaledVector(this.radial,-w*fade).addScaledVector(this.cross,-w*fade)
          this.edge(a,b,fade*(1-i*.22),fade*(1-i*.22))
        }
      }
    }
  }
  sigils(mob,player,cam,t){
    const stacks=mob.sigils?.[player.id]
    if(!Number.isInteger(stacks)||stacks<1||!mob.hp||mob.cloaked)return
    const {a,b,c}=this
    c.set(mob.x,mob.y+(mob.kind==='titan'?3.2:1.08),mob.z)
    if(!this.axis(c,cam.position))return
    for(let i=0;i<Math.min(stacks,3);i++){
      const angle=i*tau/3+t*1.6
      this.ring(c,.72,.13,0x55ecff,.95,angle-.75,1.5,12)
      if(!this.start(2,0xa6ffff))break
      for(let j=-1;j<=1;j++){
        const rad=this.polar(angle+j*.14)
        a.copy(c).addScaledVector(rad,j?.8:.96);b.copy(c).addScaledVector(rad,j?.8:.68)
        this.edge(a,b,1,.68)
      }
    }
  }
}

// Sample the actual animated tip in hand-camera space. This keeps the slash
// aligned through recoil, camera bob, unusual aspect ratios and frame hitches.
export class HandTrail extends Strips{
  constructor(hands){
    super(hands,160)
    this.tip=Array.from({length:20},()=>new T.Vector3())
    this.grip=Array.from({length:20},()=>new T.Vector3())
    this.at=new Float64Array(20)
    this.a=new T.Vector3();this.b=new T.Vector3()
    this.clear()
  }
  clear(){super.clear();this.age=1;this.count=this.next=0}
  fire(){this.clear();this.age=0}
  draw(pos,dt,gun,color,ads){
    this.begin()
    if(this.age<.35&&ads<.86&&finitePoint(pos)){
      if(gun===9){
        const i=this.next,u=unit(this.age/.185),s=u*u*(3-2*u)
        if(this.age<.225){
          this.tip[i].copy(pos)
          this.grip[i].set(.25-s*.34,-.21,-.56)
          this.at[i]=this.age
          this.count=Math.min(this.tip.length,this.count+1)
          this.next=(i+1)%this.tip.length
        }
        if(this.count>=2)for(let j=0;j<2;j++){
          this.start(this.count-1,j?0xffffff:color)
          for(let q=this.count;q>0;q--){
            const index=(this.next-q+this.tip.length)%this.tip.length
            const fade=(1-unit((this.age-this.at[index])/.125))**2*(1-ads)
            const tip=this.tip[index]
            this.a.lerpVectors(tip,this.grip[index],j?.064:.69)
            this.edge(tip,this.a,fade*(j?.8:.49))
          }
        }
      }else if(gun===6){
        const k=1-unit(this.age/.27),r=.15-.087*k
        for(let i=0;i<3;i++){
          this.start(12,color)
          for(let j=0;j<=12;j++){
            const theta=i*tau/3+j*.12+this.age*7
            const x=Math.cos(theta),y=Math.sin(theta)
            this.a.set(pos.x+x*r,pos.y+y*r,pos.z-.03)
            this.b.set(pos.x+x*r*.74,pos.y+y*r*.74,pos.z-.1)
            this.edge(this.a,this.b,k*(1-ads)*Math.sin(j*Math.PI/12))
          }
        }
      }
    }
    this.age+=dt;this.flush()
  }
}
