import * as T from 'three'

// Tiling object-space wear field. Cloudy tarnish, directional gouges and
// tiny pits are packed into a single mipmapped texture shared by all rigs.
export function wear(){
  const n=256,mask=n-1,data=new Uint8Array(4*n*n)
  let seed=391465
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const field=new Float32Array(n*n)
  for(const [size,weight] of [[32,.33],[16,.26],[8,.2],[4,.13],[2,.12],[1,.13]]){
    const side=n/size,layer=Float32Array.from({length:side*side},()=>rand()-.5)
    for(let y=0;y<n;y++){
      const row=Math.floor(y/size)*side,next=(row+side)%layer.length
      const v=y%size/size
      for(let x=0;x<n;x++){
        const a=Math.floor(x/size),b=(a+1)%side,u=x%size/size
        const f=(1-u)*layer[row+a]+u*layer[row+b]
        const g=(1-u)*layer[next+a]+u*layer[next+b]
        field[x+n*y]+=weight*((1-v)*f+v*g)
      }
    }
  }
  for(let i=0;i<field.length;i++){
    data[i*4]=Math.min(255,Math.max(0,128+field[i]*367))
    data[i*4+2]=rand()*255;data[i*4+3]=rand()*255
  }
  const nick=(x,y,alpha)=>{
    const i=4*((x&mask)+(y&mask)*n)+1
    data[i]=Math.max(data[i],Math.min(255,alpha*255))
  }
  for(let i=0;i<156;i++){
    const x=rand()*n,y=rand()*n,dir=(rand()-.5)*3.14,gain=.31+rand()*.69
    const count=Math.floor(1+rand()**3*5)
    for(let j=0;j<count;j++){
      const speed=2+rand()**4*55,angle=dir+.19*rand()
      const x0=x+j*2.1*rand(),y0=y+j*rand()*3
      for(let k=0;k<speed;k+=.67){
        const t=k/speed,u=x0+k*Math.cos(angle),v=y0+k*Math.sin(angle)
        const value=(.7+.3*rand())*gain*Math.sin(t*Math.PI)**.56
        const a=u%1,b=v%1
        nick(u,v,(1-a)*(1-b)*value);nick(u+1,v,a*(1-b)*value)
        nick(u,v+1,(1-a)*b*value);nick(u+1,v+1,a*b*value)
      }
    }
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=2
  tex.needsUpdate=true
  return tex
}
