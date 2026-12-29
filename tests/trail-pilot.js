// A second controller for opt-in, end-to-end side route tests. It sees just
// the network snapshot and issues the same movement and gun inputs as a player.
import {maps} from '../shared/maps.js'
import {EYE,angle,dist,point,line} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {pilot,toward} from './pilot.js'

export function chooseTrail(m,route){
  return m.trails[route==='both'?m.index%2:route==='low'?1:0]
}
export function withHunt(route,collectAfterEntry=false){
  if(!route)return pilot
  if(!['high','low','both','watch'].includes(route))throw Error('Specify HUNT=high, low, both or watch')
  const watch=route==='watch'
  const journeys=new Map()
  return function follow(s,p,n,perfect=false){
    const m=maps[s.zone],trail=chooseTrail(m,route)
    if(s.travel?.length!==2){
      const c=pilot(s,p,n,perfect)
      // The front player may enter the next site before the slower
      // ground scout reaches the fallen hunter. Finish the live pickup.
      if(collectAfterEntry&&p.slot===3&&!watch&&!p.flight&&!c.use&&s.hunt&&s.site!==4){
        const core=s.drops.find(d=>d.kind==='core'&&d.mob===s.hunt.leader&&d.life>0)
        if(core){
          const turn=angle(p,toward(m,p,core,n))-c.yaw
          c.f=Math.cos(turn);c.r=Math.sin(turn)
          c.jump=false;c.dash=!p.dash&&dist(p,core)>11
          return c
        }
      }
      // Don't let a scout chasing an enemy during the opening fight finish
      // inside one of the two outposts before the team can take the fork.
      if(s.group===1&&!c.use&&p.z<trail.path[0][1]+1){
        c.dash=false
        c.f=-Math.cos(c.yaw);c.r=Math.sin(c.yaw)
      }
      return c
    }
    const k=p.id+'-'+s.epoch+'-'+s.zone
    let a=journeys.get(k)
    if(!a){
      const path=trail.path.slice(0,watch?5:4).map(([x,z])=>({x,z}))
      path.push(watch?{x:trail.x,z:trail.z}:{x:trail.x+(p.slot%2?1:-1)*1.4,z:trail.bell.z+16+p.slot})
      a={path,index:0};journeys.set(k,a)
    }
    const core=s.hunt&&s.drops.find(d=>d.kind==='core'&&d.mob===s.hunt.leader)
    const boss=s.hunt&&s.mobs.find(e=>e.id===s.hunt.leader&&e.hp)
    if(s.hunt&&!core&&!boss)return pilot({...s,travel:[trail.site]},p,n,perfect)
    const c=pilot({...s,travel:[]},p,n,perfect)
    if(c.use)return c
    const last=a.path.length-1
    while(a.index<last&&dist(p,a.path[a.index])<2.7)a.index++
    if(s.hunt&&!core){
      if(!c.fire||dist(p,boss)>21)return move(boss,7)
      // Strafe across the line of fire while keeping the weak spot in view.
      c.f=0;c.r=Math.sin(n*.037+p.slot);c.dash=false
      return c
    }
    const goal=core||a.path[a.index]
    if(watch){
      const sentry=s.mobs.find(e=>e.post===trail.site&&e.hp)
      if(!sentry)return pilot({...s,travel:[trail.site]},p,n,perfect)
      const head=weak(sentry)
      if(a.index===last&&dist(p,goal)<1.1&&line(point(p,EYE),head,m)){
        c.f=c.r=0
        c.yaw=angle(p,head);c.pitch=Math.atan2(head.y-p.y-EYE,dist(p,head))
        c.gun=2;c.dash=c.jump=c.skill=false
        c.reload=!p.ammo[2];c.ads=true
        a.aim??=s.t
        c.fire=c.held=!p.reload&&!c.reload&&s.t-a.aim>(p.slot?165:75)
        return c
      }
      if(!c.fire)c.yaw=angle(p,goal)
      return move(goal,0)
    }
    if(!core&&a.index===last&&dist(p,goal)<1.6&&line(point(p,EYE),trail.bell,m)){
      c.yaw=angle(p,trail.bell)
      c.pitch=Math.atan2(trail.bell.y-p.y-EYE,dist(p,trail.bell))
      c.f=c.r=0
      c.dash=c.jump=c.skill=false
      a.aim??=s.t
      c.ads=false;c.reload=!p.ammo[p.gun]
      c.fire=c.held=!p.reload&&!c.reload&&s.t-a.aim>(p.slot?305:46)
      return c
    }
    if(!c.fire&&!s.mobs.some(e=>e.hp&&!e.post)){
      c.yaw=angle(p,goal)
      if(!core&&a.index===last)c.pitch=Math.atan2(trail.bell.y-p.y-EYE,dist(p,trail.bell))
    }
    return move(goal,0)
    function move(dest,min){
      const d=dist(p,dest),heading=angle(p,toward(m,p,dest,n))-c.yaw
      c.f=d>min?Math.cos(heading):0;c.r=d>min?Math.sin(heading):0
      c.dash=!p.dash&&d>min+11
      c.jump=false
      return c
    }
  }
}

// Follow either branch using ordinary sight lines, aim and movement inputs.
// In "both" the party shoots first on two maps, resupplies on one and
// deliberately lets the alarm sound on the forge. In "split" two scouts
// remain on each route until the lower pair have reached the spring.
export function withPass(mode,fallback){
  if(!mode)return fallback
  if(!['both','high','low','split','seen'].includes(mode))throw Error('Unsupported PASS')
  const progress=new Map()
  return (s,p,n,perfect=false)=>{
    const m=maps[s.zone],split=mode==='split'
    const tactic=split?(p.slot%2?'low':'high'):mode==='both'?['high','low','seen','high'][m.index]:mode
    const high=tactic!=='low',road=m.pass.routes[high?0:1]
    const key=p.id+'@'+s.epoch+'@'+s.zone+'@'+s.run
    let a=progress.get(key)
    if(!s.travel?.includes(4)&&!(a&&!high&&s.site===4&&s.drops.some(d=>d.pass)))
      return fallback(s,p,n,perfect)
    if(!a){
      a={i:0,path:road.path.slice(1).map(([x,z])=>({x,z}))};progress.set(key,a)
    }
    const c=pilot(s,p,n,perfect)
    if(c.use)return c
    const g=s.mobs.find(m=>m.hp&&m.post===4)
    const w=g&&weak(g),eye=point(p,EYE)
    if(high&&w&&dist(p,w)<82&&line(eye,w,m)){
      c.yaw=angle(eye,w);c.pitch=Math.atan2(w.y-eye.y,dist(eye,w))
      c.gun=2;c.dash=c.jump=c.skill=false
      c.reload=!p.ammo[2];c.ads=true
      a.aim??=s.t
      const wait=tactic==='seen'?Infinity:24+p.slot*6
      c.fire=c.held=!p.reload&&!c.reload&&s.t-a.aim>wait
      c.f=c.r=0
      return c
    }
    while(a.i<a.path.length-1&&dist(p,a.path[a.i])<(a.path[a.i].z===road.z?1.34:2.99))a.i++
    const goal=a.path[a.i],gap=dist(p,goal)
    if(!c.fire)c.yaw=angle(p,goal)
    const heading=angle(p,toward(m,p,goal,n))-c.yaw
    c.f=Math.cos(heading);c.r=Math.sin(heading)
    c.dash=!p.dash&&gap>11
    c.jump=false
    return c
  }
}
