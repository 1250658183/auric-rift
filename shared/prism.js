import {clamp,line,point} from './rules.js'

// A suspended mirror keeps a fixed world position. Three successive cuts follow
// the designated player, then freeze in place. All players can break a lens.
export const lensRadius=.705
export const prismWidth=2.21,prismReach=7.45
export const prismWait=hard=>hard?.81:.93
export const prismTempo=hard=>hard?1.88:2.09
export const cutLeft=h=>Math.max(0,h.life-(2-h.cut)*h.tempo)
export const prismCharge=h=>clamp(1-cutLeft(h)/(h.tempo+(h.cut?0:.4)),0,1)

export function alongCut(h,p){
  const a=h.mark
  const x=p.x-a.x,z=p.z-a.z
  return {across:x*a.c+z*a.s,along:x*a.s-z*a.c}
}
export function inCut(h,p,map){
  if(!h.facets||!h.mark)return false
  const {across,along}=alongCut(h,p)
  if(Math.abs(across)>prismWidth||Math.abs(along)>prismReach)return false
  // Cover intercepts the beam at chest height. Jumping in an open lane does
  // not work. A player beneath a walkable bridge is actually in the shade.
  return line(h,point(p,1.14),map)
}

// The first opaque surface wins. Use the near surface of the sphere, so
// a character behind the mirror cannot eat a clear shot at its front.
export function lensHit(h,o,d,max){
  const x=h.x-o.x,y=h.y-o.y,z=h.z-o.z
  const dot=x*d.x+y*d.y+z*d.z,r=lensRadius
  const gap=r*r-(x*x+y*y+z*z-dot*dot)
  if(gap<0)return Infinity
  const f=dot-Math.sqrt(gap)
  return f>=0&&f<max?f:Infinity
}
export function firstLens(hazards,o,d,max){
  let found
  for(const h of hazards){
    if(h.type!=='prism'||!h.facets)continue
    const f=lensHit(h,o,d,max)
    if(f<max){max=f;found=h}
  }
  if(found)return {h:found,distance:max}
}
