import {m,Forge,vec} from './forge.js'

// A short, independent ballistic arc in view space. At most four rifle
// casings overlap at base fire rate. Recycle the oldest on faster upgrades.
function casing(shell){
  const b=new Forge(),r=shell?.0115:.0062,h=shell?.031:.022
  b.profile(shell?m.red:m.gold,[[-h,1.77*r,1.77*r],[-.51*h,r*2,r*2],[.8*h,r*2,r*2]],0,false,10)
  b.tube(m.gasket,0,0,-h+.001,r*.84,.001,10)
  b.tube(m.brass,0,0,.76*h,r*1.02,.38*h,10)
  b.tube(m.edge,0,0,.95*h,r*1.11,.003,10)
  b.tube(m.bronze,0,0,h+.001,r*.61,.002,8)
  return b.mesh(shell?'shell':'case')
}
export function ejector(parent){
  const meshes=[casing(false),casing(true)],pool=[]
  let cursor=0
  for(let j=0;j<5;j++){
    const part=meshes[0].clone()
    part.name='ejecta'
    part.visible=false
    parent.add(part)
    pool.push({part,velocity:vec(),age:0,spin:0})
  }
  return (gun,i,aim,phase,elapsed,dt)=>{
    if(elapsed>=0&&i<2){
      const entry=pool[cursor]
      const {part,velocity}=entry
      const noise=Math.sin(phase*1.94)
      cursor=(cursor+1)%pool.length
      part.visible=true
      part.geometry=meshes[i].geometry
      part.position.set(i===1?-.148:-.083,.061,-.178).applyQuaternion(gun.quaternion).add(gun.position)
      part.quaternion.copy(gun.quaternion)
      velocity.set((i===1?-1.86:-2.23)-.27*noise,.84-.29*aim+.15*noise,.19+.123*noise)
      entry.age=elapsed-dt
      entry.spin=(i===1?17:28)+noise*5
    }
    for(const entry of pool){
      const {part,velocity,spin}=entry
      if(!part.visible)continue
      const t=Math.min(dt,dt+entry.age)
      entry.age+=dt
      if(entry.age>.395||part.position.y<-.56){part.visible=false;continue}
      part.position.addScaledVector(velocity,t)
      part.position.y-=4.91*t*t
      velocity.y-=9.82*t
      part.rotateX(spin*t);part.rotateY(-.61*spin*t);part.rotateZ(.82*spin*t)
    }
  }
}
