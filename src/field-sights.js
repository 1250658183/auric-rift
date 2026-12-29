// Loaded with the world renderer. Read the interpolated scene without
// mutating aim or inventing unconfirmed hits, stacks or summons.
import {EYE,aim,clamp,line,point,tip} from '../shared/rules.js'
import {torsoHeight} from '../shared/guardians.js'
import {gearAltAmmo} from '../shared/loot.js'
import {deployDistance,volleyStep} from '../shared/reticle.js'
import {cast,target} from '../shared/target.js'

const PI=Math.PI,TAU=PI*2,ink='#091424eb',ice='#d9fff9',hot='#ff866f'
const key=globalThis.matchMedia?.('(pointer:coarse)')?.matches?'副射':'V'
const range=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
const enabled=e=>e.hp>0&&!e.post&&!e.cloaked
const tracked={sting:'sting',sentry:'sentry',fan:'bulwark',brand:'brand',twin:'twin'}
const limits={sting:55,sentry:48,brand:65,twin:9}
export const hasFieldSight=g=>g.primary==='longbow'||Object.hasOwn(tracked,g.primary)

function locks(state,map,o,d,marks){
  const candidates=[]
  for(const e of state.mobs){
    if(!enabled(e))continue
    const pos=point(e,torsoHeight(e)),length=range(o,pos)
    if(length>45)continue
    const cosine=((pos.x-o.x)*d.x+(pos.y-o.y)*d.y+(pos.z-o.z)*d.z)/Math.max(.001,length)
    if(cosine>=.95&&line(o,pos,map))candidates.push({pos,cosine,length})
  }
  return candidates.sort((a,b)=>b.cosine-a.cosine||a.length-b.length).slice(0,3)
    .filter(t=>marks.some(m=>line(m,t.pos,map)))
}

export function sightData(g,p,state,map){
  const mode=g.primary,o=point(p,EYE),d=aim(p.yaw,p.pitch)
  const owned=tracked[mode]?(state.traces??[]).filter(m=>m.by===p.id&&m.mode===tracked[mode]&&m.life>0):[]
  const remote=mode==='twin'&&p.forks?.[g.id]==='undertow'&&owned[0]?.r>=3
  const reach=remote?24:limits[mode]??Infinity
  const visible=owned.filter(m=>range(m,o)<=reach&&line(o,m,map))
  const enough=(p.ammo?.[p.gun]??0)>=gearAltAmmo(p)
  const model={mode,owned,visible,enough,ready:enough&&!(p.refire>.00006)&&!p.swap&&!p.reload}
  if(mode==='sting'){
    model.count=Math.min(6,visible.reduce((sum,f)=>sum+f.r,0))
    model.targets=model.count?locks(state,map,o,d,visible):[]
  }else if(mode==='sentry'||mode==='fan'){
    const shield=mode==='fan',dir=shield?aim(p.yaw):d
    model.distance=deployDistance(map,o,dir,shield)
    model.full=owned.length>=(shield?1:2)
    if(!model.full&&model.distance>=1)model.deployment=tip(o,dir,model.distance)
  }else if(mode==='longbow'){
    model.draw=p.charging?clamp(p.weaponCharge||0,0,1):0
    if(model.draw||p.ads){
      const hit=cast(o,d,map,state.mobs.filter(e=>e.hp&&!e.cloaked).map(target))
      model.weak=hit.critical&&hit.length<=g.primaryParams.range
    }
  }else if(mode==='brand'){
    model.fuse=visible.reduce((life,m)=>Math.min(life,m.life),1)*1.6
  }else if(mode==='twin'){
    model.count=visible[0]?.r??0
    model.remote=!!(remote&&model.count)
    model.reach=reach
    model.obstructed=owned[0]&&range(owned[0],o)<=reach&&!model.count
    model.hand=(p.shots??0)%2?1:-1
    model.near=state.mobs.some(e=>{
      if(!enabled(e))return false
      const q=point(e,torsoHeight(e))
      return range(o,q)<=g.alt.radius&&line(o,q,map)
    })
  }
  return model
}

// The fan is yaw-based. Project each exact ray through the current camera
// (pitch, ADS zoom, aspect and roll), not a fixed number of screen pixels.
export function rayGuides(p,arrows,eye,project){
  const step=volleyStep(arrows,p.ads)
  return [-2,-1,1,2].map(i=>project(tip(eye,aim(p.yaw+i*step,p.pitch),30)))
}

function stroke(c,color,w=1.7){
  c.lineWidth=w+2.1;c.strokeStyle=ink;c.stroke()
  c.lineWidth=w;c.strokeStyle=color;c.stroke()
}
function segment(c,color,x,y,x2,y2,w){
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);stroke(c,color,w)
}
function arc(c,color,x,y,r,a,b,w){
  c.beginPath();c.arc(x,y,r,a,b);stroke(c,color,w)
}
function chevron(c,color,x,y,dir){
  c.beginPath();c.moveTo(x-3,y+dir*3);c.lineTo(x,y);c.lineTo(x+3,y+dir*3);stroke(c,color,1.45)
}
function caption(c,s,color,y){
  c.lineWidth=3.5;c.strokeStyle=ink;c.strokeText(s,0,y)
  c.fillStyle=color;c.fillText(s,0,y)
}

function drawPins(c,points,project,x,y,color){
  for(const {pos} of points){
    const a=project(pos)
    if(!a)continue
    const u=a[0]-x,v=a[1]-y
    if(Math.hypot(u,v)<29)continue
    for(let i=0;i<3;i++)arc(c,color,u,v,10,i*TAU/3-.31,i*TAU/3+.31,1.4)
  }
}

// ADS shows a ghost of the sentry width or the four corners of the
// intercept plane. Keep the horizontal barrier independent from gun pitch.
function footprint(c,m,p,map,project,x,y,color){
  const shield=m.mode==='fan',w=shield?2.6:.55,h=shield?1.65:.48
  const {deployment:q}=m
  c.save();c.globalAlpha*=.66
  for(const i of [-1,1])for(const j of [-1,1]){
    const corner={x:q.x+i*w*Math.cos(p.yaw),y:q.y+j*h,z:q.z+i*w*Math.sin(p.yaw)}
    const pt=project(corner)
    if(!pt||!line(q,corner,map))continue
    const u=pt[0]-x,v=pt[1]-y,len=shield?13:8
    if(Math.hypot(u,v)<29)continue
    c.beginPath();c.moveTo(u-i*len,v);c.lineTo(u,v);c.lineTo(u,v+j*len);stroke(c,color,1.3)
  }
  c.restore()
}

export function drawFieldSight(c,g,p,state,map,cam,project,x,y,ads,opt,warning,small){
  const m=sightData(g,p,state,map),{mode,owned,visible,ready}=m
  const base=g.color,accent=ready?base:'#b7bccc',action=key+' · '+(m.remote?'逆汐远爆':g.alt.name)
  const pulse=opt.crosshairDynamic===false?0:clamp((p.flash||0)/.09,0,1)
  const r=16+5*pulse-4*ads,custom=opt.crosshairStyle&&opt.crosshairStyle!=='cross'
  let label='',tone=base
  c.save()
  c.font='bold '+(small?10:12)+'px system-ui';c.textAlign='center'
  c.globalAlpha=(1-clamp((p.swap||0)/.15,0,1))*(.97-.22*ads)
  if(m.deployment&&!custom&&ads>.7)footprint(c,m,p,map,project,x,y,base)
  switch(mode){
    case 'sting':{
      // Each amber cell is one needle available to recall.
      if(!custom||m.count)for(let i=0;i<6;i++){
        const a=(i-2)*PI/3+.12
        segment(c,i<m.count?base:'#838e9f',Math.cos(a)*r,Math.sin(a)*r,
          Math.cos(a+.81)*r,Math.sin(a+.81)*r,i<m.count?3:1.1)
      }
      if(m.count){
        drawPins(c,m.targets,project,x,y,accent)
        label=m.targets.length?action+'  '+m.count+'针':'瞄准可见目标'
        tone=m.targets.length?accent:ice
      }
      break
    }
    case 'sentry':{
      if(!custom)for(const i of [-1,1])for(const j of [-1,1]){
        c.beginPath();c.moveTo(i*r,j*(r-7));c.lineTo(i*r,j*r);c.lineTo(i*(r-7),j*r)
        stroke(c,m.deployment?base:hot)
      }
      for(let i=0;i<2;i++){
        const x=i?4:-20,unit=owned[i]
        segment(c,'#748191',x,25,x+16,25,1.4)
        if(unit){
          segment(c,base,x,25,x+16*unit.life,25,2.8)
          c.fillStyle=ice
          for(let j=0;j<unit.left&&j<6;j++)c.fillRect(x+3*j,29,1.6,2.5)
        }
      }
      if(m.full){label=visible.length?action+' ×'+visible.length:'浮炮已满';tone=visible.length?accent:hot}
      else if(!m.deployment){label='过近 · 无法放置';tone=hot}
      else if(!p.ads&&visible.length){label=action;tone=accent}
      else if(p.ads)label='投放 '+m.distance.toFixed(1)+' m'
      break
    }
    case 'longbow':{
      const drawn=m.draw>=1
      tone=m.weak?'#ffdb71':drawn?ice:base
      const gap=22-12*m.draw
      if(!custom||m.draw){
        for(const side of [-1,1]){
          const a=side>0?0:PI
          arc(c,tone,0,0,gap,a-.61,a+.61,drawn?2.7:1.6)
          chevron(c,tone,0,side*(gap+1),side)
        }
      }
      if(m.draw){
        for(let i=0;i<3;i++){
          const x=i*14-20
          segment(c,'#718da8',x,31,x+12,31,1)
          if(m.draw*3>i)segment(c,tone,x,31,x+12*clamp(m.draw*3-i,0,1),31,2.7)
        }
        if(drawn)label=m.weak?'弱点 · 松弦':'松弦 · 贯穿'
      }else if(!custom&&p.ads&&m.enough){
        for(const a of rayGuides(p,true,cam.position,project))if(a)chevron(c,accent,a[0]-x,a[1]-y+4,1)
        label=action;tone=accent
      }
      break
    }
    case 'fan':{
      if(!custom)for(const a of rayGuides(p,false,cam.position,project)){
        if(!a)continue
        const u=a[0]-x,v=a[1]-y
        if(Math.hypot(u,v)<8)continue
        segment(c,base,u,v-3.5,u,v+3.5,1.8)
      }
      const ward=owned[0]
      if(ward){
        for(let i=0;i<6;i++){
          const u=(i-3)*8+2
          segment(c,i<ward.left?base:'#8992a0',u,21,u+4,21,2.6)
        }
        label='屏风 '+Math.ceil(30*ward.life)/10+' s'
      }else if(!m.deployment){label='屏风 · 受阻';tone=hot}
      else if(!custom){
        c.beginPath();c.moveTo(-10,14);c.lineTo(0,18);c.lineTo(10,14);stroke(c,accent)
      }
      break
    }
    case 'brand':{
      for(const f of visible){
        const a=project(f)
        if(!a)continue
        const u=a[0]-x,v=a[1]-y
        if(Math.hypot(u,v)>32)arc(c,f.life<.25?hot:base,u,v,9,-PI/2,TAU*f.life-PI/2,2)
      }
      if(!custom||visible.length)for(let i=0;i<4;i++){
        const a=PI/4+i*PI/2
        c.save();c.rotate(a)
        c.beginPath();c.moveTo(-4,r-3);c.lineTo(0,r+1);c.lineTo(4,r-3)
        stroke(c,visible.length>i?base:'#adb8cd',visible.length>i?3:1.5);c.restore()
      }
      if(visible.length){label=action+'  '+m.fuse.toFixed(1)+' s';tone=m.fuse<.4?hot:accent}
      break
    }
    case 'twin':{
      const stacks=owned[0]?.r??0
      if(!custom||stacks)for(const side of [-1,1]){
        const u=side*(16-4*ads+(side===m.hand?pulse*7:0))
        for(let i=0;i<3;i++){
          const lit=stacks>i*2+Number(side===1)
          segment(c,lit?base:'#a0aec6',u,10-i*9,u+side*2,6-i*9,lit?3:1.5)
        }
      }
      if(stacks)arc(c,base,0,0,24,PI*.5-1.1*owned[0].life,PI*.5+1.1*owned[0].life)
      if(m.count){label=action+'  '+m.count+'层';tone=accent}
      else if(stacks)label=m.obstructed?'目标受阻':'靠近至 '+m.reach+' m'
      else if(m.near&&ready)label=action
      break
    }
  }
  if(label.startsWith(key)&&!m.enough){label='副射弹药不足';tone=hot}
  if(label&&!warning)caption(c,label,tone,small?43:50)
  c.restore()
}
