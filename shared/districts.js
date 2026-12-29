import {ground} from './terrain.js'

// Site-one plans are in final world metres, after the pass and flank offsets.
// Each course is a string of walkable floor points, never a navigation fence.
export function installDistrict(m){
  const blocks=[],routes={},replaced=[],rejected=[]
  const at=(x,z)=>({x,y:ground(m,x,z),z})
  const district=m.district={site:1,blocks,routes,replaced,rejected}
  const route=(name,...pairs)=>{
    const path=routes[name]=[]
    for(let i=0;i<pairs.length;i+=2)path.push(at(pairs[i],pairs[i+1]))
  }
  function retire(...spots){
    for(let i=0;i<spots.length;i+=2){
      const j=m.blocks.findIndex(b=>Math.round(b.x)===spots[i]&&Math.round(b.z)===spots[i+1])
      if(j<0)throw Error('Missing district landmark '+spots[i])
      replaced.push(...m.blocks.splice(j,1))
    }
  }
  function group(kind,rows){
    for(const [i,[x,z,w,d,h]] of rows.entries()){
      const base=ground(m,x,z)
      const b={type:'district',district:kind,part:kind+(i+1),x,z,w,d,h,base,top:base+h}
      blocks.push(b)
      m.blocks.push(b)
    }
  }
  // Max/min of slope-bounded surfaces preserves earthRay's gradient bound.
  // A signed height raises a terrace (+) or cuts a channel (-).
  function grade(cx,cz,w,d,h,run=.4){
    const s=Math.sign(h)
    for(let z=cz-24;z<=cz+24;z++)for(let x=cx-24;x<=cx+24;x++){
      const k=(z+m.d)*(m.w*2+1)+x+m.w
      const slope=Math.hypot(.4*Math.max(0,Math.abs(x-cx)-w),run*Math.max(0,Math.abs(z-cz)-d))
      m.terrain[k]=s*Math.max(s*m.terrain[k],h-slope)
    }
  }
  if(m.index===1){
    retire(18,87,25,97,26,73,31,101,34,82)
    grade(21,85,2,8,2.2)
    // Keep even the fastest downhill dash within the .34m step limit.
    grade(30,81,1,8,-.65,.31)
    group('column',[[18,97,.85,.85,7],[25,97,.85,.85,7],[18,90,.8,.8,6.4],
      [25,79,.8,.8,6.4],[18,72,.85,.85,7],[25,72,.85,.85,7],[38,94,1,1,6]])
    group('screen',[[14,78,.85,2.6,3.5],[35,77,1,2.4,3.7],[38,88,1.6,.8,3.4]])
    group('basin',[[25,89,.7,2,1.15],[18,80,1.4,.7,1.2],[36,99,2,.8,1.2],[34,69,.8,2,1.2]])
    route('gallery',21.5,102,21.5,97,21.5,90,21.5,84,21.5,77,21.5,72,21.5,68)
    route('canal',30,102,30,95,30,89,30,84,30,77,30,71,30,68)
    route('cross',11,84,17,84,21.5,84,26,84,30,84,35,84,41,84)
  }else if(m.index===2){
    retire(-18,94,-25,72)
    grade(-37,81,1,6,-8.65)
    grade(-22,76,2,0,12.1)
    group('furnace',[[-30,88,2.8,3,10]])
    group('stack',[[-18,88,1.45,1.45,8.2],[-33,74,1,1,8.8],[-17.5,65,1.35,1.35,8]])
    group('shield',[[-27,96,.9,2,3.7],[-42,77,1,2.6,3.8],[-18,80,1,2.4,4.4],[-32,65,2,.9,3.6]])
    group('anvil',[[-33,94,1.5,.8,1.1],[-32,81,1.5,.8,1.2],[-28,70,1,1.9,1.1],
      [-18,73,1.6,.8,1.25],[-17,95,1.7,.8,1.1],[-41,69,.9,1.6,1.25]])
    route('high',-23,100,-23,94,-23,88,-23,83,-23,76,-23,70,-23,66)
    route('low',-37,100,-37,94,-37,88,-37,82,-37,78,-32,78,-27,78,-23,78)
    route('loop',-23,100,-13,100,-13,94,-13,88,-13,79,-13,71,-13,69,-19,69,-23,69)
  }else{
    retire(14,95,30,92,23,78)
    grade(24,85,2,2,10.9)
    district.center=at(24,85)
    group('spire',[[20,95,1,1,8.4],[28,95,1,1,8.4],[15,88,.95,.95,7.8],
      [31,89,.65,.95,7.6],[17,75,.9,.9,7.4],[21,85,.8,.8,6.5]])
    group('veil',[[15,81,.75,2,3.6],[31,97,.55,.9,3.4],[30.6,74,.9,.8,3.6]])
    group('dial',[[21,76,1,.75,1.2],[21,88,.65,.8,1.2],[27,74,1,.8,1.15],[9.45,87,.65,1.5,1.15]])
    route('inner',24,91,18,91,18,85,18,79,24,79,28.5,79,28.5,85,28.5,91,24,91)
    route('outer',24,100,16,100,12,95,12,89,12,80,12,71,18,70,24,70,33.5,70,33.5,79,33.5,90,33.5,100,24,100)
    route('chord',24,102,24,99,24,94,24,91,24,85,24,79,24,74,24,70,24,67)
  }
  // Preserve every draw in the spawn scorer: only occupied sites move.
  const moves=[
    [[19,83],[37,65],[21,97],[34,90]],
    [[-14,81],[-14,73],[-31,97],[-21,66],[-37,93],[-22,85],[-40,82],[-44,71]],
    [[18,81],[23,99],[15,92],[16,96],[12,83]]
  ][m.index-1]
  for(const p of m.spawns){
    const cover=blocks.find(b=>Math.abs(p.x-b.x)<b.w+2.1&&Math.abs(p.z-b.z)<b.d+2.1)
    if(!cover)continue
    const replacement=at(...moves[rejected.length])
    rejected.push({...p,reason:cover.part,replacement})
    Object.assign(p,replacement)
  }
  if(rejected.length!==moves.length)throw Error('District spawn mismatch')
  for(const b of m.blocks)if(b.type!=='abutment'){
    b.base=ground(m,b.x,b.z)
    b.top=b.base+b.h
  }
  for(const p of [...m.points,...m.spawns,...m.pads])p.y=ground(m,p.x,p.z)
}
