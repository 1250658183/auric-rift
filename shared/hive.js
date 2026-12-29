import {EYE,aim,line,point} from './rules.js'
import {guns} from './weapons.js'

export const hiveTuning={
  wire:{name:'穿线',duration:2.4,radius:.9,minHosts:2},
  drill:{name:'钻芯',duration:1.8,radius:.21,minPins:3}
}
const gun=guns[12]

// Use the same projected aiming point on both sides. It sits on the
// shooter's right, distinctly off the centre line even on small targets.
export function drillPoint(p,center){
  const x=center.x-p.x,z=center.z-p.z,k=.3/(Math.hypot(x,z)||1)
  return {x:center.x-z*k,y:center.y,z:center.z+x*k}
}

// The caller must also check that the first body hit is the marked host.
export function onDrill(p,trace,map){
  const o=point(p,EYE),d=aim(p.yaw,p.pitch)
  const x=trace.x-o.x,y=trace.y-o.y,z=trace.z-o.z,t=x*d.x+y*d.y+z*d.z
  return t>0&&t<=gun.primaryParams.range&&x*x+y*y+z*z-t*t<=hiveTuning.drill.radius**2&&line(o,trace,map)
}

// This accepts plain wire data only. The server rebuilds it from its own
// active pins; the client predicts with the same selection and stack budget.
export function hiveReady(p,traces,map){
  const o=point(p,EYE),d=aim(p.yaw,p.pitch),pins=[]
  let total=0,pending=false
  for(const t of traces){
    if(t.by!==p.id||t.life<=0)continue
    if(t.mode===p.hive)pending=true
    if(t.mode!=='sting'||!(t.r>0))continue
    const x=t.x-o.x,y=t.y-o.y,z=t.z-o.z,r=Math.hypot(x,y,z)
    if(r>gun.primaryParams.range||!line(o,t,map))continue
    total+=t.r
    pins.push({t,r,score:(x*d.x+y*d.y+z*d.z)/(r||1)})
  }
  const hosts=pins.length,cap=gun.alt.maxNeedles
  if(!pending&&(p.hive==='wire'||p.hive==='drill')){
    const focus=pins.filter(v=>v.r<=gun.alt.seekRange).sort((a,b)=>b.score-a.score)
    for(const [i,{t}] of focus.entries()){
      if(p.hive==='drill'){
        if(t.r<hiveTuning.drill.minPins)continue
        const from=drillPoint(p,t)
        if(line(o,from,map))return {mode:'drill',hosts,pins:Math.min(cap,t.r),from,mob:t.mob}
      }else{
        for(let j=i+1;j<focus.length;j++){
          const b=focus[j].t
          if(b.mob!==t.mob&&line(t,b,map))return {mode:'wire',hosts,pins:Math.min(cap,t.r+b.r),
            from:point(t),to:point(b),mob:t.mob,other:b.mob}
        }
      }
    }
  }
  return {mode:'swarm',hosts,pins:Math.min(cap,total)}
}
