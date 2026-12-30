// Modelled controls, not telemetry. Angular errors and delays are explicit test
// assumptions. Inputs, cooldowns, collisions, damage, and hit tests stay in Run.
import {rng} from '../server/run.js'
import {angle,cap,clamp,diff,dist,EYE,HZ,lifeMax,line,point,shieldMax} from '../shared/rules.js'
import {target,clearLens} from '../shared/target.js'
import {inCut} from '../shared/prism.js'
import {toward} from './pilot.js'
import {ringCue} from '../src/dodge.js'

const rad=Math.PI/180
export const profiles={
  novice:{reaction:18,yawRate:165,sigma:3.6,tracking:.10,weak:.23,still:.53,dodge:.24,cast:.13,swap:.16},
  regular:{reaction:12,yawRate:255,sigma:2.0,tracking:.068,weak:.50,still:.22,dodge:.57,cast:.26,swap:.39}
}
// Rendered enemy poses trail the server by ~100 ms including interpolation.
// The game rewinds hits to that pose. Reactions are in addition to this delay.
export const lag=6

export class Player{
  constructor(seed,id,profile,focusLinks=false){
    this.random=rng(seed*7801+id*3413)
    this.mode=profile
    this.cfg=profiles[profile]
    this.focusLinks=focusLinks
    this.reset()
  }
  reset(){
    this.focus=0;this.adopt=0;this.radar=0;this.look=null;this.ads=false
    this.forward=0;this.strafe=0;this.walk=0;this.evade=0;this.aid=0;this.review=0
    this.trigger=false;this.swap=0;this.bearing=0;this.alert=0;this.scanned=0
    this.ex=this.ey=0
  }
  choose(p){
    if(!p.options.length)return -1
    const priority=[1.9,1.55,1.45,.92,1.6,1.4,1.25,.9,.72,1,1.35,1.25]
    if(p.hp<lifeMax(p)*.6)priority[11]=2.3
    // Later cards have neutral weight. One undefined weight used to poison
    // the entire draw with NaN, leaving solo simulations in camp forever.
    const scores=p.options.map(i=>this.random()*(this.mode==='novice'?1:(priority[i]??1)))
    return p.options[scores.indexOf(Math.max(...scores))]
  }
  command(t,p,s,map){
    const {cfg:c,random:r}=this,novice=this.mode==='novice'
    const eye=point(p,EYE),cmd={n:t+1,at:Math.max(0,t-lag),f:0,r:0,gun:p.gun}
    if(!s)return cmd
    const interval=t>=this.scanned
    if(interval){
      this.scanned=t+3
      // Smooth correlated two-axis error. Three independent uniforms give unit variance.
      const noise=()=>2*(r()+r()+r()-1.5)
      const smooth=.82
      this.ex=smooth*this.ex+Math.sqrt(1-smooth*smooth)*noise()
      this.ey=smooth*this.ey+Math.sqrt(1-smooth*smooth)*noise()
      const fov=(this.ads?(p.loadout[p.gun]===2?31:42):53)*rad
      const visible=[],threats=[]
      for(const e of s.mobs){
        const a=angle(p,e),d=dist(p,e),gap=Math.abs(diff(p.yaw,a))
        const wind=e.phase==='wind'&&e.victim===p.id
        if(wind)threats.push(e)
        if(gap>fov)continue
        const body=target(e),chest=point(body,body.h*.55)
        if(!line(eye,chest,map)&&!line(eye,body.weak,map))continue
        const score=d*.39+gap*6-(e.id===this.focus?6:0)-(wind?2.4:0)-(e.kind==='titan'?5:0)
          -(this.focusLinks&&e.link?50:0)
        visible.push({e,d,body,chest,score})
      }
      // Test a player who understands the mirror counter. Require that a
      // crystal is actually in the field of view and in front of the boss.
      for(const e of s.hazards){
        if(e.type!=='prism'||!e.facets||e.to!==p.id&&novice)continue
        const d=dist(p,e),gap=Math.abs(diff(p.yaw,angle(p,e)))
        if(gap>fov||!clearLens(eye,e,map,s.mobs.map(target),s.hazards))continue
        const score=d*.39+gap*6-(e.id===this.focus?6:0)-(e.to===p.id?19:4)
        visible.push({e:{...e,vx:0,vz:0},d,body:{weak:e},chest:e,score})
      }
      visible.sort((a,b)=>a.score-b.score)
      const pick=visible[0]
      if(this.focus!==(pick?.e.id||0)){
        this.focus=pick?.e.id||0
        this.adopt=t+Math.round((novice?5:3)+4*r())
        this.precise=r()<c.weak
        this.ads=!!pick&&pick.d>10&&p.loadout[p.gun]!==1&&r()<(novice?.46:.78)
      }
      if(!pick&&s.mobs.length&&t>=this.radar){
        // Red minimap pips give a rough bearing, never a point to shoot through cover.
        const marked=this.focusLinks?s.mobs.filter(e=>e.link):[]
        const ping=(marked.length?marked:s.mobs.slice()).sort((a,b)=>dist(p,a)-dist(p,b))[0]
        this.bearing=angle(p,ping)+rad*(r()-.5)*22
        this.radar=t+Math.round((novice?36:22)+24*r())
      }else if(!s.mobs.length)this.bearing=p.yaw
      this.look=pick||null
      const wave=s.hazards.some(a=>a.type==='wave'&&Math.abs(dist(p,a)-a.r)<7)
      const blade=s.hazards.some(h=>h.type==='wheel')&&ringCue(s,p,lag*1000/HZ)?.stage==='jump'
      const danger=s.hazards.some(a=>a.type==='prism'?a.locked&&inCut(a,p,map):a.type!=='wave'&&dist(p,a)<a.r+.3)||wave||blade||s.shots?.some(a=>a.seek===p.id&&dist(p,a)<8)
      const threat=threats.find(e=>e.action!=='shot')||threats[0]
      if((danger||threat)&&t>=this.alert){
        this.alert=t+Math.floor(35+20*r())
        if(r()<c.dodge){
          this.evade=t+Math.floor(27+18*r())
          this.dir=r()<.5?-1:1
          if(wave||blade||threat?.action==='slam'||p.dash>0)cmd.jump=true
          else cmd.dash=true
        }
        if(threat&&!pick)this.bearing=angle(p,threat)
      }
      if(t>=this.walk){
        this.walk=t+Math.round((novice?51:30)+43*r())
        this.forward=this.strafe=0
        const allies=s.players.filter(q=>q.id!==p.id&&!q.hp).sort((a,b)=>dist(p,a)-dist(p,b))
        const help=allies[0]
        this.aid=help&&(help.id===this.aid||r()<(novice?.28:.61))?help.id:0
        const drop=s.drops.find(d=>(d.kind==='core'||p.hp<.8*lifeMax(p))&&dist(p,d)<14&&
          Math.abs(diff(p.yaw,angle(p,d)))<1.1&&line(eye,point(d,.6),map))
        this.loot=drop&&r()<(novice?.39:.72)?drop.id:0
        if(!pick){
          this.forward=s.mobs.length?1:0
          this.strafe=r()<.43?r()<.5?-1:1:0
        }else if(r()>c.still){
          this.strafe=r()<.83?r()<.5?-1:1:0
          this.forward=pick.d<5?-1:pick.d>(p.loadout[p.gun]===1?9:18)?1:0
        }
        if((this.forward||this.strafe)&&r()<(novice?.08:.19))cmd.jump=true
      }
      if(t>=this.review){
        this.review=t+Math.round(27+36*r())
        if(pick&&t>=this.swap&&!p.swap&&r()<c.swap){
          const desired=pick.d<7?1:pick.d>18?2:p.hero
          const usable=i=>i>=0&&(p.ammo[i]||p.stock?.[i]>0)
          cmd.gun=[p.loadout.indexOf(desired),0,1].find(usable)??2
          this.swap=t+HZ*5
        }
        const useful=p.hero===1?(pick?.d<11||p.sh<shieldMax(p)*.36):
          visible.length>=2||threat||pick?.e.kind==='titan'||pick?.e.elite||p.reload
        if(!p.skill&&useful&&r()<c.cast*(threat||danger?1.9:1))cmd.skill=true
        if(!pick&&p.ammo[p.gun]<cap(p)*.48&&r()<.6)cmd.reload=true
      }
    }
    const pick=this.look,assist=s.players.find(q=>q.id===this.aid&&!q.hp)
    const go=assist||s.drops.find(d=>d.id===this.loot)
    let yaw=this.bearing,pitch=0
    if(pick){
      const aim=this.precise?pick.body.weak:pick.chest
      // Partial tracking of moving targets. Predicted self-position is current.
      const lead=novice?.035:.105
      const pos={x:aim.x+pick.e.vx*lead,z:aim.z+pick.e.vz*lead}
      yaw=angle(eye,pos)
      pitch=Math.atan2(aim.y-eye.y,dist(eye,pos))
    }
    const spread=c.sigma*rad*(this.ads?.72:1)*(p.air?1.5:1)
    const rate=c.yawRate*rad/HZ*(this.ads?.75:1)
    const smooth=1-Math.exp(-1/(HZ*c.tracking))
    const step=(d,err)=>clamp((d+err*spread)*smooth,-rate,rate)
    cmd.yaw=p.yaw+step(diff(p.yaw,yaw),this.ex)
    cmd.pitch=clamp(p.pitch+step(pitch-p.pitch,this.ey),-1.46,1.46)
    cmd.ads=this.ads
    cmd.f=this.forward;cmd.r=this.strafe
    if(go){
      const a=diff(cmd.yaw,angle(p,go)),d=dist(p,go)
      cmd.f=cmd.r=0
      const inRange=assist&&d<2.65&&line(point(p,1.4),point(go,.84),map)
      if(inRange)cmd.use=true
      else{
        if(Math.abs(Math.cos(a))>.38)cmd.f=Math.sign(Math.cos(a))
        if(Math.abs(Math.sin(a))>.38)cmd.r=Math.sign(Math.sin(a))
      }
    }
    let objective=s.travel?.length?map.points[s.travel[0]]:null
    if(!pick&&!objective&&!go&&s.mobs.length)objective=s.mobs[0]
    if((objective||assist)&&!cmd.use){
      const next=toward(map,p,assist||objective,t)
      const dest=angle(p,next)
      if(!pick)cmd.yaw=p.yaw+clamp(diff(p.yaw,dest),-rate,rate)
      cmd.f=Math.cos(dest-cmd.yaw);cmd.r=Math.sin(dest-cmd.yaw)
      if(!pick&&dist(p,next)>9&&!p.dash&&r()<.023)cmd.dash=true
    }
    if(t<this.evade&&!cmd.use){cmd.f=0;cmd.r=this.dir}
    const gate=rad*((novice?8:5)+(pick?.d<5?6:0))
    cmd.fire=!!pick&&t>=this.adopt&&!cmd.use&&Math.abs(diff(cmd.yaw,yaw))<gate&&Math.abs(pitch-cmd.pitch)<gate
    cmd.held=cmd.fire&&this.trigger;this.trigger=cmd.fire
    return cmd
  }
}
