import * as T from 'three'
import {primeMetal,atlas as tex,loaded} from '../metal.js'
export {primeMetal}

// Artwork and the bones are described in the same local coordinate systems.
// Pack the whole character, including chains and fabric, into one indexed skin.
// Only the skeleton and animation uniforms vary across members of a pack.
export const TAU=Math.PI*2, sides=[-1,1]
const vec=(p)=>new T.Vector3(...p)
const {sin,cos,PI}=Math
const paint=(color,tile,rough,metal,weight,light=0)=>({
  color:new T.Color(color).toArray(),tile,surface:[rough,metal,weight,light]
})
export const black=paint(0x1e1d30,1,.47,.34,.54)
export const steel=paint(0x504b59,1,.38,.58,.71)
export const leather=paint(0x53251f,1,.72,.11,.29)
export const bronze=paint(0x9d532c,2,.42,.54,.66)
export const gold=paint(0xeb9f43,2,.34,.54,.76)
export const pale=paint(0xffdc89,2,.29,.44,.55)
export const bone=paint(0xffe7b6,3,.47,.17,.68)
export const jade=paint(0x106069,1,.37,.31,.51)
export const azur=paint(0x318e91,1,.29,.43,.52)
export const glyph=paint(0x18797a,0,.41,.37,.91)
export const crimson=paint(0xad1e1a,1,.71,.06,.34)
export const silk=paint(0xe4411c,1,.73,.08,.15)
export const fire=paint(0xff4310,2,.36,.19,0,1.13)
export const coal=paint(0xfe2404,1,.33,.13,0,.50)
export const sun=paint(0xffad32,2,.29,.18,0,2.1)
export const white=paint(0xffeaaa,3,.31,.11,0,2.8)

// A single programmable material provides worn metal, ceramic, cloth and
// glowing channels. Texture samples are local to their padded atlas tile.
function armour(uniform,phase,veil,element,heraldry){
  primeMetal()
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
  m.name='Sunforge · lacquer, gold and fire'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{forgedMetal:tex,atlasReady:loaded,spark:uniform,morphTime:phase,veil,elementState:element,heraldry})
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec4 alloy;
        varying vec4 vAlloy;
        varying vec2 vMetal;
        varying vec3 vBone;`)
      .replace('#include <skinning_vertex>',`#include <skinning_vertex>
        vAlloy=alloy; vMetal=uv; vBone=transformed;`)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform sampler2D forgedMetal;
        uniform float atlasReady;
        uniform float veil;
        uniform vec4 spark;
        uniform vec3 morphTime;
        uniform vec4 elementState;
        uniform vec4 heraldry;
        varying vec4 vAlloy;
        varying vec2 vMetal;
        varying vec3 vBone;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(veil>.01){
          float speck=fract(.7548777*floor(gl_FragCoord.x*.5)+.5698403*floor(gl_FragCoord.y*.5));
          if(speck<veil)discard;
        }
        vec3 patina=texture2D(forgedMetal,vMetal).rgb;
        vec3 enamel=diffuseColor.rgb;
        vec3 coat=patina*vec3(1.65,1.66,1.71);
        if(vMetal.x>.5){
          // Deep fluted titanium, or finely crackled ivory.
          float brush=clamp(14.2*patina.g+.21,.25,1.77);
          coat=vMetal.y>.5?enamel*brush:patina*vec3(1.23,1.24,1.21);
        }else if(vMetal.y<.5)coat=enamel*(patina.r*1.84+.26);
        diffuseColor.rgb=mix(enamel,coat,atlasReady*vAlloy.z);
        // The shader receives linear enamel, never a multiply over the old
        // orange texture. Keep seams dark, highlights silver and the lens hot.
        float livery=0.;
        if(heraldry.w>0.){
          float plate=max(enamel.r,max(enamel.g,enamel.b));
          float seam=smoothstep(.025,.17,plate);
          float trim=smoothstep(.47,.81,enamel.r)*(1.-smoothstep(.12,.49,vAlloy.w));
          float hot=smoothstep(1.5,2.8,vAlloy.w);
          float wear=clamp(.76+dot(patina,vec3(.38,.31,.21)),.75,1.24);
          livery=seam*(1.-trim*.91)*(1.-hot*.84);
          vec3 dye=heraldry.rgb*(.08+.87*sqrt(plate))*wear;
          vec3 alloyTrim=vec3(.76,.86,.97)*(.32+.57*plate)*wear;
          diffuseColor.rgb=mix(diffuseColor.rgb,alloyTrim,trim*.9);
          diffuseColor.rgb=mix(diffuseColor.rgb,dye,.95*livery);
          enamel=mix(enamel,heraldry.rgb,.9*livery);
        }
        float abrasion=clamp(4.8*(patina.r-patina.b)*.3+.22,.0,1.);
        // Sparse local patches, not a replacement skin. Lenses and existing
        // luminous inlays are excluded so a status never invents a weak point.
        vec3 status=clamp(elementState.xyz,0.,1.);
        status/=max(1.,status.x+status.y+status.z);
        float localEmber=0.,localShock=0.,localFrost=0.;
        // Uniform branches avoid procedural work on unmarked packs.
        if(status.x+status.y+status.z>.001){
          float clock=elementState.w;
          float statusPatch=smoothstep(.63,.86,.5+.5*sin(vBone.x*6.1+sin(vBone.z*5.3))*cos(vBone.y*5.7+vBone.z*3.7));
          statusPatch*=1.-smoothstep(.05,.5,vAlloy.w);
          if(status.x>.001){
            float flow=.5+.5*sin(vBone.y*16.-clock*4.8+vBone.z*7.+sin(vBone.x*12.)*.8);
            localEmber=statusPatch*status.x*smoothstep(.67,.95,flow);
          }
          if(status.y>.001){
            float vein=abs(fract(vBone.x*3.4+vBone.y*2.6+sin(vBone.z*9.)*.19)-.5);
            float branch=abs(fract(vBone.z*4.1-vBone.y*3.7+sin(vBone.x*11.)*.13)-.5);
            localShock=statusPatch*status.y*(1.-smoothstep(.018,.065,min(vein,branch)))*(.65+.35*sin(clock*6.+vBone.y*3.));
          }
          if(status.z>.001){
            vec2 cell=abs(fract(vBone.xy*9.+vBone.z*2.)-.5);
            float crystal=1.-smoothstep(.018,.09,abs(cell.x+cell.y-.36));
            localFrost=statusPatch*status.z*crystal;
          }
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.18,.035),localEmber*.12);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.86,.93),localFrost*.22);
        // Elite hulls have an amber-gilt edge under the regular enamel.
        if(heraldry.w==0.&&enamel.g>enamel.r*1.35)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.21,.035),.37*spark.z);
        if(morphTime.x<1.||morphTime.y>0.){
          // A warm advancing edge on assembly and a retreating one on death.
          // The silhouette remains visible and shootable during assembly.
          float u=vBone.y/morphTime.z+.026*sin(vBone.x*23.)+.037*cos(vBone.z*21.);
          float band=1.-smoothstep(.004,.072,abs(u-1.27*morphTime.x+.07));
          float cooling=smoothstep(.12,.77,morphTime.y);
          float ember=1.-smoothstep(.021,.092,abs(u+1.38*morphTime.y-1.34));
          float heat=morphTime.x<1.?band:ember;
          totalEmissiveRadiance+=vec3(1.76,.33,.028)*heat;
          diffuseColor.rgb*=1.-cooling*.65;
        }`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vAlloy.x+(.44-abrasion)*vAlloy.z*.32+localFrost*.14,.24,.94);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vAlloy.y;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        vec3 viewDir=normalize(vViewPosition);
        float rim=pow(1.0-max(dot(viewDir,normal),.0),3.0);
        float reflection=reflect(-viewDir,normal).y;
        float sky=smoothstep(-.42,.63,reflection);
        float edge=pow(max(0.,1.-abs(reflection-.19)),22.);
        vec3 bounce=mix(vec3(.37,.16,.055),vec3(.44,.62,.77),sky);
        totalEmissiveRadiance+=bounce*(rim*.26+.081)*metalnessFactor*(.17+diffuseColor.rgb);
        totalEmissiveRadiance+=(edge*.32+rim*.11)*metalnessFactor*(.25+diffuseColor.rgb);
        totalEmissiveRadiance+=diffuseColor.rgb*.093;
        totalEmissiveRadiance+=heraldry.rgb*livery*heraldry.w*(.12+.26*rim);

        totalEmissiveRadiance+=enamel*vAlloy.w*(spark.w+spark.x*1.23);
        totalEmissiveRadiance+=vec3(1.,.14,.011)*rim*(spark.x*.51+spark.z*.28);
        totalEmissiveRadiance+=vec3(1.,.48,.21)*spark.y*(.134+rim*.79);
        totalEmissiveRadiance+=vec3(.72,.12,.015)*localEmber;
        totalEmissiveRadiance+=vec3(.18,.32,.75)*localShock;
        totalEmissiveRadiance+=vec3(.10,.18,.22)*localFrost;`)
  }
  return m
}

export function updateElementState(actor,pose,dt,time){
  const value=actor.elementUniform.value
  const step=Number.isFinite(dt)?Math.max(0,Math.min(.12,dt)):0
  const amount=Number.isFinite(pose.elementStrength)?T.MathUtils.clamp(pose.elementStrength,0,1):1
  const active=pose.phase!=='dead'&&(pose.hp??1)>0
  const rate=1-Math.exp(-12*step)
  value.x+=((active&&pose.element==='ember'?amount:0)-value.x)*rate
  value.y+=((active&&pose.element==='shock'?amount:0)-value.y)*rate
  value.z+=((active&&pose.element==='frost'?amount:0)-value.z)*rate
  if(Number.isFinite(time))value.w=((time%4096)+4096)%4096
}

const tint=new T.Color()
const at=(axis,x,y,z)=>axis==='z'?[x,-z,y]:axis==='x'?[y,-x,z]:[x,y,z]
const spow=(x,e)=>Math.sign(x)*Math.pow(Math.abs(x),e)

export class Forge {
  constructor(){
    this.nodes=[]
    this.byName={}
    this.xyz=[];this.uv=[];this.attr=[];this.col=[]
    this.idx=[];this.skin=[];this.weight=[]
    this.bone('base',null)
  }
  bone(name,parent='base',p=[0,0,0]){
    if(name in this.byName)throw Error('Duplicate bone '+name)
    const prev=parent===null?null:this.byName[parent]
    if(parent!==null&&!prev)throw Error('Unknown bone '+parent)
    const origin=vec(p)
    if(prev)origin.add(prev.origin)
    this.node={name,n:this.nodes.length,p,parent,origin}
    this.byName[name]=this.node;this.nodes.push(this.node)
    return name
  }
  on(name){
    this.node=this.byName[name]
    if(!this.node)throw Error('Unknown bone '+name)
  }
  // uv runs left to right, BOTTOM to TOP. Point arrays may have a fourth
  // entry for local occlusion and a fifth for blending across a cloth seam.
  put(p,m,u,v){
    const {origin:o,n}=this.node
    this.xyz.push(p[0]+o.x,p[1]+o.y,p[2]+o.z)
    this.uv.push(.5*(m.tile%2)+.009+.482*u,(m.tile<2?.5:0)+.009+.482*v)
    this.attr.push(...m.surface)
    tint.fromArray(m.color).multiplyScalar(p[3]??1)
    this.col.push(tint.r,tint.g,tint.b)
    const link=p[4]
    this.skin.push(n,link?this.byName[link[0]].n:0,0,0)
    this.weight.push(link?1-link[1]:1,link?link[1]:0,0,0)
  }
  grid(m,n,k,fn,reverse=false){
    const first=this.xyz.length/3
    for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/k,p=fn(u,v,i,j)
      this.put(p,m,p[5]??u,p[6]??v)
      if(!i||!j)continue
      const d=first+j*(n+1)+i,a=d-n-2,b=a+1,c=d-1
      if(reverse)this.idx.push(a,c,b,c,d,b)
      else this.idx.push(a,b,c,c,b,d)
    }
  }
  // A turned or hammered body. Rows are [height, half-width, half-depth,
  // lateral shift, depth shift, light]. The seam runs down the back.
  shell(m,rows,n=12,curve=1,axis='y'){
    this.grid(m,n,rows.length-1,(u,v,i,j)=>{
      const [h,w,d=w,x=0,z=0,l=1]=rows[j],a=(u-.5)*TAU
      const p=at(axis,x+w*spow(sin(a),curve),h,z-d*spow(cos(a),curve))
      p[3]=l
      return p
    },true)
  }
  orb(m,p,size,n=10,k=6){
    const [x,y,z]=p,[w,h=w,d=w]=typeof size==='number'?[size]:size
    this.grid(m,n,k,(u,v)=>{
      const a=TAU*(u-.5),b=PI*(v-.5),r=cos(b)
      return [x+w*r*sin(a),y+h*sin(b),z-d*r*cos(a),.79+.24*v]
    },true)
  }
  // Tubes follow the parallel transport of their basis. Each joint's optional
  // fourth coordinate overrides the radius, useful for a horn or a claw.
  path(m,points,r=.01,n=6){
    const vectors=points.map(p=>vec(p))
    let x,prior
    const frames=vectors.map((p,i)=>{
      const next=vectors[Math.min(vectors.length-1,i+1)]
      const dir=next.clone().sub(vectors[Math.max(0,i-1)]).normalize()
      if(!x)x=Math.abs(dir.z)<.9?new T.Vector3(0,0,-1):new T.Vector3(1,0,0)
      else x=x.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(prior,dir))
      x.addScaledVector(dir,-x.dot(dir)).normalize()
      const y=dir.clone().cross(x)
      prior=dir
      return {p,x,y}
    })
    this.grid(m,n,points.length-1,(u,v,i,j)=>{
      const {p,x,y}=frames[j],rad=points[j][3]??r
      return p.clone().addScaledVector(x,cos(u*TAU)*rad).addScaledVector(y,sin(u*TAU)*rad).toArray()
    })
  }
  rod(m,p,q,r,end=r,n=8){this.path(m,[[...p,r],[...q,end]],r,n)}
  ring(m,p,r,w,axis='z',n=28,k=5,start=0,arc=TAU){
    this.grid(m,n,k,(u,v)=>{
      const a=start+u*arc,b=v*TAU,j=r+w*cos(b)
      const t=at(axis,cos(a)*j,w*sin(b),-sin(a)*j)
      return [t[0]+p[0],t[1]+p[1],t[2]+p[2]]
    })
  }
  // Bevel and crown follow an arbitrary convex outline in 3D. Separate rings
  // keep a crisp facet between the abraded metal edge and the inset enamel.
  plate(m,outline,out,edge=gold,rim=.135){
    const n=outline.length
    const c=outline.reduce((v,a)=>v.add(vec(a)),new T.Vector3()).multiplyScalar(1/n)
    const inset=(i,f,t)=>{
      const p=vec(outline[i%n]).lerp(c,f)
      return [p.x+t*out[0],p.y+t*out[1],p.z+t*out[2]]
    }
    if(rim>0)this.grid(edge,n,1,(u,v,i,j)=>inset(i,j*rim,j*.64))
    // Keep the crest of embossed enamel readable even in the distant LOD.
    let min=Infinity,max=-Infinity,lo=Infinity,hi=-Infinity
    const tangent=vec(out).normalize()
    const ax=Math.abs(tangent.x)>.85?2:0,ay=Math.abs(tangent.y)>.85?2:1
    for(const pt of outline){
      min=Math.min(min,pt[ax]);max=Math.max(max,pt[ax])
      lo=Math.min(lo,pt[ay]);hi=Math.max(hi,pt[ay])
    }
    const start=this.xyz.length/3
    for(let i=0;i<=n;i++){
      const p=inset(i,i===n?1:rim,i===n?1:rim?.64:0)
      const u=(p[ax]-min)/(max-min||1),v=(p[ay]-lo)/(hi-lo||1)
      p[3]=i===n?1.13:.9
      this.put(p,m,u,v)
      if(i<n)this.idx.push(start+i,start+(i+1)%n,start+n)
    }
  }
  geometry(kind){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.col,3))
    geometry.setAttribute('alloy',new T.Float32BufferAttribute(this.attr,4))
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.skin,4))
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weight,4))
    geometry.setIndex(this.idx)
    geometry.computeVertexNormals()
    geometry.name='Auric '+kind
    return geometry
  }
  finish(kind,radius,height){
    const geometry=this.geometry(kind)
    const nodes=this.nodes
    const inverses=nodes.map(({origin:{x,y,z}})=>new T.Matrix4().makeTranslation(-x,-y,-z))
    return ()=>{
      const root=new T.Group()
      const uniform={value:new T.Vector4(0,0,0,1)}
      const phase={value:new T.Vector3(1,0,height)}
      const veil={value:0}
      const elementUniform={value:new T.Vector4(0,0,0,0)}
      const heraldry={value:new T.Vector4(0,0,0,0)}
      const mesh=new T.SkinnedMesh(geometry,armour(uniform,phase,veil,elementUniform,heraldry))
      mesh.name=kind+' · inlaid armour'
      root.name=kind
      mesh.castShadow=mesh.receiveShadow=true
      mesh.boundingSphere=new T.Sphere(new T.Vector3(0,height*.5,0),radius)
      root.add(mesh)
      const rig={}
      const list=nodes.map(({name,parent,p})=>{
        const b=rig[name]=new T.Bone()
        b.name=name;b.position.fromArray(p)
        ;(rig[parent]||mesh).add(b)
        return b
      })
      const skeleton=new T.Skeleton(list,inverses)
      mesh.bind(skeleton,new T.Matrix4())
      let disposed=false
      return {kind,root,mesh,rig,uniform,veil,elementUniform,heraldry,phaseUniform:phase,
        dispose(){
          if(disposed)return
          disposed=true
          mesh.material.dispose()
          skeleton.dispose()
          root.removeFromParent()
        }
      }
    }
  }
}

// A tapered, ribbed joint housing. Its axis runs from the local pivot down
// to -length on Y, as do all the two-link solves in the motion rig.
export function joint(f,length,w,metal=jade,lower=false){
  const a=length,r=w
  f.orb(black,[0,0,0],r*.86,9,5)
  f.shell(steel,[[-a,r*.5],[-a*.68,r*.59],[-a*.17,r*.68],[0,r*.45]],9,.83)
  for(const h of [.09,.18,.82,.91])
    f.shell(h===.09||h===.91?bronze:gold,[[-a*(h+.043),r*.72],[-a*h,r*.72]],9,.82)
  const d=lower?1:.89
  f.shell(metal,[[-a*.82,r*.62,r*.65,0,0,.51],[-a*.71,r*.88*d,r*.98,0,0,.98],
    [-a*.35,r*d,r*1.04],[-a*.25,r*.76,r*.88]],10,.68)
  f.plate(metal,[[-r*.76,-a*.27,-r*.68],[0,-a*.15,-r*.99],[r*.76,-a*.27,-r*.68],
    [r*.62,-a*.63,-r*.79],[0,-a*.91,-r*.81],[-r*.62,-a*.63,-r*.79]],
    [0,0,-r*.39],gold,.13)
  f.plate(lower?fire:pale,[[0,-a*.35,-r*1.31],[r*.16,-a*.43,-r*1.23],
    [0,-a*.68,-r*1.15],[-r*.16,-a*.43,-r*1.23]],[0,0,-.008],gold,0)
  for(const s of sides)f.rod(bronze,[s*r*.71,-a*.67,r*.18],[s*r*.72,-a*.22,r*.22],r*.13,r*.11,6)
}

export function iris(f,p,r,spokes=8,live=false){
  const [x,y,z]=p
  f.orb(black,p,[r*1.25,r*1.25,r*.55],live?16:12,live?7:5)
  f.ring(bronze,[x,y,z-r*.16],r*1.11,r*.155,'z',live?24:17,live?6:5)
  f.ring(pale,[x,y,z-r*.23],r*1.06,r*.055,'z',live?28:16,live?5:4)
  f.orb(live?coal:jade,[x,y,z-r*.30],[r,r,r*.56],live?14:11,live?6:5)
  f.ring(live?fire:bronze,[x,y,z-r*.57],r*.78,r*.125,'z',live?26:16,live?6:5)
  f.ring(black,[x,y,z-r*.72],r*.57,r*.093,'z',live?22:15,live?5:4)
  f.orb(live?sun:gold,[x,y,z-r*.67],[r*.50,r*.50,r*.30],12,5)
  f.orb(live?white:azur,[x,y,z-r*.89],[r*.25,r*.32,r*.11],9,4)
  for(let i=0;i<spokes;i++){
    const a=i*TAU/spokes
    const at=(s,d,t)=>[x+r*s*cos(a+t),y+r*s*sin(a+t),z-d*r]
    f.plate(i%2?gold:pale,[at(1.18,.29,-.096),at(1.19,.29,.096),at(.76,.72,0)],
      [0,0,-.04*r],gold,0)
  }
}

// Banner vertices are blended between adjacent links. Chains articulate
// independently of armour and the wave travels from the knot toward the tip.
export function ribbon(f,name,parent,p,len,w,segments=3,colour=crimson){
  const h=len/segments
  for(let j=0;j<segments;j++)f.bone(name+j,j?name+(j-1):parent,j?[0,-h,0]:p)
  for(let j=0;j<segments;j++){
    f.on(name+j)
    const strip=(left,right,m)=>f.grid(m,3,3,(u,v)=>{
      const a=left+(right-left)*u,t=(j+v)/segments
      const width=w*(1-.27*t+.086*sin(t*PI*1.46))
      return [a*width,-h*v-(j===segments-1?(1-Math.abs(a))*.75*w*v:0),
        .115*w*sin(a*3.6+t*5),.81+.26*cos(a*3.6+t*5),
        j<segments-1?[name+(j+1),v]:null]
    })
    strip(-.84,.84,colour);strip(-1,-.84,gold);strip(.84,1,gold)
  }
}
