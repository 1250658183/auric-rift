import {clamp,dist} from '../shared/rules.js'
import {guardians} from '../shared/guardians.js'
import {openHunt,huntCore} from '../shared/bells.js'
import {firstShotRange} from '../shared/pass.js'

const gold='#ffda90',aqua='#71f9e2',paper='#fff4d9',ink='#071522',muted='#99b5bf'
const cache=new WeakMap()
function stroke(c,color,width,...pts){
  c.beginPath();c.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.lineWidth=width;c.strokeStyle=color;c.stroke()
}

// Extract two-metre contours from the same grid diagonal as ground().
// Cache line geometry per zone, independent of the canvas pixel ratio.
function relief(m){
  if(cache.has(m))return cache.get(m)
  const paths=[new Path2D(),new Path2D()],cols=m.w*2+1
  function edge(x,z,i,s){
    const a=m.terrain[i],b=m.terrain[i+s],c=m.terrain[i+s*cols]
    const top=Math.max(a,b,c)
    for(let h=2+2*Math.floor(Math.min(a,b,c)/2);h<=top;h+=2){
      const p=paths[+(h%4===0)]
      const ab=(a<h)!==(b<h),ac=(a<h)!==(c<h)
      if(!ab&&!ac)continue
      if(ab)p.moveTo(x+s*(h-a)/(b-a),z)
      else p.moveTo(x,z+s*(h-a)/(c-a))
      if(ab&&ac)p.lineTo(x,z+s*(h-a)/(c-a))
      else{
        const u=(h-b)/(c-b)
        p.lineTo(x+s*(1-u),z+s*u)
      }
    }
  }
  for(let j=0;j<2*m.d;j++)for(let i=0;i<2*m.w;i++){
    const x=i-m.w,z=j-m.d,id=j*cols+i
    edge(x,z,id,1);edge(x+1,z+1,id+cols+1,-1)
  }
  cache.set(m,paths)
  return paths
}

export function chart(c,m,w,h,state,p){
  const compact=w<700||h<590
  const font=clamp(Math.min(w/75,h/52),11,16)
  const gutter=Math.min(w*.267,font*9.35)
  const band=font*(compact?2.7:3.18)
  const k=Math.min((h*.45-band)/m.d,(w*.476-gutter)/m.w)
  const x=m.w*k,y=m.d*k,W=x+gutter,H=y+band
  const label=(s,u,v,color,size=font,align='center',max=gutter-8)=>{
    c.font='650 '+size+'px system-ui';c.textAlign=align;c.textBaseline='middle'
    c.fillStyle=color;c.fillText(s,u,v,max)
  }
  c.fillStyle='#02091077';c.fillRect(-w/2,-h/2,w,h)
  const g=c.createLinearGradient(-W,-H,W,H)
  g.addColorStop(0,'#17303cfa');g.addColorStop(.5,'#0c1a26fa');g.addColorStop(1,'#081621fa')
  c.fillStyle=g;c.fillRect(-W,-H,2*W,2*H)
  c.strokeStyle='#dfb9757a';c.lineWidth=1;c.strokeRect(-W,-H,2*W,2*H)
  for(const u of [-1,1])for(const v of [-1,1]){
    stroke(c,gold,2,u*(W-17),v*H,u*W,v*H,u*W,v*(H-17))
  }
  for(const sign of [-1,1])stroke(c,'#edce842e',1,-W,sign*y,W,sign*y)
  const margin=font*1.2
  label('0'+(state.act+1)+'   '+m.name,-W+margin,-y-band*.51,paper,font*1.17,'left',2*gutter)
  const cleared=m.points.filter((_,i)=>state.visited&1<<i).length
  label('已清除据点  '+cleared+' / 5',W-margin,-y-band*.51,gold,font*.93,'right',gutter)
  if(W>193){
    const u=-y-band*.51
    stroke(c,muted,1,-5,u+4,0,u-7,5,u+4,0,u+1,-5,u+4)
    label('北',0,u+font*.71,muted,font*.68)
  }
  const spring=state.drops.some(a=>a.kind==='spring'&&!a.pass)
  stroke(c,gold,2.6,-W+margin,y+band*.5,-W+margin+font*1.27,y+band*.5)
  label(m.bridge.street+(spring?' · 风泉补弹':' · 风泉已用'),-W+margin+font*1.82,y+band*.5,gold,font*.88,'left',W*.87)
  c.setLineDash([3.8,3.5])
  stroke(c,aqua,1.8,W-margin-7.32*font,y+band*.5,W-margin-5.77*font,y+band*.5)
  c.setLineDash([])
  label('风跃台飞行路线',W-margin,y+band*.5,aqua,font*.88,'right')

  function contours(){
    c.save();c.scale(k,k);c.lineWidth=.85/k
    const [minor,major]=relief(m)
    c.strokeStyle='#b8eed433';c.stroke(minor)
    c.strokeStyle='#b8eed45c';c.stroke(major)
    c.restore()
    c.lineWidth=1
    for(let i=10;i<m.d;i+=20){
      for(const side of [-1,1])stroke(c,'#b2d3c129',.7,-x,i*k*side,x,i*k*side)
    }
  }
  const occupied=[],rows=[-1,Math.sign(m.points[1].x),Math.sign(m.points[2].x),-1,1]
  function trail(t){
    const {side,high,bell}=t,s=side*(x+gutter*.55)
    const near=bell.z*k
    const color=high?'#ffbc68':'#7beae5'
    const done=!!state.hunt,core=huntCore(state)
    const info=done?(state.hunt.site===t.site?
      state.mobs.some(e=>e.id===state.hunt.leader&&e.hp)?'击败猎钟精英':core?'拾取核心 · '+Math.ceil(core.life)+'秒':'精英已击败':'猎钟已关闭'):
      state.site===4?'猎钟已关闭':!openHunt(state)?'清除前哨后开放':high?'射钟挑战远程精英':'射钟挑战近战精英'
    const step=font*2.43
    const y0=[0,1,-1,2,-2,3,-3].map(i=>near+i*step)
      .find(v=>Math.abs(v)<y-font*1.55&&!m.points.some((p,i)=>rows[i]===side&&Math.abs(p.z*k-v)<step))
    if(y0===undefined)return
    const tint=done&&state.hunt.site!==t.site?muted:color
    stroke(c,tint+'ab',1.13,bell.x*k,near,side*(x+4),near,side*(x+gutter*.16),y0)
    label(t.name,s,y0-font*.51,tint,font*.92,'center',gutter*.8)
    label(info,s,y0+font*.76,muted,font*.75,'center',gutter*.84)
    occupied.push([bell.x*k,near,7])
  }
  function pass(road){
    const side=Math.sign(road.x),a=road.x*k,b=road.z*k,s=side*(x+gutter*.55)
    const color=road.high?'#ffd07b':aqua
    const info=road.high?firstShotRange+'米外先射弱点':state.drops.some(d=>d.pass)||state.group<4||state.group===4&&!state.travel.length?'风泉全队补弹':'风泉已用'
    stroke(c,color+'85',1,a,b,side*(x+gutter*.15),b)
    label(road.name,s,b-font*.51,color,font*.92,'center',gutter*.8)
    label(info,s,b+font*.76,muted,font*.75,'center',gutter*.84)
    occupied.push([a,b,7])
  }
  function site(i,u,v,color){
    const name=m.points[i].name,side=rows[i]
    const done=state.visited&1<<i,next=state.travel?.includes(i),current=i===state.site&&!state.travel?.length
    const boss=i===4&&state.mobs.find(e=>e.kind==='titan'&&e.hp)
    const info=done?'已清除':current?boss?'首领  '+Math.ceil(boss.hp*100/boss.max)+'%':'交战中':
      next?'前往  '+Math.round(dist(p,m.points[i]))+' m':
      i===4?'首领 · '+guardians[m.index].name.split(' · ')[1]:'尚未开放'
    const a=side*(x+gutter*.15),b=side*(x+gutter*.55)
    stroke(c,color+'89',1,u+side*6,v,a,v)
    label(name,b,v-font*.51,color,font,'center',gutter*.8)
    label(info,b,v+font*.76,next?gold:done?aqua:muted,font*.78,'center',gutter*.82)
    occupied.push([u,v,7])
  }
  // The fuse sits beside a site diamond. Put its changing instruction in
  // the opposite margin so neither caption obscures the player pin.
  function star(cue,u,v,tint){
    const right=x+gutter*.55,offset=compact?-font*.59:0
    stroke(c,tint+'a8',1.15,u+5,v,x+4,v,x+gutter*.13,offset)
    label(cue.step+'/3 '+cue.label,right,offset-font*.55,tint,font*.91,'center',gutter*.8)
    label(cue.map+(compact&&cue.timer?' · '+cue.timer:''),right,offset+font*.63,paper,font*.76,'center',gutter*.82)
    if(!compact&&cue.timer)label(cue.timer,right,font*1.68,cue.urgent?gold:tint,font*.85)
    occupied.push([u,v,8])
  }
  // Keep player labels in the terrain area. Resolve collisions with site
  // diamonds, player pins, and other names before falling back to the pin.
  const size=Math.max(9,font*.8)
  for(const q of [...m.pads,...state.players.filter(q=>q.online)])occupied.push([q.x*k,q.z*k,6])
  function ally(q){
    const u=q.x*k,v=q.z*k,tag=(q.hp?'':'✚ ')+q.name
    c.font='650 '+size+'px system-ui'
    const half=Math.min(3.1*size,c.measureText(tag).width*.5)+3
    for(const dir of [1,-1,2,-2,3,-3])for(const offset of [0,1,-1]){
      const a=clamp(u+offset*(half+9),-x+half,x-half),b=v+size*1.65*dir
      if(Math.abs(b)>y-size||occupied.some(([l,t,r])=>Math.abs(l-a)<r+half+2&&Math.abs(b-t)<size*1.32))continue
      if(dir!==1||offset)stroke(c,'#adffed80',1,u,v,a,b)
      c.fillStyle='#06121ee6';c.fillRect(a-half,b-size*.62,2*half,1.28*size)
      label(tag,a,b,q.hp?aqua:gold,size,'center',2*half-4)
      occupied.push([a,b,half])
      return
    }
  }
  return {k,contours,site,ally,trail,pass,star}
}
