// The snapshots own every pin, link and cluster. A reticle can preview an
// action, but cannot create a cluster or confirm its detonation.
import {hiveReady,hiveTuning,onDrill} from '../shared/hive.js'
import {EYE,line,point,clamp} from '../shared/rules.js'
import {sight} from '../shared/target.js'
import {guns} from '../shared/weapons.js'
import {gearAltAmmo} from '../shared/loot.js'
import {sightData} from './field-sights.js'

const names={wire:hiveTuning.wire.name,drill:hiveTuning.drill.name,swarm:guns[12].alt.name}
const colors={wire:'#43ffcf',drill:'#ff9b39',swarm:'#ffd85a'}
const ink='#081422ed',quiet='#a8b8c4',white='#fff2af'
export const forkedHive=(gun,p)=>gun.id===12&&(p.hive==='wire'||p.hive==='drill')

// A fallback can still require an enemy inside the recall cone. Use the
// unmodified gun's own target selection, not the set of marked hosts.
export function hiveCue(p,state,map,touch=false){
  const traces=state.traces??[],route=p.hive
  const next=hiveReady(p,traces,map),{mode,pins,hosts}=next
  const swarm=mode==='swarm'&&pins?sightData(guns[12],p,state,map):null
  const hasTarget=pins>0&&(!swarm||swarm.targets.length>0)
  const cost=gearAltAmmo(p),enough=p.ammo[p.gun]>=cost
  const ready=hasTarget&&enough&&!p.reload&&!p.swap&&!(p.refire>.00006)
  const key=touch?'副射':'V',action=names[mode]
  const active=traces.find(f=>f.by===p.id&&f.life>0&&f.mode===route)
  const duration=active?(Math.ceil(active.life*hiveTuning[route].duration*10)/10).toFixed(1)+' s':''
  const peak=swarm?swarm.visible.reduce((n,f)=>Math.max(n,f.r),0):pins
  const wire=route==='wire',count=wire?hosts:peak
  const cells=wire?hiveTuning.wire.minHosts:hiveTuning.drill.minPins
  const goal=wire?'两敌各一针':'单敌三针'
  const blocked=mode==='swarm'&&count>=cells
  const progress=blocked?'靠近或换位':count+(count<cells?' / '+cells:'')+(wire?' 敌':' 针')
  let status=names[route]+' · '+progress
  let caption=!pins?goal:!hasTarget?'归巢 · 瞄准敌人':!enough?'副射弹药不足':key+' · '+action+'  '+pins+' 针'
  let color=!enough?'#ff9673':ready?colors[mode]:quiet
  let cluster,aligned=false
  if(active){
    if(route==='drill'){
      const host=state.mobs.find(e=>e.id===active.mob)
      if(host?.hp&&!host.cloaked&&line(point(p,EYE),active,map)){
        cluster=active
        aligned=onDrill(p,active,map)&&sight(p,state.mobs,map).id===active.mob
      }
      status=(cluster?'射击针簇 ':'针簇受阻 ')+duration
      caption=!cluster?'针簇受阻':!p.ammo[p.gun]?'换弹':!aligned?'瞄准针簇':
        p.refire>.00006?'保持瞄准':touch?'点射引爆':'主射引爆'
      color=aligned?white:colors.drill
    }else{
      status='引敌过线 '+duration
      if(!pins){caption=status;color=colors.wire}
    }
  }
  const lit=mode===route?cells:Math.min(count,cells-1)
  return {...next,cells,lit,duration,targets:swarm?.targets,cluster,aligned,status,caption,color,action,ready,hasTarget}
}

const turn=Math.PI*2
function stroke(c,color,width){
  c.lineWidth=width+2;c.strokeStyle=ink;c.stroke()
  c.lineWidth=width;c.strokeStyle=color;c.stroke()
}

// Two opposed brackets for separate hosts. Three arcs for one stack.
// The world effect already shows the live cluster and its radial timer.
export function drawHiveSight(c,cue,p,project,x,y,ads,opt,warning,small){
  const {mode,pins,cluster,aligned,ready,cells,lit}=cue
  const wire=p.hive==='wire',color=ready?colors[mode]:quiet
  const pulse=opt.crosshairDynamic===false?0:clamp((p.flash||0)/.09,0,1)
  const r=16+5*pulse-4*ads
  const custom=opt.crosshairStyle&&opt.crosshairStyle!=='cross'
  let row=small?43:50
  c.save()
  c.globalAlpha=(1-clamp((p.swap||0)/.15,0,1))*(.98-.12*ads)
  if(!cluster&&(!custom||pins))for(let i=0;i<cells;i++){
    const a=i*turn/cells-(wire?0:Math.PI*.5)
    c.beginPath()
    if(wire){
      const d=i?-1:1
      c.moveTo(d*(r-5),-8);c.lineTo(d*r,0);c.lineTo(d*(r-5),8)
    }else c.arc(0,0,r,a-.72,a+.72)
    stroke(c,i<lit?colors[p.hive]:'#8394a5',i<lit?2.7:1.15)
  }
  // Mark only the selected endpoints. A line between their 2D projections
  // would cross the sights and reveal the route through occluding terrain.
  function mark(pos,tint){
    const at=project(pos)
    if(!at)return
    const u=at[0]-x,v=at[1]-y
    if(Math.hypot(u,v)<28)return
    c.beginPath()
    for(let i=0;i<3;i++){
      const a=i*turn/3
      c.moveTo(u+10*Math.cos(a-.42),v+10*Math.sin(a-.42))
      c.arc(u,v,10,a-.42,a+.42)
    }
    stroke(c,tint,1.75)
  }
  if(cluster){
    // ADS fades the stock centre dot. Keep a precise aim reference without
    // painting over the host's cue, even if the target is below the sights.
    if(!custom||ads>.5){
      c.beginPath();c.arc(0,0,2,0,turn)
      stroke(c,aligned?white:'#edfaff',1.35)
    }
    const at=project(cluster)
    if(at&&Math.abs(at[0]-x)<58&&Math.abs(at[1]-y-row)<23)row=-row
  }else if(mode==='wire'){
    mark(cue.from,color);mark(cue.to,color)
  }else if(mode==='drill')mark(cue.from,color)
  else if(cue.targets)for(const t of cue.targets)mark(t.pos,color)
  if(!warning){
    c.font='bold '+(small?10:12)+'px system-ui';c.textAlign='center'
    const label=cluster?cue.caption+' '+cue.duration:cue.caption
    c.lineWidth=3.5;c.strokeStyle=ink;c.strokeText(label,0,row)
    c.fillStyle=cue.color;c.fillText(label,0,row)
  }
  c.restore()
}
