import * as T from 'three'

// Material tokens pair an atlas tile with a linear tint. Faces are packed directly
// into one indexed mesh, including their local UVs and the weight for wind motion.
export const limestone=[0,0xffefd0], sandstone=[1,0xffedcf], scarlet=[2,0xffeee0],
  sand=[3,0xffedcf], lazuli=[4,0xe2f8ff], bronze=[5,0xffdeb7], gold=[6,0xffecd0],
  bone=[7,0xfff4dd], black=[5,0x777681], turquoise=[4,0x88fff1,1.4],
  ribbon=[7,0x078b9a], ash=[0,0x69504b], rosy=[1,0xd7a283],
  amber=[8,0xffab3b,2.35], celadon=[8,0x47ffe5,2.35]
export const PI=Math.PI,TAU=PI*2
export const at=(x,y,z,r,a)=>[x+Math.cos(a)*r,y+Math.sin(a)*r,z]
export function dice(seed) {
  let bits=seed>>>0
  return ()=>{bits=(1664525*bits+1013904223)>>>0; return bits/4294967296}
}
const cache=new Map()
function pigment(style){
  const hex=Array.isArray(style)?style[1]:style
  if(!cache.has(hex))cache.set(hex,new T.Color(hex))
  return cache.get(hex)
}
const A=new T.Vector3(),B=new T.Vector3(),N=new T.Vector3()
const shade=(s,k)=>Array.isArray(s)?[s[0],s[1],(s[2]??1)*k]:[-1,s,k]
export {shade}
const origin=[0,0,0]
const uvUnit=[0,0,1,1]

export class Masonry {
  constructor({packed=false}={}){
    this.coords=[]
    this.normals=[]
    // Large static batches never edit tint or brush after authoring. Stage
    // those in GPU precision, keeping transformed points/normals as doubles.
    this.tint=packed?new Float32Array(0):[]
    this.uv=packed?new Float32Array(0):[]
    this.triangles=[]
  }
  // Quad vertices run along a row, then back along the second row.
  // With double-sided shading, the same face can be reused for mirrored structures.
  face(style,a,b,c,d=null,upper=1,lower=upper,uv=uvUnit,wind=0,wind2=wind){
    A.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    B.set(c[0]-a[0],c[1]-a[1],c[2]-a[2])
    N.crossVectors(A,B).normalize()
    const {r,g,b:blue}=pigment(style)
    const tile=Array.isArray(style)?style[0]:-1
    const times=Array.isArray(style)?style[2]??1:1
    const p0=upper*times,p1=lower*times
    const [u,v,U,V]=uv
    const i=this.coords.length/3
    this.coords.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2])
    this.normals.push(N.x,N.y,N.z,N.x,N.y,N.z,N.x,N.y,N.z)
    if(this.tint instanceof Float32Array){
      if((i+4)*3>this.tint.length){
        const n=Math.max(8192,this.tint.length/3*2)
        const colors=new Float32Array(n*3),brush=new Float32Array(n*4)
        colors.set(this.tint);brush.set(this.uv)
        this.tint=colors;this.uv=brush
      }
      for(let j=0;j<(d?4:3);j++){
        const k=3*(i+j),l=4*(i+j),f=j<2?p0:p1
        this.tint[k]=r*f;this.tint[k+1]=g*f;this.tint[k+2]=blue*f
        this.uv[l]=j===1||j===2?U:u;this.uv[l+1]=j<2?v:V
        this.uv[l+2]=tile;this.uv[l+3]=j<2?wind:wind2
      }
    }else{
      this.tint.push(r*p0,g*p0,blue*p0,r*p0,g*p0,blue*p0,r*p1,g*p1,blue*p1)
      this.uv.push(u,v,tile,wind,U,v,tile,wind,U,V,tile,wind2)
      if(d){this.tint.push(r*p1,g*p1,blue*p1);this.uv.push(u,V,tile,wind2)}
    }
    this.triangles.push(i,i+1,i+2)
    if(d){
      this.coords.push(d[0],d[1],d[2])
      this.normals.push(N.x,N.y,N.z)
      this.triangles.push(i,i+2,i+3)
    }
  }
  // Corners are clipped in the XZ plane. Dimensions are full width, height, depth.
  block(style,x,y,z,w,h,d,yaw=0,bevel=0,taper=1){
    const a=w*.5,c=d*.5,s=Math.sin(yaw),o=Math.cos(yaw)
    const k=Math.min(a*.95,c*.95,bevel)
    const loop=k>0?[[-a+k,c],[a-k,c],[a,c-k],[a,-c+k],[a-k,-c],[-a+k,-c],[-a,-c+k],[-a,c-k]]:
      [[-a,c],[a,c],[a,-c],[-a,-c]]
    const top=[],base=[]
    for(const [i,j] of loop){
      const u=i*o+j*s,v=j*o-i*s
      top.push([x+u*taper,y+h*.5,z+v*taper]);base.push([x+u,y-h*.5,z+v])
    }
    this.connect(style,top,base,true,k?2:1)
    if(k){
      for(const ring of [top,base]){
        const center=ring===top?1:.61
        this.face(style,ring[0],ring[1],ring[4],ring[5],center)
        for(const i of [1,5])this.face(style,ring[i],ring[i+1],ring[i+2],ring[(i+3)%8],center)
      }
    }else{
      this.face(style,...top)
      this.face(style,...base.map((_,i)=>base[3-i]),.6)
    }
  }
  connect(style,top,base,closed=true,skip=0,repeat=1){
    for(let i=0,n=top.length;i<n-(closed?0:1);i++){
      const j=(i+1)%n
      const bevel=skip&&i%skip!==0
      this.face(style,top[i],top[j],base[j],base[i],bevel?.85:1,bevel?.73:.88,
        skip?(bevel?[.41,0,.6,1]:uvUnit):[repeat*i/n,0,repeat*(i+1)/n,1])
    }
  }
  lid(style,ring,center,light=1){
    for(let i=0;i<ring.length;i++)this.face(style,ring[i],ring[(i+1)%ring.length],center,null,light,light)
  }
  // Horizontal bands describe the radius at each local height.
  profile(style,x,y,z,rows,n=12,spin=0,caps=true){
    let last
    for(let i=0;i<rows.length;i++){
      const [dy,rx,rz=rx,dx=0,dz=0]=rows[i],row=[]
      for(let k=0;k<n;k++){
        const a=TAU*k/n+spin
        row.push([x+dx+rx*Math.sin(a),y+dy,z+dz+rz*Math.cos(a)])
      }
      if(last){
        const height=Math.abs(rows[i-1][0]-dy)
        const repeats=style[0]===4?Math.min(n,Math.max(1,Math.round(4.6*rx/Math.max(.12,height)))):1
        this.connect(style,row,last,true,0,repeats)
      }
      if(caps&&(!i||i===rows.length-1))this.lid(style,row,[x+dx,y+dy,z+dz],i?1:.62)
      last=row
    }
  }
  drum(style,x,y,z,r,h,n=12,taper=1,depth=r,yaw=0){
    this.profile(style,x,y,z,[[-h*.5,r,depth],[h*.5,r*taper,depth*taper]],n,yaw)
  }
  strut(style,a,b,r,endRadius=r,n=6,caps=true){
    const axis=A.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
    if(!axis.lengthSq())return
    const i=B.set(0,1,0)
    if(Math.abs(axis.y)>.93)i.set(1,0,0)
    i.cross(axis).normalize()
    const j=N.crossVectors(axis,i)
    const base=[],top=[]
    for(let k=0;k<n;k++){
      const f=TAU*(k+.5)/n,s=Math.sin(f),c=Math.cos(f)
      const x=c*i.x+s*j.x,y=c*i.y+s*j.y,z=c*i.z+s*j.z
      base.push([a[0]+r*x,a[1]+r*y,a[2]+r*z])
      top.push([b[0]+endRadius*x,b[1]+endRadius*y,b[2]+endRadius*z])
    }
    this.connect(style,top,base)
    if(caps){this.lid(style,top,b);this.lid(style,base,a,.72)}
  }
  // An arc is a solid segment in a vertical XY plane, with a top and side bevel.
  arc(style,x,y,z,ri,ro,depth,start=0,end=TAU,steps=48){
    const point=(a,r,h)=>at(x,y,z+h*depth*.5,r,a)
    let prev
    for(let i=0;i<=steps;i++){
      const a=start+(end-start)*i/steps
      const row=[point(a,ri,1),point(a,ro,1),point(a,ro,-1),point(a,ri,-1)]
      if(prev){
        for(let k=0;k<4;k++){
          const j=(k+1)%4
          const f=k===3?.72:k===1?1:.94
          this.face(style,prev[k],row[k],row[j],prev[j],f,f,[((i-1)%4)*.25,0,((i-1)%4+1)*.25,1])
        }
      }
      if((i===0||i===steps)&&end-start<TAU-.001)this.face(style,...row,.8)
      prev=row
    }
  }
  // Shallow carved emblem or chipped slab, defined by a convex outline.
  relief(style,points,offset,center=origin){
    const back=points.map(p=>[p[0]-offset[0],p[1]-offset[1],p[2]-offset[2]])
    this.connect(style,points,back)
    if(center===origin){
      for(let i=2;i<points.length;i++){
        this.face(style,points[0],points[i-1],points[i])
        this.face(style,back[0],back[i],back[i-1],null,.8)
      }
    }else{
      this.lid(style,points,center)
      this.lid(style,back,center.map((v,k)=>v-offset[k]),.8)
    }
  }
  mesh(material,name,cast=false,receive=cast){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.coords,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    // Float32BufferAttribute copies exactly the populated prefix, so no
    // spare staging capacity is retained by the scene or sent to WebGL.
    const n=this.coords.length/3
    const colors=this.tint instanceof Float32Array?this.tint.subarray(0,n*3):this.tint
    const brush=this.uv instanceof Float32Array?this.uv.subarray(0,n*4):this.uv
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('brush',new T.Float32BufferAttribute(brush,4))
    g.setIndex(this.triangles);g.computeBoundingSphere()
    g.boundingSphere.radius+=1.6
    const mesh=new T.Mesh(g,material)
    mesh.name=name
    mesh.castShadow=cast
    mesh.receiveShadow=receive
    return mesh
  }
}
