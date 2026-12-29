import {ground} from './terrain.js'

// Final world coordinates after the pass has translated the southern half.
// Keep the existing terrain, including the bank leading to the wind pad.
export function marketPlace(map,p){
  const m=map.bazaar
  if(!m||p.z<59||p.z>98||p.x<-41||p.x>-6)return
  const {shop,gate}=m
  if(Math.abs(p.x-shop.x)<=shop.w&&Math.abs(p.z-shop.z)<=shop.d)return '彩陶铺'
  if(Math.abs(p.z-gate[0].z)<5&&p.x>gate[0].x-2&&p.x<gate[1].x+2)return '日轮门'
  if(p.x<=shop.x+shop.w)return p.z>shop.z?'铺前巷':'铺后巷'
  return p.x>-14?'侧坡':'主街'
}
export function installBazaar(map){
  const at=(x,z)=>({x,y:ground(map,x,z),z})
  const shop={x:-33,z:69.5,w:5,d:6.5,top:8.4}
  const door=(x,z)=>({...at(x,z),width:4})
  const doors={front:door(-33,76),back:door(-33,63),side:door(-28,68)}
  const blocks=[],replaced=[],rejected=[]
  // Retire specific old scenery, not everything in a rectangular district.
  // Reference terrain fitted to those props remains unchanged.
  for(const [x,z,reason] of [
    [-20,87,'gate opening'],[-26,89,'west gate'],[-13.3,85.35,'east approach'],
    [-30.2,75.5,'shopfront'],[-31,69,'side door'],[-38.6,78.3,'outer alley']
  ]){
    const index=map.blocks.findIndex(b=>b.x===x&&b.z===z)
    if(index<0)throw Error('Missing bazaar replacement at '+[x,z])
    const [old]=map.blocks.splice(index,1)
    replaced.push({x,z,reason,type:old.type})
  }

  // Axis-aligned half extents. No lintel, awning or false ceiling in the
  // collision volume. All three openings are clear from the ground up.
  function block(market,part,x,z,w,d,h){
    const base=ground(map,x,z)
    const top=market==='wall'?shop.top:base+h
    const b={type:'market',market,part,x,z,w,d,h:top-base,base,top}
    const other=map.blocks.find(q=>Math.abs(q.x-x)<q.w+w-1e-6&&Math.abs(q.z-z)<q.d+d-1e-6)
    if(other)throw Error('Bazaar '+part+' overlaps '+(other.part||[other.x,other.z]))
    map.blocks.push(b)
    blocks.push(b)
    return b
  }
  for(const [name,z] of [['front',75.7],['back',63.3]]){
    block('wall',name+'West',-36.5,z,1.5,.3)
    block('wall',name+'East',-29.5,z,1.5,.3)
  }
  block('wall','west',-37.7,69.5,.3,5.9)
  block('wall','sideNorth',-28.3,64.8,.3,1.2)
  block('wall','sideSouth',-28.3,72.7,.3,2.7)
  block('counter','counter',-36.5,71,.9,2,1.1)
  block('counter','shelf',-29.4,73.5,.8,1.9,2.3)
  const gate=[block('gate','gateWest',-25,88,.95,.95,7),block('gate','gateEast',-16,88,.95,.95,7)]
  block('stall','awning',-17,74,1.15,1.9,3.55)
  block('stall','cart',-25,64.5,1.1,.7,1.25)
  block('screen','rampart',-13.6,79,.62,2.1,2.7)
  block('screen','parapet',-13.7,67.5,.75,1.6,1.15)

  const path=points=>points.map(([x,z])=>at(x,z))
  const routes={
    street:path([[-21,92],[-21,88],[-21,82],[-21,76],[-21,70],[-21.5,63],[-22,60.5]]),
    shop:path([[-29,92],[-33,85],[-33,80],[-33,76],[-33,73],[-33,68],[-33,63],[-33,60.5],[-22,60.5]]),
    slope:path([[-10,92],[-10,85],[-10,77],[-10,70],[-10,65],[-10,63.6],[-14,63.6],[-14,60],[-22,60],[-22,60.5]])
  }
  // spawnPoint scores each candidate with one RNG draw. Relocate blocked
  // slots in place to preserve the order and draw count for other battles.
  const moves=[[-12,65,-10,65],[-35,77,-33,73],[-17,90,-20,91],
    [-15,78,-10,77],[-36,73,-33,68],[-39,71,-41,71]]
  for(const [x,z,u,v] of moves){
    const p=map.spawns.find(s=>s.x===x&&s.z===z)
    const cover=blocks.find(b=>Math.abs(b.x-x)<b.w+2.1&&Math.abs(b.z-z)<b.d+2.1)
    if(!p||!cover)throw Error('Stale bazaar spawn replacement at '+[x,z])
    const replacement=at(u,v)
    rejected.push({...p,reason:cover.part,replacement})
    Object.assign(p,replacement)
  }
  map.bazaar={site:1,shop,doors,gate,blocks,routes,replaced,rejected}
}
