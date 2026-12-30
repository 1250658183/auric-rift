import {weak,clearLens,target as solid} from '../shared/target.js'
import {maps} from '../shared/maps.js'
import {EYE,RADIUS,dist,angle,point,line,diff,clamp,cap,padAt} from '../shared/rules.js'
import {waypoint} from '../server/nav.js'
import {ringCue} from '../src/dodge.js'

const routes=new Map()
export function toward(map,p,to,n){
  const key=map.index*32+p.slot,arr=routes.get(key)
  if(!arr||n<arr.n||n-arr.n>10||dist(p,arr.next)<.6||dist(arr.to,to)>2.65){
    routes.set(key,{n,to:{...to},next:waypoint(p,to,map,RADIUS)})
  }
  return routes.get(key).next
}
export function pilot(state,p,n,perfect=false){
  const map=maps[state.zone],eyes=point(p,EYE),team=state.players
  const list=state.mobs.filter(m=>m.hp&&!m.post)
  const visible=list.filter(e=>line(eyes,weak(e),map))
  const priority=e=>dist(p,e)+(e.ward?25:0)-(e.link?14:0)
  const target=visible.sort((a,b)=>priority(a)-priority(b))[0]||list[0]
  const down=team.find(q=>!q.hp&&q.online&&q.id!==p.id)
  let pitch=0,yaw=p.yaw,go=down,shoot=false
  // Alternate the first outpost to exercise both launch directions. The last
  // player stays on the ground so the team converges by independent routes.
  const choice=state.travel?.length===2?state.zone%2:0
  const siteIndex=state.travel?.[choice],travel=map.points[siteIndex]
  const pad=!down&&!p.flight&&p.slot!==3&&state.travel?.length===1&&
    map.pads.find(a=>a.to===siteIndex&&dist(p,a)<dist(p,travel)-5)
  // Leave one unbroken mirror through the first cut to exercise lateral
  // movement, then attempt to shoot its centre, including after occlusion.
  const own=state.hazards.find(h=>h.type==='prism'&&h.to===p.id&&h.facets)
  const lens=own&&(own.cut||p.slot!==0&&own.span-own.life>.56)&&clearLens(eyes,own,map,list.map(solid),state.hazards)?own:null
  if(target||lens){
    const pos=lens||weak(target),d=dist(p,pos),gap=diff(yaw,angle(eyes,pos))
    yaw+=perfect?gap:clamp(gap,-.132,.132)
    pitch=Math.atan2(pos.y-eyes.y,d)
    if(!perfect){
      yaw+=.018*Math.sin(p.id*7+n*.23)
      pitch+=.021*Math.sin(n*.122)
    }
    shoot=!!(lens||visible.length)&&(perfect||Math.abs(gap)<.12)
    if(!go&&!lens&&(!visible.length||p.loadout?.[p.gun]===1&&d>16))go=target
  }else if(travel)yaw=angle(p,travel)
  let dir=p.yaw+(p.slot%2===1?-1:1)*(1.52+.5*Math.sin(n/42))
  const site=map.points[state.site||0]
  if(!go&&dist(p,site)>24)dir=angle(p,site)+.56*Math.cos(n/35)
  if(!down&&travel)go=pad||travel
  if(go&&!p.flight)dir=angle(p,toward(map,p,go,n))
  const length=p.flight||go&&dist(p,go)<(pad?.96:2)?0:1
  const gun=p.stock?([0,1].find(i=>p.ammo[i]||p.stock[i]>0)??2):perfect?2:p.hero
  const wave=state.hazards.some(h=>h.type==='wave'&&Math.abs(dist(p,h)-h.r)<5)
  const threat=state.shots.some(s=>s.seek===p.id&&dist(s,p)<4)
  const cmd={n,f:Math.cos(dir-yaw)*length,r:Math.sin(dir-yaw)*length,yaw,pitch,gun,at:state.t,fire:shoot,held:shoot,ads:shoot&&(gun===0||gun===2),
    dash:threat||!!target&&target.phase==='wind'&&target.progress>.7&&!go||!!travel&&!p.dash&&!p.flight&&(!pad||dist(p,pad)>10),
    skill:!!target&&(!p.skill&&visible.length>=1),use:!!down,
    jump:pad?!p.air&&!p.padCD&&dist(p,pad)<1.23:wave||!p.flight&&n%72===0&&!padAt(p,map,3),reload:!target&&p.ammo[p.gun]<cap(p)*.8}
  if(state.hazards.some(e=>e.type==='wheel')){
    const cue=ringCue(state,p,50,cmd)
    cmd.jump=cue?.stage==='jump'&&cue.t<.33
    cmd.dash=cue?.stage==='dash'
  }
  return cmd
}
export const preferred=p=>[0,1,2,4,5,10,11,6,3,7,9,8].find(n=>p.options.includes(n))??p.options[0]
