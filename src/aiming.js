// Projection angles are degrees, aim deltas are radians. Match the renderer's
// base projection, including portrait widening, but exclude decorative shake.
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback
const bound=(value,lo,hi)=>Math.max(lo,Math.min(hi,value))
const aspectPadding=aspect=>Math.max(0,1.35-Math.max(.01,finite(aspect,1.35)))*12
const baseFov=fov=>bound(finite(fov,74),1,150)
const progress=ads=>bound(finite(ads,0),0,1)

export function hipFov(fov=74,aspect=1.35){
  return baseFov(fov)+aspectPadding(aspect)
}
export function adsFov(fov=74,zoom=1,ads=1,aspect=1.35){
  return baseFov(fov)*(1-(1-bound(finite(zoom,1),.01,1))*progress(ads))+aspectPadding(aspect)
}
export function monitorDistanceScale(fov,zoom,ads,aspect){
  return Math.tan(adsFov(fov,zoom,ads,aspect)*Math.PI/360)/Math.tan(hipFov(fov,aspect)*Math.PI/360)
}
export function reticleFade(ads){return 1-progress(ads)}

// Opt-in acceleration uses touch speed (CSS pixels/second), not frame-sized
// distances. Continuous linear segments retain precision and cap gain at 1.8.
export function touchGain(speed,enabled=false){
  if(!enabled||!Number.isFinite(speed))return 1
  speed=Math.abs(speed)
  if(speed<=140)return 1
  if(speed<=600)return 1+(speed-140)/460*.35
  return 1.35+Math.min(1,(speed-600)/800)*.45
}
