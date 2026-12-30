import {starObjective} from './star-objective.js'
import {drawHiveSight,forkedHive,hiveCue} from './hive-cues.js'
import {districtPlace,districtColor} from '../shared/district-guide.js'
import {formationRole,threat,breakTarget,formationMap,relayCue} from './formation-cues.js'
import {factions} from '../shared/factions.js'
import {stationNames} from '../shared/camp.js'
import * as T from 'three'
import {reticleFade} from './aiming.js'
import {drawFieldSight,hasFieldSight} from './field-sights.js'
import {maps} from '../shared/maps.js'
import {clamp,angle,diff,dist,beasts,heroes,point,line,EYE,moves,loadTime,lifeMax} from '../shared/rules.js'
import {weak,clearLens,target} from '../shared/target.js'
import {equippedGun} from '../shared/weapons.js'
import {guardian} from '../shared/guardians.js'
import {chart} from './chart.js'
import {approaching} from './dodge.js'
import {openHunt,nearbyBell} from '../shared/bells.js'
import {prismWidth,prismReach,prismCharge,inCut,cutLeft} from '../shared/prism.js'
import {firstShotRange} from '../shared/pass.js'
import {enemyAffixes,enemyRoles} from '../shared/enemy-roles.js'
import {expeditionColors,expeditionMarkers,expeditionTuning,nearbyExpedition} from '../shared/expedition.js'
const PI=Math.PI,TAU=PI*2
const coarse=globalThis.matchMedia?.('(pointer:coarse)')?.matches
const v=new T.Vector3()
const ink='#09121e',amber='#ffd686',aqua='#72fbea',white='#fff9ed',violet='#eab7ff'
const impactSpan=.13,cutWindow=.48
const roleTelegraph={bulwark:'铜垒刃斩',mender:'修复蓄能',runner:'燃芯扑击',weaver:'布网蓄能',spotter:'引猎呼叫',jammer:'缚步狙线',stalker:'伏影扑击'}
const hex=color=>'#'+color.toString(16).padStart(6,'0')
const damageStyle={
  body:{prefix:'',color:white,size:20,span:.58,pop:.14,stretch:.16,rise:1},
  weak:{prefix:'弱点 ',color:amber,size:25,span:.66,pop:.16,stretch:.28,rise:1.13},
  lucky:{prefix:'幸运 ',color:'#ffa9e8',size:25,span:.69,pop:.13,stretch:.36,rise:1.16},
  interrupt:{prefix:'破招 ',color:aqua,size:26,span:.72,pop:.21,stretch:.34,rise:1.19},
  shieldBreak:{prefix:'破盾 ',color:'#97ecff',size:24,span:.65,pop:.15,stretch:.31,rise:1.14},
  armorBreak:{prefix:'破甲 ',color:'#e4bc94',size:24,span:.65,pop:.15,stretch:.31,rise:1.14},
  kill:{prefix:'击杀 ',color:'#ff9777',size:27,span:.76,pop:.23,stretch:.40,rise:1.28}
}
const reactionStyle={
  flashover:{prefix:'闪燃 ',color:'#ffad68',size:26,span:.70,pop:.13,stretch:.38,rise:1.22},
  overload:{prefix:'过载 ',color:'#b7adff',size:26,span:.70,pop:.16,stretch:.35,rise:1.19},
  shatter:{prefix:'碎裂 ',color:'#b5f5ff',size:26,span:.70,pop:.11,stretch:.32,rise:1.16}
}
const materialTint=new Map([['shield','#97ecff'],['armor','#e4bc94']])
const markTint={shock:'#b7adff',ember:'#ff9c67',frost:'#8be9ff'}
function defenseMark(c,x,y,shield){
  c.beginPath();c.moveTo(x-4,y-3);c.lineTo(x+4,y-3);c.lineTo(x+3,y+2)
  if(shield)c.lineTo(x,y+4)
  c.lineTo(x-3,y+2);c.closePath()
  c.strokeStyle=ink;c.lineWidth=3;c.stroke()
  c.fillStyle=materialTint.get(shield?'shield':'armor');c.fill()
}
function arc(c,x,y,r,start=0,end=TAU){c.beginPath();c.arc(x,y,r,start,end)}
function text(c,value,x,y,color){
  c.strokeStyle='#080e18ae';c.lineWidth=3;c.strokeText(value,x,y)
  c.fillStyle=color;c.fillText(value,x,y)
}
function prismEdge(c,hazards,p,map,w,y,small){
  let soon=Infinity
  for(const h of hazards)if(h.type==='prism'&&h.locked&&h.facets){
    const left=cutLeft(h)
    if(left<=cutWindow&&left<soon&&inCut(h,p,map))soon=left
  }
  if(soon===Infinity)return
  // A peripheral warning, not a suggested escape path through other cuts.
  const urgent=1-soon/cutWindow,inset=small?10:18,len=small?15:23
  c.save();c.globalAlpha=.65+.35*urgent
  c.beginPath()
  for(const side of [1,-1]){
    const x=side>0?inset:w-inset
    c.moveTo(x,y-len);c.lineTo(x+side*7,y-len*.56)
    c.lineTo(x+side*7,y+len*.56);c.lineTo(x,y+len)
  }
  c.lineWidth=6;c.strokeStyle=ink;c.stroke()
  c.lineWidth=2.4+1.6*urgent;c.strokeStyle='#ffcb81';c.stroke();c.restore()
}
export class Overlay{
  constructor(canvas){this.canvas=canvas;this.c=canvas.getContext('2d');this.reset()}
  resize(w,h){
    this.w=w;this.h=h
    const r=Math.min(devicePixelRatio,1.62,Math.sqrt(4300000/(w*h)))
    this.canvas.width=Math.round(w*r);this.canvas.height=Math.round(h*r)
    this.c.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0)
  }
  reset(){
    this.numbers=[];this.side=1;this.pulse=0;this.hit=0;this.hitColor=null;this.impact=null
    this.hurt=0;this.dirs=[];this.dash=0;this.spotted=0;this.warning='';this.comboBroken=0;this.combo=null;this.assist=null;this.assistLeft=0;this.vaultCue=false
  }
  // Show local recoil immediately. Only an accepted server hit can
  // light the centre cross, even if a predicted ray touched a body.
  shoot(){this.pulse=1}
  event(e,id){
    if(e.type==='hit'&&e.by===id){
      const reaction=Object.hasOwn(reactionStyle,e.reaction)?reactionStyle[e.reaction]:null,lucky=e.lucky===true
      const broken=e.broken?(e.layer==='shield'?damageStyle.shieldBreak:e.layer==='armor'?damageStyle.armorBreak:null):null
      const style=e.kill?damageStyle.kill:e.stun?damageStyle.interrupt:
        reaction||broken||(lucky?damageStyle.lucky:e.crit?damageStyle.weak:damageStyle.body)
      this.hit=e.kill?.26:.158;this.crit=e.crit;this.kill=e.kill
      this.hitColor=null
      if(!e.kill&&!e.stun)this.hitColor=reaction||broken||lucky?style.color:e.crit?null:materialTint.get(e.layer)
      if((e.kill||e.stun||reaction)&&(reaction||e.layer||e.element||typeof e.lucky==='boolean')){
        const rank=e.kill?3:e.stun?2:1
        if(!this.impact||rank>this.impact.rank)this.impact={left:impactSpan,color:style.color,rank}
      }
      if(this.numbers.length>=24)this.numbers.shift()
      this.numbers.push({d:e.d,x:e.pos.x,y:e.pos.y,z:e.pos.z,age:0,style,w:(this.side*=-1)})
    }
    if(e.type==='hurt'&&e.id===id){
      this.hurt=.46;this.dirs.push({angle:e.heading,t:.67})
    }
    if(e.type==='dash'&&e.id===id)this.dash=.29
    if(e.type==='formation'&&e.intent==='cancel'&&e.partner&&this.combo?.owner===e.owner&&this.combo.partner===e.partner)
      this.comboBroken=.75
    if(e.covered&&e.by&&e.intent==='cancel'&&(id===e.covered||id===e.by)){
      this.assist=e;this.assistLeft=1.55
    }
    if(e.type==='squad'&&e.role==='spotter'&&e.target===id)this.spotted=2.8
    if((e.type==='intercept'||e.type==='chip'||e.type==='shatter')&&e.by===id){
      this.hit=.205;this.crit=e.type!=='chip';this.kill=e.type==='shatter';this.hitColor=null
    }
  }
  draw(state,p,cam,ads,dt,t,opt){
    const {c,w,h}=this,x=w/2,y=h/2,map=maps[state.zone],small=w<760||h<540
    const project=o=>{
      v.set(o.x,o.y,o.z).project(cam)
      return v.z<0||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1?null:[x*(1+v.x),y*(1-v.y)]
    }
    c.clearRect(0,0,w,h)
    c.textAlign='center';c.lineJoin='round';c.lineCap='round'
    this.hurt=Math.max(0,this.hurt-dt);this.hit=Math.max(0,this.hit-dt)
    this.dash=Math.max(0,this.dash-dt);this.pulse=Math.max(0,this.pulse-7*dt)
    this.spotted=Math.max(0,this.spotted-dt)
    if(this.assist&&(this.assistLeft-=dt)<=0)this.assist=null
    this.comboBroken=Math.max(0,this.comboBroken-dt)
    const impact=this.impact
    if(impact){
      // Render-only impulse, behind incoming warnings and transparent near the sight.
      if(opt.shake&&p.hp&&!opt.map){
        c.save();c.translate(x,y);c.scale(x,y)
        const g=c.createRadialGradient(0,0,.78,0,0,1.13)
        g.addColorStop(0,impact.color+'00');g.addColorStop(1,impact.color)
        c.globalAlpha=.23*opt.shake*(1-.45*ads)*(impact.left/impactSpan)**2
        c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
      }
      if((impact.left-=dt)<=0)this.impact=null
    }
    const red=this.hurt+(p.hp<28?.13+.06*Math.sin(t*6):0)
    if(red||p.inv>.33){
      const g=c.createRadialGradient(x,y,h*.245,x,y,Math.max(w,h)*.63)
      g.addColorStop(0,'#05090f00');g.addColorStop(1,red?'rgba(249,41,16,'+red+')':'#42fbef49')
      c.fillStyle=g;c.fillRect(0,0,w,h)
    }
    if(this.dash>0&&opt.shake){
      c.save();c.translate(x,y);c.globalAlpha=this.dash*1.42*opt.shake
      c.strokeStyle='#aefffa';c.lineWidth=1.25
      for(let i=0;i<39;i++){
        const a=i*2.39,len=.8+.16*Math.sin(t*20+i)
        c.beginPath();c.moveTo(Math.sin(a)*len*x,Math.cos(a)*len*y)
        c.lineTo(Math.sin(a)*1.32*x,Math.cos(a)*1.32*y);c.stroke()
      }
      c.restore()
    }
    const bearing=(a,color,r,thickness)=>{
      c.save();c.translate(x,y);c.rotate(a-p.yaw);c.strokeStyle=color;c.lineWidth=thickness
      arc(c,0,0,r,-1.735,-1.406);c.stroke()
      c.beginPath();c.moveTo(-6,-r-2);c.lineTo(0,-r-8);c.lineTo(6,-r-2);c.stroke()
      c.restore()
    }
    this.dirs=this.dirs.filter(d=>{d.t-=dt;c.globalAlpha=clamp(d.t*3,0,1);bearing(d.angle,'#ff583f',.15*h,4);return d.t>0})
    c.globalAlpha=1
    if(p.hp&&!state.wait&&!state.paused&&!opt.map)prismEdge(c,state.hazards,p,map,w,y,small)
    c.font='bold '+(small?11:14)+'px system-ui'
    const tags=[]
    if(state.players.length>1)tags.push([0,small?104:185,small?136:205,small?65:112])
    if(this.warning)tags.push([x,(coarse&&w>h?h*.66+4:h*.63)+(small?10:15),c.measureText(this.warning).width*.67+23,small?28:36])
    if(state.site===4){
      const portrait=coarse&&w<=610&&w<h
      tags.push([0,0,small?205:253,small?74:111])
      tags.push([x,h*(portrait?.17:.04)+(small?22:36),Math.min(w*(portrait?.325:.19),282)+8,small?40:62])
    }
    // Place short labels in nearby rows; keep the reticle free when
    // multiple players and their focus marks line up at a distance.
    const slot=(label,u,j,important=false)=>{
      const a=Math.max(24,c.measureText(label).width*.5+4),step=small?22:26
      u=clamp(u,a+3,w-a-3)
      for(const delta of [0,-1,1,-2,2,-3,3]){
        const v=j+step*delta
        if(v<17||v>h-17||Math.abs(u-x)<a+30&&Math.abs(v-y)<34)continue
        if(tags.some(([X,Y,W=38,H=step-2])=>Math.abs(u-X)<a+W&&Math.abs(v-Y)<H))continue
        tags.push([u,v,a])
        return [u,v]
      }
      if(important)return [u,clamp(j,18,h-18)]
    }
    const ping=(o,label,color)=>{
      const a=angle(p,o)-p.yaw
      text(c,label,x+x*.68*Math.sin(a),y-y*.56*Math.cos(a),color)
    }
    for(const i of state.travel||[]){
      if(i===p.flight)continue // the destination already appears in the flight hint
      const pt=map.points[i],color=i===4?'#ffad7d':amber
      if((ads>.32||i===4)&&state.mobs.some(e=>e.post===i&&e.hp&&dist(p,e)<=(i===4?104:74)&&
        project(weak(e))&&line(point(p,EYE),weak(e),map)))continue
      const a=diff(p.yaw,angle(p,pt)),range=Math.round(dist(p,pt))
      const marker=project(point(pt,6.8))
      const len=small?57:90,pad=small?51:84
      let u=marker?marker[0]:a>0?w-pad:pad,j=marker?marker[1]:h*.396
      u=clamp(u,pad,w-pad)
      j=clamp(j,h*.257,h*.7)
      if(Math.abs(u-x)<len&&Math.abs(j-y)<62)j=y-(small?68:88)
      if(tags.some(([X,Y])=>Math.abs(u-X)<1.6*len&&Math.abs(j-Y)<58))j+=j<h*.5?62:-62
      tags.push([u,j+8,len*.8,small?37:44])
      c.fillStyle='#071522ba';c.fillRect(u-len*.79,j-13,len*1.58,small?36:45)
      text(c,(marker?'':a>0?'› ':'‹ ')+pt.name,u,j+2,color)
      text(c,range+' m',u,j+(small?18:22),white)
      c.beginPath();c.moveTo(u-6,j+(small?27:38));c.lineTo(u,j+(small?32:43));c.lineTo(u+6,j+(small?27:38))
      c.lineWidth=2;c.strokeStyle=color;c.stroke()
    }
    if(state.travel?.includes(4)&&ads<.26)for(const r of map.pass.routes){
      const d=dist(p,r)
      if(d<13||d>77||p.z<map.pass.slice-1)continue
      const [a,b]=r.gate,{mast}=r
      const flag=p.z>mast.z+6?{x:mast.x,y:mast.top+3.45,z:mast.z}:
        {x:(a.x+b.x)*.5,z:a.z,y:Math.max(a.top,b.top)+4.6}
      const aim=project(flag)
      if(!aim||!line(point(p,EYE),flag,map))continue
      const name=r.name+' · '+(r.high?'远射':state.drops.some(d=>d.pass)?'补给':'隐蔽')
      const pt=slot(name,aim[0],aim[1]-clamp(1.32*h/d,19,51))
      if(pt)text(c,name,...pt,r.high?amber:aqua)
    }
    let solids
    for(const m of state.hazards)if(m.type==='prism'&&m.facets){
      const mine=m.to===p.id
      const pt=project(m),color=m.locked?'#ff7749':aqua
      if(!pt){
        if(mine)bearing(angle(p,m),color,.203*h,3.2)
        continue
      }
      solids??=state.mobs.filter(q=>q.hp).map(target)
      if(!clearLens(point(p,EYE),m,map,solids,state.hazards))continue
      const [u,j]=pt,r=clamp(h*.45*cam.projectionMatrix.elements[5]/Math.max(1,cam.position.distanceTo(m)),14,h*.172)
      c.save()
      if(mine){
        const first=-PI*.5,last=first+prismCharge(m)*TAU
        arc(c,u,j,r,first,last)
        c.strokeStyle=ink;c.lineWidth=4;c.stroke()
        c.strokeStyle=color;c.lineWidth=1.8;c.stroke()
        const label=slot('追日镜',u,j-r-22)
        if(label)text(c,'追日镜',...label,color)
      }
      for(let i=0;i<3;i++){
        c.save();c.translate(u+(i-1)*12,j-r-6);c.rotate(PI*.25)
        c.fillStyle=i<m.facets?mine?color:amber:'#322636'
        c.strokeStyle=ink;c.lineWidth=1.6
        c.fillRect(-3,-3,6,6);c.strokeRect(-3,-3,6,6)
        c.restore()
      }
      c.restore()
    }
    for(const s of state.shots)if(s.seek){
      if(s.seek===p.id&&!approaching(s,p))continue
      const pt=project(s)
      if(!pt){if(s.seek===p.id)bearing(angle(p,s),s.cutoff?'#ffe84d':'#ff4729',.182*h,3.4);continue}
      const r=clamp(h*.39/Math.max(1,dist(p,s)),10,48)
      c.strokeStyle=s.cutoff?'#ffe85b':'#ffcf78';c.lineWidth=s.cutoff?2.4:1.8
      for(let j=0;j<4;j++){
        arc(c,...pt,r,j*PI/2+.19,j*PI/2+.78);c.stroke()
      }
      if(s.cutoff&&s.seek===p.id){
        c.beginPath()
        const d=r+8
        c.moveTo(pt[0],pt[1]-d);c.lineTo(pt[0]+d,pt[1]);c.lineTo(pt[0],pt[1]+d);c.lineTo(pt[0]-d,pt[1]);c.closePath()
        c.strokeStyle='#411c0be3';c.lineWidth=4.2;c.stroke()
        c.strokeStyle=s.spent?'#ff8d36':'#ffeb54';c.lineWidth=2;c.stroke()
      }
    }
    for(const mark of state.signals||[]){
      const author=state.players.find(q=>q.id===mark.by)
      if(!author)continue
      const focus=mark.mob&&state.mobs.find(m=>m.id===mark.mob)
      const pos=focus?point(focus,(guardian(focus)||beasts[focus.kind]).h+.94):point(mark.pos,.34)
      const pt=project(pos)
      const color=mark.kind==='help'?amber:heroes[author.hero].color
      const label=({here:'集合',focus:'集火',help:'求援'})[mark.kind]
      if(!pt){ping(pos,'◆ '+label,color);continue}
      const place=districtPlace(map,pos)
      const message='◆ '+label+(place?' · '+place:'')+'  '+(mark.by===p.id?'我':author.name)+'  '+Math.round(dist(pos,p))+' m'
      const at=slot(message,...pt,mark.kind==='help')
      if(!at)continue
      c.globalAlpha=clamp((mark.until-state.time)*3,0,1)
      text(c,message,...at,color)
      c.globalAlpha=1
    }
    for(const q of state.players){
      if(!q.online||q.id===p.id)continue
      const d=Math.round(dist(p,q)),far=d>=29
      const risk=state.hazards.some(a=>a.type==='brand'&&a.owner===q.id&&dist(p,a)<a.r&&Math.abs(q.y-p.y)<4.4)
      const pt=project(point(q,q.hp?2.28:1.36))
      if(!pt){
        if(!q.hp)ping(q,'✚ 救队友 '+d+' m',amber)
        else if(risk)bearing(angle(p,q),'#ff6649',.265*h,3.1)
        continue
      }
      const label=q.hp?q.name+(far||risk?' '+d+' m':''):'✚ '+q.name+(state.revives&&q.down?' · '+Math.ceil(q.down)+'s':' · 救援')
      const at=slot(label,...pt,!q.hp||risk)
      if(!at)continue
      const [u,j]=at
      if(Math.abs(j-pt[1])>13){
        c.strokeStyle='#87f6f277';c.lineWidth=1
        c.beginPath();c.moveTo(u,j+Math.sign(pt[1]-j)*10);c.lineTo(pt[0],pt[1]);c.stroke()
      }
      text(c,label,u,j,risk?'#ff8d64':q.hp?aqua:amber)
      c.fillStyle=ink;c.fillRect(u-22,j+4,44,4)
      c.fillStyle=aqua;c.fillRect(u-21,j+5,42*Math.min(1,q.hp/lifeMax(q)),2)
    }
    const danger=threat(state,p,map),chain=relayCue(state,p,map),source=danger||chain?.h
    // If both attacks overlap, breaking the caster stops both. A partner
    // alone only stops the extra strike, so never direct base fire to it.
    this.combo=danger?.partner?danger:danger&&state.hazards.find(h=>h.type==='formation'&&h.owner===danger.owner&&h.partner&&h.life>0)
    const focus=source&&breakTarget(source,state,p,map,project,x,y)
    // The break cue claims one existing nameplate, after squad/boss labels.
    const first=focus?.mob
    if(first){
      const edge=small?112:Math.min(69,h*.082)*2+42
      tags.push([w,0,edge,edge])
    }
    for(const e of first?[first,...state.mobs.filter(e=>e!==first)]:state.mobs){
      if(!e.hp)continue
      const priority=e===first
      const relay=p.relayLeft>0&&p.relayId===e.id,execute=p.ultTarget===e.id
      if(e.cloaked&&!relay&&!execute)continue
      const wind=e.phase==='wind',isBoss=e.kind==='titan',height=(guardian(e)||beasts[e.kind]).h
      const front=project(point(e,height*.72))
      if(e.post){
        // Draw sentries only through real lines of sight. The world marker
        // floats above a moving target without occluding the head.
        const d=dist(e,p)
        if(!front||d>(isBoss?104:74)||!line(point(p,EYE),weak(e),map))continue
        if(!state.travel?.includes(e.post))continue
        const form=guardian(e)
        const label=isBoss?
          (ads>.32&&d>=firstShotRange?'先射'+form.spot+'可破招':form.name.split(' · ')[1]+' · '+Math.round(d)+' m'):
          ads>.32?'击中哨兵即开战':'哨兵 · '+Math.round(d)+' m'
        const pin=project(point(e,height+.47))
        if(pin){
          const at=slot(label,pin[0],pin[1]-18)
          if(at){
            c.lineWidth=1.2;c.strokeStyle='#ffce88bf'
            c.beginPath();c.moveTo(at[0],at[1]+7);c.lineTo(pin[0],pin[1]);c.stroke()
            text(c,label,...at,amber)
          }
        }
        continue
      }
      if(wind&&(formationRole(e.action)?danger?.owner===e.id:e.victim===p.id)&&(!front||Math.abs(front[0]-x)>w*.39))
        bearing(angle(p,e),'#ff9939',.21*h,2.5)
      if(e.link&&!front)bearing(angle(p,e),violet,.235*h,3.4)
      const courier=e.bounty?'鎏金信使 · '+clamp(Math.ceil(e.bounty-state.time),0,10)+'s':''
      const letter=state.story?.mark===e.id
      if(letter&&!front)ping(e,'金标使者',amber)
      if(courier&&!front)ping(e,courier,amber)
      if(!courier&&!letter&&!isBoss&&state.site!==4&&!state.travel?.length&&state.total-state.fallen<=2&&dist(p,e)>22){
        const label='◆ '+Math.round(dist(p,e))+' m'
        if(front)text(c,label,front[0],Math.max(31,front[1]-32),'#ff9b71')
        else ping(e,label,'#ff9b71')
      }
      const exposedMask=e.phase==='strike'&&(isBoss&&e.action==='wheel'||e.kind==='hawk')
      const d=dist(p,e),eye=point(p,EYE),role=enemyRoles[e.role],affix=enemyAffixes[e.affix]
      const material=(e.sh||e.ar)&&d<37,status=markTint[e.element]
      if(!front||!line(eye,point(e,height*.82),map))continue
      if((relay||execute)&&line(eye,weak(e),map)){
        const at=project(weak(e))
        if(at){
          const radius=clamp((isBoss?720:275)/Math.max(1,d)+7,14,57)
          const turn=execute?0:state.time*1.75
          c.strokeStyle=execute?amber:aqua;c.lineWidth=2
          for(let i=0;i<4;i++){
            const f=i*PI*.5+turn
            arc(c,...at,radius,f+.22,f+.71);c.stroke()
          }
        }
      }
      if(!priority&&!courier&&!wind&&!exposedMask&&!e.elite&&!e.link&&!material&&!status&&e.max===e.hp&&!(role&&d<21))continue
      if((wind||exposedMask||priority)&&!e.ward&&(priority?focus.interrupt:!e.steadfast&&d<(exposedMask?54:34))&&line(point(p,EYE),weak(e),map)){
        const aim=project(weak(e))
        if(aim){
          const rad=clamp((isBoss?540:179)/dist(e,p),7,isBoss?46:19)
          c.strokeStyle=exposedMask||priority?aqua:amber;c.lineWidth=1.7
          for(let i=0;i<4;i++){
            const r=i*PI/2
            arc(c,...aim,rad,r+.48,r+1.11);c.stroke()
          }
        }
      }
      if(isBoss)continue
      const pt=project(point(e,beasts[e.kind].h+.24))
      if(!pt)continue
      let [u,j]=pt
      const width=clamp(831/(d+1),34,74)
      const name=role?.name??beasts[e.kind].name
      const order=priority?(focus.interrupt?'射弱点':'集火')+' · '+(this.combo?'断合击':source.type==='relay'?'断追击':name):''
      const desc=courier||order||(e.link?'灵链守卫':letter&&!wind?'金标使者':
        wind?roleTelegraph[e.role]??moves[e.action]?.name??name:e.phase==='stun'?'破招':
        e.elite||role&&d<21?(state.hunt?.leader===e.id?'猎钟 · ':affix?affix.name+' · ':e.elite?'精英 · ':'')+name:'')
      const half=Math.max(width*.5+4,desc?c.measureText(desc).width*.5+3:0)
      const overlap=([s,f,a=34,b=20])=>Math.abs(s-u)<a+half&&Math.abs(f-j)<b
      const central=Math.abs(u-x)<half+27
      if(priority&&central&&Math.abs(j-y)<40)j=y-40
      if(tags.some(overlap))j-=24
      if(j<20||central&&Math.abs(j-y)<33||tags.some(overlap)||priority&&(u<half||u>w-half))continue
      tags.push([u,j,half])
      if(desc)text(c,desc,u,j-6,priority?aqua:e.link?violet:letter||courier||wind?amber:affix?hex(affix.color):role?hex(role.color):e.elite?amber:aqua)
      c.fillStyle='#110e15db';c.fillRect(u-width*.5-1,j-1,width+2,5)
      c.fillStyle=courier||e.elite?'#ffb747':'#ff6349';c.fillRect(u-width*.5,j,width*e.hp/e.max,3)
      if(material)defenseMark(c,u-width*.5-8,j+1,!!e.sh)
      if(status){
        const k=u+width*.5+8
        c.beginPath();c.moveTo(k,j-3);c.lineTo(k+4,j+1);c.lineTo(k,j+5);c.lineTo(k-4,j+1);c.closePath()
        c.strokeStyle=ink;c.lineWidth=2;c.stroke();c.fillStyle=status;c.fill()
      }
      if(chain?.h.owner===e.id){
        c.fillStyle=violet;c.fillRect(u-width*.5,j+5,width*chain.h.life/chain.h.span,2)
      }else if(wind){c.fillStyle='#ffe378';c.fillRect(u-width*.5,j+5,width*e.progress,1.7)}
    }
    const star=starObjective(state,p)
    if(ads<.22&&!p.flight)for(const marker of state.expedition.markers){
      const d=dist(p,marker),pin=point(marker,marker.id.startsWith('wind-')?2.82:1.78)
      if(d<2.6&&(star||nearbyExpedition(map,[marker],p))||d>46||!line(point(p,EYE),pin,map))continue
      const spec=expeditionMarkers[marker.id],pt=project(pin)
      if(!pt)continue
      const label=star?star.label+' · '+star.world:spec.label+' · '+(marker.until===undefined?Math.round(d)+' m':Math.max(0,marker.until-state.time).toFixed(1)+' s')
      const at=slot(label,pt[0],pt[1]-12)
      if(at)text(c,label,...at,hex(expeditionColors[spec.kind]))
    }
    if(ads<.16&&!p.flight&&openHunt(state))for(const trail of map.trails){
      const g=trail.bell,d=dist(g,p)
      if(d>56||!line(point(p,EYE),g,map))continue
      const pt=project(g)
      if(!pt)continue
      const near=nearbyBell(map,state,p)===trail
      const name=(near?'':small?'靠近 · ':'靠近再射击 · ')+(trail.high?'高地':'谷地')+'猎钟 · '+Math.round(d)+' m'
      const at=slot(name,pt[0],pt[1]-clamp(1.46*h/d,23,116))
      if(at)text(c,name,...at,trail.high?amber:aqua)
    }
    if(ads<.16)for(const pad of map.pads){
      const d=dist(p,pad)
      if(p.flight||d<2.3||d>27||!line(point(p,EYE),point(pad,1),map))continue
      const pt=project(point(pad,2.21))
      if(!pt)continue
      const label='» 风跃台'+(small?'':' · '+map.points[pad.to].name),at=slot(label,...pt)
      if(at)text(c,label,...at,aqua)
    }
    if(state.phase==='forge')for(const q of p.stations??[]){
      const pt=project(point(q,2.28))
      if(!pt||!line(point(p,EYE),point(q,1),map))continue
      const name=q.kind==='blessing'&&p.choice!=null?'圣匣回顾':stationNames[q.kind]
      const label=name+' · '+Math.ceil(Math.hypot(dist(p,q),p.y-q.y))+' 米',at=slot(label,...pt)
      if(at)text(c,label,...at,q.kind==='blessing'?amber:aqua)
    }
    for(const item of state.drops){
      if(item.kind==='relic')continue
      if(item.kind==='spring'){
        if(dist(item,p)>30||!line(point(p,EYE),point(item,1.35),maps[state.zone]))continue
        const pt=project(point(item,2.31))
        if(pt&&Math.hypot(pt[0]-x,pt[1]-y)>54&&ads<.3){
          const label='✧ 风泉 · 全队补给',at=slot(label,...pt)
          if(at)text(c,label,...at,aqua)
        }
        continue
      }
      if(item.kind!=='core')continue
      const hunted=state.hunt&&item.mob===state.hunt.leader
      if(!hunted&&dist(item,p)>32)continue
      const pt=project(point(item,1.86))
      const label=hunted?'◆ 太阳核心 · '+Math.round(dist(item,p))+' m':'◆ 全队增伤'
      if(pt){
        const at=slot(label,pt[0],pt[1]-7)
        if(at)text(c,label,...at,amber)
      }else if(hunted&&state.travel?.length)ping(item,label,amber)
    }
    // Reserve the clearest position for the latest hit. Older numbers drift
    // up into free rows, leaving the sight and urgent dodge prompt visible.
    this.numbers=this.numbers.filter(n=>(n.age+=dt)<n.style.span)
    for(let i=this.numbers.length-1;i>=0;i--){
      const n=this.numbers[i],{style,age}=n
      const pt=project(n),life=1-age/style.span
      if(pt){
        const size=style.size*(small?.74:1)*(1+style.stretch*Math.sin(Math.min(1,age/style.pop)*PI))
        c.font='italic 900 '+Math.round(size)+'px Arial, system-ui'
        const [j,k]=pt
        const label=style.prefix+n.d
        const half=Math.ceil(c.measureText(label).width*.5)+3
        n.side??=Math.abs(j-x)<65?n.w:Math.sign(j-x)
        const nx=clamp(j+n.side*((small?17:27)+half)*(1+.87*age),half+2,w-half-2)
        let ny=k-(small?14:22)-(small?81:128)*style.rise*age
        let free=false
        for(let row=0;row<4;row++,ny-=size*.64){
          if(ny<size+3)break
          if(Math.abs(nx-x)<half+25&&Math.abs(ny-y-size*.4)<size*.5+24)continue
          if(tags.some(([s,f,a=36,b=23])=>Math.abs(s-nx)<half+a&&Math.abs(f-ny+size*.4)<b+size*.42))continue
          free=true
          break
        }
        if(!free)continue
        tags.push([nx,ny-size*.4,half,size*.43])
        c.globalAlpha=Math.min(1,life*3)
        text(c,label,nx,ny,style.color)
        c.globalAlpha=1
      }
    }
    if(p.hp){
      c.save();c.translate(x,y)
      const g=equippedGun(p),spreadShot=g.primary==='scatter',charge=p.charging?p.weaponCharge:p.focus
      const field=hasFieldSight(g)&&(state.phase==='play'||state.phase==='forge')&&!state.wait&&!state.paused&&!opt.map
      if(p.reload){
        arc(c,0,0,22,-PI/2,-PI/2+TAU*(1-p.reload/(p.reloadSpan||loadTime(p))));c.lineWidth=2;c.strokeStyle=amber;c.stroke()
      }else if(field&&forkedHive(g,p)){
        drawHiveSight(c,hiveCue(p,state,map,coarse),p,project,x,y,ads,opt,this.warning,small)
      }else if(field){
        drawFieldSight(c,g,p,state,map,cam,project,x,y,ads,opt,this.warning,small)
      }else if(charge>0){
        c.strokeStyle=charge>=.99?aqua:violet;c.lineWidth=p.charging?3:2
        arc(c,0,0,28,-PI/2,TAU*charge-PI/2);c.stroke()
      }
      {
        const spread=(spreadShot?14:6)+(opt.crosshairDynamic!==false?this.pulse*(spreadShot?9:5)+Math.min(5,Math.hypot(p.vx,p.vz)*.42):0)
        const style=opt.crosshairStyle??'cross',color=opt.crosshairColor??white
        c.globalAlpha=reticleFade(ads)*(1-clamp(p.swap/.15,0,1))
        for(let j=0;j<2;j++){
          c.lineWidth=j?1.75:3.6;c.strokeStyle=j?color:'#111924cc'
          if(style==='cross'&&(!field||p.reload)){
            c.beginPath()
            for(let i=0;i<4;i++){c.rotate(PI/2);c.moveTo(0,spread);c.lineTo(0,spread+6)}
            c.stroke()
          }else if(style==='ring'){arc(c,0,0,spread);c.stroke()}
          arc(c,0,0,j?1.55:2.48);c.fillStyle=c.strokeStyle;c.fill()
        }
        if(style==='cross'&&!p.reload){
          const fan=!p.ads&&(p.forks?.[g.id]==='broadside'||p.forks?.[g.id]==='rake')
          if(fan){
            const edge=spreadShot?spread*2.15:spread+20
            c.globalAlpha*=.8;c.strokeStyle='#ffd689'
            for(const side of [-1,1]){
              c.beginPath();c.moveTo(side*(edge-4),-4);c.lineTo(side*edge,0);c.lineTo(side*(edge-4),4);c.stroke()
            }
          }else if(spreadShot){c.globalAlpha*=.49;arc(c,0,0,spread+2);c.stroke()}
          if(p.charging&&p.forks?.[g.id]==='lance'){
            c.strokeStyle=charge>=.5?aqua:white
            c.beginPath();c.moveTo(0,24);c.lineTo(0,32);c.stroke()
          }
        }
      }
      if(this.hit>0){
        c.globalAlpha=clamp(this.hit*10,0,1)
        c.rotate(PI*.25)
        const v=8+this.hit*18
        for(let j=0;j<2;j++){
          c.beginPath();c.lineWidth=j?2.35:4
          c.strokeStyle=j?(this.kill?'#ff5942':this.hitColor??(this.crit?'#ffe774':white)):'#20101095'
          for(let i=0;i<4;i++){c.rotate(PI/2);c.moveTo(0,v);c.lineTo(0,v+(this.kill?9:6))}
          c.stroke()
        }
      }
      c.restore()
    }
    const full=!!opt.map
    if(this.full!==full){
      this.full=full
      this.canvas.parentElement?.classList.toggle('chart',full)
    }
    this.radar(state,p,small,full,danger||(chain?.danger?chain.h:undefined),focus,star)
  }
  radar(state,p,small,full,danger,focus,star){
    const {c,w,h}=this
    const r=full?Math.min(w,h)*.41:small?40:Math.min(69,h*.082)
    const x=full?w/2:w-r-(small?16:31),y=full?h/2:r+(small?13:27)
    const m=maps[state.zone]
    c.save();c.translate(x,y)
    const sheet=full&&chart(c,m,w,h,state,p),k=full?sheet.k:r/32
    if(!full){
      arc(c,0,0,r+2);c.fillStyle='#0a151fc6';c.fill();c.strokeStyle='#f7db997d';c.lineWidth=1.15;c.stroke();c.clip()
      c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-2.36,-.78);c.closePath();c.fillStyle='#78d2d724';c.fill()
      c.rotate(-p.yaw)
    }
    if(!full)c.translate(-p.x*k,-p.z*k)
    if(!this.charts)this.charts=new Map()
    if(!this.charts.has(m)){
      const canvas=document.createElement('canvas')
      canvas.width=m.w*2+1;canvas.height=m.d*2+1
      const ctx=canvas.getContext('2d'),im=ctx.createImageData(canvas.width,canvas.height)
      m.terrain.forEach((y,j)=>{
        const n=clamp(y/m.peak,0,1),edge=(m.terrain[j+1]??y)-y
        const lum=clamp(1+edge*.96,.65,1.34)*(y%.98<.07&&y>.2?1.37:1)
        im.data.set([(20+95*n)*lum,(43+59*n)*lum,(57+30*n)*lum,193],j*4)
      })
      ctx.putImageData(im,0,0);this.charts.set(m,canvas)
    }
    c.drawImage(this.charts.get(m),-m.w*k,-m.d*k,2*m.w*k,2*m.d*k)
    if(full)sheet.contours()
    c.strokeStyle='#d9deca99';c.strokeRect(-m.w*k,-m.d*k,2*m.w*k,2*m.d*k)
    c.fillStyle='#cec7b467'
    for(const b of m.blocks)c.fillRect((b.x-b.w)*k,(b.z-b.d)*k,b.w*2*k,b.d*2*k)
    // Reinforce the three openings at radar scale. Keep the actual gaps
    // transparent so hard cover and navigable floor remain distinct.
    const quarter=m.district||m.bazaar
    if(quarter&&(full||dist(m.points[1],p)<58)){
      if(m.district){
        c.save()
        c.lineJoin='round';c.lineWidth=full?1.6:1.2
        c.strokeStyle=districtColor(m)+'85'
        for(const key in quarter.routes){
          c.beginPath()
          for(const q of quarter.routes[key])c.lineTo(q.x*k,q.z*k)
          c.stroke()
        }
        c.restore()
      }
      c.fillStyle='#ffd997cc'
      for(const b of quarter.blocks){
        c.fillRect((b.x-b.w)*k,(b.z-b.d)*k,Math.max(1,b.w*2*k),Math.max(1,b.d*2*k))
      }
      c.save()
      c.lineCap='round'
      c.strokeStyle='#69e8dbc0';c.lineWidth=full?1.6:1.2
      for(const [key,q] of Object.entries(quarter.doors||{})){
        const dx=key==='side'?0:1.45*k,dz=key==='side'?1.45*k:0
        c.beginPath();c.moveTo(q.x*k-dx,q.z*k-dz);c.lineTo(q.x*k+dx,q.z*k+dz);c.stroke()
      }
      c.restore()
    }
    for(const route of m.trails){
      if(!full&&p.x*route.side<m.heart-53)continue
      const tint=route.high?'#ffbc68':'#7beae5'
      const u=route.bell.x*k,v=route.bell.z*k
      c.save()
      c.beginPath()
      for(const [x,z] of route.path)c.lineTo(x*k,z*k)
      c.strokeStyle=tint+'8c';c.lineWidth=full?2.2:1.45;c.stroke()
      if(full)sheet.trail(route)
      if(full||openHunt(state)){
        const size=full?5.3:4.2
        c.translate(u,v)
        c.strokeStyle=openHunt(state)?tint:'#809395';c.lineWidth=1.7;c.fillStyle=ink
        c.beginPath()
        c.arc(0,0,size*.81,PI,TAU);c.lineTo(size,size*.82);c.lineTo(-size,size*.82);c.closePath()
        c.fill();c.stroke();c.fillStyle=c.strokeStyle;c.fillRect(-1.18,size*1.08,2.36,1.87)
      }
      c.restore()
    }
    if(full||state.travel?.includes(4))for(const road of m.pass.routes){
      const color=road.high?'#ffd07b':'#5afbe5'
      c.save()
      c.strokeStyle=color+(state.travel?.includes(4)?'de':'71')
      c.lineWidth=full?2.3:1.8
      c.beginPath()
      for(const [x,z] of road.path)c.lineTo(x*k,z*k)
      c.stroke()
      if(full)sheet.pass(road)
      c.restore()
    }
    const bridge=m.bridge
    if(bridge){
      c.fillStyle='#daa84e95'
      c.fillRect((bridge.x-bridge.w)*k,bridge.lo*k,2*bridge.w*k,(bridge.hi-bridge.lo)*k)
      c.strokeStyle=amber;c.lineWidth=1
      for(const s of [-1,1]){
        const x=(bridge.x+s*bridge.w)*k
        c.beginPath();c.moveTo(x,bridge.lo*k);c.lineTo(x,bridge.hi*k);c.stroke()
      }
      for(const item of state.drops)if(item.kind==='spring'){
        const u=item.x*k,v=item.z*k
        c.save();c.translate(u,v);c.rotate(PI*.25)
        c.fillStyle=ink;c.fillRect(-5,-5,10,10)
        c.strokeStyle=aqua;c.lineWidth=1.6;c.strokeRect(-4,-4,8,8)
        c.fillStyle=aqua;c.fillRect(-1.6,-1.6,3.2,3.2)
        c.restore()
      }
    }
    if(full){
      const [a,b]=m.pads
      c.save();c.beginPath();c.strokeStyle='#72fbeab8';c.lineWidth=1.6;c.setLineDash([5,6])
      c.moveTo(a.x*k,a.z*k);c.lineTo(b.x*k,b.z*k);c.stroke();c.restore()
    }
    for(const pad of m.pads){
      c.save()
      c.translate(pad.x*k,pad.z*k)
      c.rotate(angle(pad,m.pads[pad.to-1]))
      c.fillStyle=ink;c.strokeStyle=aqua;c.lineWidth=1.5
      arc(c,0,0,full?6:4.9);c.fill();c.stroke()
      c.beginPath();c.moveTo(-2.8,1.4);c.lineTo(0,-1.9);c.lineTo(2.8,1.4);c.stroke()
      c.restore()
    }
    for(const d of state.drops)if(d.kind==='core'&&(full||dist(d,p)<32)){
      c.save();c.translate(d.x*k,d.z*k);c.rotate(PI*.25)
      c.fillStyle='#ffd361';c.fillRect(-4,-4,8,8)
      c.strokeStyle=ink;c.lineWidth=1.3;c.strokeRect(-4,-4,8,8)
      c.fillStyle=ink;c.fillRect(-1.35,-1.35,2.7,2.7)
      c.restore()
    }
    for(const [i,v] of m.points.entries()){
      const goal=state.travel?.includes(i)
      if(!full&&!goal)continue
      const done=state.visited&1<<i,far=!full&&dist(p,v)*k>r-6,a=angle(p,v)
      const u=far?p.x*k+(r-6)*Math.sin(a):v.x*k,j=far?p.z*k-(r-6)*Math.cos(a):v.z*k
      const color=goal?amber:done?aqua:i===state.site?white:'#b1c5cf'
      c.fillStyle=color
      c.save();c.translate(u,j);c.rotate(PI*.25);c.fillRect(-3.5,-3.5,7,7);c.restore()
      if(full)sheet.site(i,u,j,color)
    }
    for(const h of state.hazards)if(h.type==='prism'&&h.facets){
      const q=h.mark,side=prismWidth*k,len=prismReach*k
      c.save();c.translate(q.x*k,q.z*k);c.rotate(Math.atan2(q.s,q.c))
      c.fillStyle=h.locked?'#ff2949a6':'#af64f25e'
      c.strokeStyle=h.locked?'#ff936b':'#d7adff';c.lineWidth=1.15
      c.fillRect(-side,-len,2*side,2*len)
      c.strokeRect(-side,-len,2*side,2*len)
      c.restore()
      c.save();c.translate(h.x*k,h.z*k);c.rotate(PI*.25)
      c.fillStyle=h.to===p.id?aqua:amber;c.fillRect(-3.8,-3.8,7.6,7.6)
      c.strokeStyle=ink;c.lineWidth=1;c.strokeRect(-3.8,-3.8,7.6,7.6)
      c.restore()
    }
    for(const marker of state.expedition.markers){
      const far=!full&&dist(p,marker)*k>r-7
      if(far&&!star?.show&&dist(p,marker)>34)continue
      const spec=expeditionMarkers[marker.id],color=hex(expeditionColors[spec.kind]),size=full?5.8:4.5
      const off=far&&star?.show
      const u=off?p.x*k+(r-7)*Math.sin(angle(p,marker)):marker.x*k
      const j=off?p.z*k-(r-7)*Math.cos(angle(p,marker)):marker.z*k
      if(star?.armed&&!star.teammate){
        arc(c,marker.x*k,marker.z*k,expeditionTuning.cacheRange*k)
        c.fillStyle=color+'16';c.fill();c.strokeStyle=color;c.lineWidth=1.3;c.stroke()
      }
      if(spec.kind==='pulse'&&marker.state==='armed'&&marker.by===p.id){
        arc(c,u,j,spec.radius*k);c.fillStyle='#f7783c40';c.fill();c.strokeStyle=color;c.lineWidth=1.2;c.stroke()
      }
      c.save();c.translate(u,j);c.rotate(full?0:p.yaw)
      c.fillStyle=ink;c.strokeStyle=color;c.lineWidth=1.6
      arc(c,0,0,size);c.fill();c.stroke()
      c.beginPath();c.moveTo(-size*.49,0);c.lineTo(0,-size*.59);c.lineTo(size*.49,0);c.lineTo(0,size*.59);c.closePath()
      if(marker.state==='ready'){c.fillStyle=color;c.fill()}else c.stroke()
      c.restore()
      if(full&&star)sheet.star(star,u,j,color)
      else if(full){
        c.font='650 11px system-ui';c.textAlign='center';c.textBaseline='middle'
        text(c,spec.label,u,j+13,color)
      }
    }
    formationMap(c,state,k,danger)
    for(const h of state.hazards)if(h.type==='feather'){
      const u=h.x*k,j=h.z*k,d=h.r*k
      arc(c,u,j,d)
      c.fillStyle='#ff482a99';c.fill()
      c.lineWidth=1.25;c.strokeStyle=h.role==='weaver'?'#b4a0ff':'#ff906c';c.stroke()
      arc(c,u,j,Math.max(1,d*h.life/h.span))
      c.lineWidth=1.1;c.strokeStyle='#ffdf85';c.stroke()
    }
    // The attack can land behind a player looking toward the boss. Draw the
    // same sector in world coordinates on both the local and full maps.
    for(const e of state.mobs)if(e.hp&&e.landing){
      const {x,z}=e.landing,u=x*k,j=z*k,theta=e.yaw-PI*.5
      c.beginPath();c.moveTo(u,j)
      c.arc(u,j,moves.leap.r*k,theta-moves.leap.arc,theta+moves.leap.arc)
      c.closePath();c.fillStyle='#ff441c9c';c.fill()
      c.strokeStyle='#ffa155';c.lineWidth=1.6;c.stroke()
    }
    for(const e of state.mobs)if(e.hp&&!e.cloaked){
      if(e.post){
        if(!state.travel?.includes(e.post)||!full&&dist(p,e)>30)continue
        c.strokeStyle='#ffc884';c.lineWidth=1.5
        arc(c,e.x*k,e.z*k,full?4:3);c.stroke()
        continue
      }
      const far=dist(e,p)*k>r-4&&!full,alpha=angle(p,e)
      const u=far?p.x*k+(r-3)*Math.sin(alpha):e.x*k,j=far?p.z*k-(r-3)*Math.cos(alpha):e.z*k
      const native=factions[state.zone].roles.indexOf(e.role)
      if(native>0){
        const sides=native+2,size=full?5.5:3.95
        c.beginPath()
        for(let i=0;i<sides;i++){
          const a=i*TAU/sides+(full?0:p.yaw)
          c.lineTo(u+size*Math.sin(a),j-size*Math.cos(a))
        }
        c.closePath();c.strokeStyle=ink;c.lineWidth=2;c.stroke()
      }else arc(c,u,j,e.kind==='titan'?5:full?4:2.65)
      c.fillStyle=e.link?violet:e.elite?amber:native>0?hex(enemyRoles[e.role].color):'#ff7659';c.fill()
      if(focus?.id===e.id||danger?.partner===e.id||danger?.owner===e.id){
        arc(c,u,j,full?7.5:6)
        c.strokeStyle=focus?.id===e.id?aqua:amber;c.lineWidth=1.5;c.stroke()
      }
      if(state.story?.mark===e.id){
        c.save();c.translate(u,j);c.rotate(PI*.25)
        c.strokeStyle=amber;c.lineWidth=2;c.strokeRect(-5,-5,10,10);c.restore()
      }
    }
    if(this.shelters){
      c.lineWidth=1.6;c.strokeStyle=aqua
      for(const q of this.shelters){
        if(!full&&dist(p,q)>31)continue
        const u=q.x*k,j=q.z*k
        c.strokeRect(u-3,j-3,6,6)
      }
    }
    for(const q of state.players)if(q.online){
      if(q.id===p.id){
        c.save();c.translate(p.x*k,p.z*k);c.rotate(p.yaw)
        c.fillStyle=white;c.beginPath();c.moveTo(0,-7);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.fill();c.restore()
      }else{
        const far=!full&&dist(p,q)*k>r-6,a=angle(p,q)
        arc(c,far?p.x*k+(r-6)*Math.sin(a):q.x*k,far?p.z*k-(r-6)*Math.cos(a):q.z*k,3.4)
        c.fillStyle=q.hp?aqua:amber;c.fill()
        if(full)sheet.ally(q)
      }
    }
    for(const mark of state.signals||[]){
      const pos=mark.pos
      c.lineWidth=2;c.strokeStyle=mark.kind==='help'?amber:aqua
      arc(c,pos.x*k,pos.z*k,5+Math.sin(state.time*8)*1.1);c.stroke()
    }
    c.restore()
  }
}
