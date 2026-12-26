// Deterministic input for an in-engine camera and hazard regression reel.
// Only the start of each shot is staged. Movement, enemies and damage use Run.
import {Run} from '../server/run.js'
import {placeLookouts} from '../server/outpost.js'
import {EYE,angle,clamp,dist,diff,point,line,free} from '../shared/rules.js'
import {ground} from '../shared/maps.js'
import {weak} from '../shared/target.js'
import {Kick} from '../src/motion.js'
import {ringCue} from '../src/dodge.js'
import {pilot} from './pilot.js'

export const chapters=[
  {id:'vista',zone:0,duration:4.28,still:[.09,.66,1.25,1.68,2.25,2.63,3.12,3.82,4.15],hero:0,pass:'vista'},
  {id:'spring',zone:1,duration:4.13,still:[.12,.67,1.25,1.74,2.07,2.58,3.02,3.67,4.02],hero:0,pass:'low'},
  {id:'salvo',zone:2,duration:6.62,still:[.18,.76,1.33,2.02,2.47,3.01,3.76,4.12,4.66,5.02,5.54,6.31],hero:0,pass:'seen'},
  {id:'overpass',zone:3,duration:6.24,still:[.09,.46,.85,1.18,1.45,1.55,2,2.42,2.96,3.34,3.84,4.28,4.65,4.95,5.49,6.03],hero:2,pass:'shot'},
  {id:'entry',zone:0,duration:4.7,still:[.9,2.2,3.8],hero:0},
  {id:'fork',zone:0,duration:4.4,still:[.56,1.73,3.6],hero:0,travel:true},
  {id:'hunt',zone:0,duration:7.36,still:[.15,1.17,1.83,2.42,3.16,3.93,4.61,5.38,6.5,7.2],hero:0,trail:0},
  {id:'sidestep',zone:0,duration:6.24,still:[.31,1.31,1.83,2.02,2.98,3.51,3.84,4.01,4.26,5.1,6.04],hero:2,trail:0,watch:true,evade:true},
  {id:'flight',zone:0,duration:5.7,still:[.09,.61,1.02,1.46,2.13,2.89,3.62,4.06,5.35],hero:0,flight:true},
  {id:'fang',zone:0,duration:6.25,still:[.82,1.9,3.6,4.25,5.93,2.24,2.58,4.68,5.13,5.42],hero:0,boss:true},
  {id:'lagoon',zone:1,duration:5.66,still:[.38,1.85,2.98,3.51,4.33,5.21],hero:2,travel:true},
  {id:'low',zone:1,duration:6.77,still:[.36,1.12,1.76,2.49,3.12,3.8,4.3,5.2,5.75,6.6],hero:1,trail:1},
  {id:'wingmates',zone:1,duration:5.51,still:[.15,.9,1.37,1.8,2.34,2.8,3.39,3.9,4.96],hero:2,flight:true,party:true},
  {id:'tide',zone:1,duration:5.86,still:[1,2.32,3.5,4.43,5.68,2.43,2.52,2.59],hero:0,boss:true},
  {id:'cutoff',zone:1,duration:4.94,still:[1.48,2.46,2.93,3.17,3.34,3.55,3.76,4.28],hero:0,boss:true,evade:true},
  {id:'forge',zone:2,duration:2.8,still:[.31,1.1,2.4],hero:1,travel:true},
  {id:'outlook',zone:2,duration:4.46,still:[.14,.77,1.42,2.12,2.89,3.86,4.31],hero:2,trail:0,pan:true},
  {id:'watch',zone:2,duration:5.79,still:[.16,.7,1.22,1.79,2.01,2.37,3.29,3.56,3.83,4.63,5.52],hero:2,trail:0,watch:true},
  {id:'lance',zone:2,duration:3.41,still:[.55,1,1.23,1.47,1.67,1.94,2.31,2.68],hero:2,marksman:true},
  {id:'hawk',zone:1,duration:5.36,still:[.32,.81,1.05,1.45,1.79,2.07,2.51,2.78,3.1,3.59,4.16,4.99],hero:0,hawk:true},
  {id:'falcon',zone:3,duration:2.7,still:[.22,.74,1,1.47,1.81,2.16,2.48],hero:2,hawk:true,break:true},
  {id:'hammer',zone:2,duration:6.38,still:[.73,2.22,3.09,3.82,5.88],hero:1,boss:true},
  {id:'wheel',zone:2,duration:6.9,still:[.63,1.25,1.93,2.37,2.91,3.14,3.36,3.58,3.86,4.16,4.61,5.11,5.51,5.83,6.21],hero:0,boss:true,wheel:'evade'},
  {id:'quench',zone:2,duration:4.89,still:[.27,1.55,2.08,2.68,3.32,3.72,4.24],hero:2,boss:true,wheel:'break'},
  {id:'eclipse',zone:3,duration:6.1,still:[1.68,3.22,4.91,5.74],hero:2,boss:true},
  {id:'shelter',zone:3,duration:6.1,still:[.77,1.6,2.6,3.2,4.2,5.04,5.46],hero:0,boss:true,solar:true},
  {id:'sunbreak',zone:3,duration:5.34,still:[.8,1.6,2.46,3.2,3.71,4.19,4.85],hero:2,boss:true,solar:true},
  {id:'prism',zone:3,duration:5.15,still:[.28,1,1.66,2.12,2.55,2.92,3.27,3.46,3.8,4.53],hero:0,boss:true,prism:true},
  {id:'rescue',zone:3,duration:4.53,still:[.4,.83,1.23,1.62,2.02,2.42,2.68,3.21,3.87,4.43],hero:2,boss:true,party:true,prism:true},
  {id:'party',zone:3,duration:5.2,still:[.87,1.41,2.88,4.22,2.44,3.89],hero:0,boss:true,party:true}
]

export function simulate(ch,fps=30){
  const {zone,hero,boss,party,travel,marksman}=ch
  const game=new Run('STUDIO',!party,4012+zone)
  const p=game.join('如风',hero)
  if(party)for(const [i,n] of ['青藤','星河','暮云'].entries())game.join(n,(i+1)%3)
  game.start()
  game.act=zone;game.begin()
  const map=game.map,[start,l,r,c,k]=map.points
  const [pad,goal]=map.pads
  const trail=map.trails[ch.trail]
  const move=(p,x,z,yaw=0)=>{
    if(!free(x,z,.41,map))throw Error(ch.id+' starting inside cover')
    Object.assign(p,{x,z,y:ground(map,x,z),yaw,inv:0})
  }
  if(travel){
    game.enemies=[];game.queue=[]
    if(!zone){
      move(p,0,map.d-32,-.14)
      game.depart();game.patrol=true
    }else if(zone===1){
      move(p,map.bridge.x,map.bridge.hi+1.6)
      game.group=3;game.visited=7;game.depart();game.patrol=true
    }else{
      move(p,0,map.d-12,-.1)
      game.depart();game.patrol=true
    }
  }
  if(trail){
    game.enemies=[];game.queue=[];game.visited=1
    game.depart();game.patrol=true
    move(p,trail.x+(ch.pan?1:-1),ch.pan?trail.z+12:trail.bell.z+26)
    p.yaw=ch.pan?.08:-.23;p.pitch=.024
    p.rank=zone*2
    if(ch.watch){
      move(p,trail.x,trail.z)
      placeLookouts(game)
      p.yaw=angle(p,game.enemies.find(e=>e.post===trail.site))+.49*trail.side
    }
  }
  if(ch.flight){
    game.enemies=[];game.queue=[];game.group=2;game.visited=3;game.depart()
    const a=angle(pad,goal)
    move(p,pad.x-Math.sin(a)*6.35,pad.z+Math.cos(a)*6.35,a)
    p.pitch=-.26
    if(party)for(const [i,q] of game.players.slice(1).entries()){
      const u=(i-1)*1.38
      move(q,pad.x+Math.cos(a)*u,pad.z+Math.sin(a)*u,a)
    }
  }
  let king
  const approach=map.pass.routes[ch.pass==='low'?1:0]
  if(ch.pass){
    game.enemies=[];game.queue=[];game.group=4;game.site=3;game.visited=15
    if(ch.pass==='vista'){
      move(p,c.x,c.z,.02)
      p.pitch=.06
    }else if(ch.pass==='low'){
      const [x,z]=approach.path[approach.path.findIndex(v=>v[1]===approach.z)-2]
      move(p,x,z)
      p.yaw=angle(p,approach)+.29
      p.ammo[0]=4;p.skill=9;p.dash=4
    }else{
      if(ch.pass==='seen')move(p,-16,-80)
      else move(p,approach.x,approach.z)
      p.yaw=angle(p,k)-.27;p.pitch=-.09
    }
    p.rank=zone*2
    game.depart();king=game.enemies[0]
    if(ch.pass==='seen')king.watch=.56
    game.patrol=ch.pass!=='vista'
  }
  if(ch.hawk){
    move(p,0,map.d-11)
    game.enemies=[];game.queue=[];game.total=1
    const e=game.spawn('hawk',false,{x:1.2,z:p.z-17.75})
    e.progress=.49;e.cool=.47;e.side=-1
    p.pitch=.094;p.rank=ch.break?2:0
  }
  if(marksman){
    move(p,0,map.d-11)
    game.enemies=[];game.queue=[];game.total=1
    const e=game.spawn('ray',false,{x:1.2,z:p.z-15.3})
    e.progress=.76;e.cool=.18
  }
  if(boss){
    game.group=4;game.visited=15
    for(const [j,q] of game.players.entries()){
      const gap=party?14:zone===1?17:zone===2?15.6:zone===3?13:15
      move(q,k.x+[0,-3.6,3.4,-6][j],k.z+gap-j*2.3)
      q.rank=zone*2
    }
    game.wave(4);king=game.enemies[0]
    // The closer shots begin as the guardian finishes its summoning animation.
    king.progress=.68
    if(!!zone&&zone!==1)game.nextSpawn=game.time+3.8
    if(party){king.hp=Math.round(king.max*.719);king.pattern=1}
    if(ch.prism){
      game.bossStage=2;game.queue=[]
      Object.assign(king,{eclipseUsed:true,hp:Math.round(king.max*.33),cool:2.5,pattern:3})
      p.pitch=.076
      if(party){
        for(const [i,q] of game.players.entries())move(q,k.x+[0,-5,5,-10][i],k.z+[14,10,9,9][i])
      }
    }
    if(ch.solar){
      game.bossStage=2;king.hp=Math.round(king.max*.58)
      king.pattern=3;game.queue=[]
      if(ch.id==='shelter')move(p,k.x+2,k.z+9.4)
      else move(p,k.x-5.2,k.z+18)
    }
    if(ch.wheel){
      game.bossStage=2;king.hp=Math.round(king.max*.64)
      king.cool=0;game.queue=[]
      move(p,k.x+(hero?5:-2),k.z+(hero?14.1:11.25))
      king.yaw=angle(king,p)
    }
  }
  game.time=ch.id==='entry'?0:boss?zone*111+74:zone*114+21
  if(boss)game.nextSpawn=game.time+(party?1.6:3.6)
  game.events=[]
  const frames=[],period=60/fps,view=new Kick()
  if(!Number.isInteger(period))throw Error('fps must divide 60')
  let lastTarget=0,committed=-1
  let bearing=0,tilt=0
  for(let i=0;i<Math.floor(ch.duration*60);i++){
    const time=i/60
    let yaw=p.yaw,pitch=p.pitch,fire=false,ads=false,f=0,r=0,jump=false,dash=false,skill=false
    const eye=point(p,EYE)
    if(ch.pass){
      view.update(1/60)
      if(ch.pass==='vista'||ch.pass==='low'){
        const vista=ch.pass==='vista'
        const dest=vista?{x:27,z:-11}:p.z>approach.z+3?approach:{x:25,z:approach.z-19}
        const a=angle(p,dest),turn=clamp((time-.41)/1.55,0,1)
        const delta=diff(p.yaw,vista?-.11+1.18*turn*turn*(3-2*turn):a)
        yaw+=clamp(.11*delta,-.039,.039)
        if(vista&&time>2.74)yaw+=(.48-yaw)*.153
        const slope=vista?.066+.056*Math.cos(2.05*time)+clamp(time-2.72,0,1)*.19:clamp(-.19+.19*(time-2.19),-.18,.12)
        pitch+=(slope-pitch)*.11
        const speed=vista?clamp(time*.64,.14,1):1
        f=Math.cos(a-yaw)*speed;r=Math.sin(a-yaw)*speed
        dash=vista&&i===137
      }else{
        const shot=ch.pass==='shot'
        const orb=game.projectiles.filter(b=>b.seek&&dist(b,p)<29).sort((a,b)=>dist(a,p)-dist(b,p))[0]
        const w=orb||weak(king),a=angle(eye,w),elev=Math.atan2(w.y-eye.y,dist(eye,w))
        if(!i){bearing=p.yaw;tilt=p.pitch}
        bearing+=clamp(diff(bearing,a)*(time<.48?.066:.37),-.078,.078)
        tilt+=clamp((elev-tilt)*.241,-.044,.044)
        yaw=bearing+view.x;pitch=tilt+view.y
        ads=shot?time>.59&&time<3.36:time>1.34&&time<2.65
        fire=shot?i===88||i===144||i===199:!!orb&&dist(p,orb)<23||time>4.11
        if(shot){
          const turn=clamp((time-3.98)/.76,0,1),back=clamp((time-5.52)/.72,0,1)
          yaw-=1.5*(turn*turn*(3-2*turn)-back*back*(3-2*back))
          if(time>3.56&&time<6.24)pitch-=.156*Math.sin((time-3.56)*Math.PI/2.68)
          r=time>3.82&&time<4.46?1:time>4.6&&time<5.64?.96:0
          f=time>5.67?.92:time>4.48?-.72:0
          jump=i===264
          dash=i===243
        }else{
          r=time<1.02?-.87:time<3.75?.42:time>5.37?-.86:0
          f=time>1.02&&time<3.81?.88:0
          dash=!!orb&&dist(orb,p)<4.5||i===382
        }
      }
    }else if(ch.hawk){
      const bird=game.enemies.find(m=>m.hp&&m.kind==='hawk')
      view.update(1/60)
      if(bird){
        const at=weak(bird),a=angle(p,at),elev=Math.atan2(at.y-eye.y,dist(p,at))
        if(!i){bearing=p.yaw;tilt=p.pitch}
        bearing+=clamp(diff(bearing,a)*.37,-.061,.061)
        tilt+=clamp((elev-tilt)*.36,-.038,.038)
        yaw=bearing+view.x;pitch=tilt+view.y
        if(ch.break){
          ads=time>.52&&time<2.67
          fire=time>1.08&&Math.abs(diff(a,yaw))<.012&&Math.abs(elev-pitch)<.011
          f=time<1.9?.41:.08
          r=time>1.32&&time<2.45?-.54:0
        }else{
          r=time>1.84&&time<2.44?-.92:time>3.25&&time<4.01?.76:0
          f=time>2.42&&time<3.19?.73:0
          jump=i===139
          dash=i===172
          ads=time>3.36&&time<4.6
          fire=time>3.5
        }
      }else{yaw+=view.x*.1;pitch+=(-.047-pitch)*.054}
    }else if(trail){
      const bell=trail.bell
      if(ch.watch){
        view.update(1/60)
        const score=e=>Math.abs(diff(p.yaw,angle(p,e)))+.012*dist(p,e)-(e.id===lastTarget?.58:0)-(e.kind==='ray'&&time>2.47?1:0)
        const enemy=game.enemies.find(e=>e.post===trail.site)||
          game.enemies.filter(e=>!e.post&&e.hp&&line(eye,weak(e),map)).sort((a,b)=>score(a)-score(b))[0]
        if(game.enemies.some(e=>e.beam?.locked)&&committed<0)committed=i
        const after=committed<0?-1:i-committed
        if(enemy){
          const at=weak(enemy)
          const dy=angle(eye,at),dp=Math.atan2(at.y-eye.y,dist(eye,at))
          const adjust=clamp(time*.105,.017,.24)
          if(!i){bearing=yaw;tilt=pitch}
          bearing+=clamp(diff(bearing,dy)*adjust,-.045,.045)
          tilt+=clamp((dp-tilt)*adjust,-.031,.031)
          yaw=bearing+view.x;pitch=tilt+view.y
          lastTarget=enemy.id
          fire=time>1.9&&(time<2.54||after>=(ch.evade?46:18))&&Math.abs(diff(yaw,dy))<.011&&Math.abs(pitch-dp)<.01
          ads=time>1.02&&time<2.48||time>3.05&&time<(ch.evade?3.61:4.11)
        }
        r=ch.evade&&after>=17&&after<54?-1:after>55?.6:0
        f=after>42&&after<75?.43:0
      }else if(ch.pan){
        const t=clamp((time-.52)/2.96,0,1),pan=t*t*(3-2*t)
        const d=angle(p,{x:0,z:5})
        yaw+=diff(yaw,.06*(1-pan)+d*pan)*.18
        pitch+=((.05-.265*pan)-pitch)*.1
        f=time<1.62?.89:time>3.02?.48:.3
        r=time<1.66?0:-.39
        jump=i===161
      }else{
        view.update(1/60)
        const leader=game.enemies.find(e=>e.id===game.hunt?.leader&&e.hp)
        const target=leader||game.enemies.find(e=>e.hp&&!e.post)
        const at=target?weak(target):bell
        const dy=angle(eye,at),tilt=Math.atan2(at.y-eye.y,dist(eye,at))
        const scale=game.hunt?.24:clamp(time*.1,.02,.115)
        yaw+=clamp(diff(yaw,dy)*scale,-.056,.056)+view.x
        pitch+=clamp((tilt-pitch)*scale,-.039,.039)+view.y
        if(!game.hunt){f=time<1.36?.93:0;fire=i>99}
        else{
          const high=trail.high
          f=time<2.27?.35:time<4.6?(high?.21:.6):-.55
          r=time<2.71?-.57:time<3.82?.88:time<4.8?-.66:.64
          ads=high&&time>2.42&&time<3.68
          fire=!!target&&time>(high?2.57:2.32)&&Math.abs(diff(yaw,dy))<.116&&Math.abs(pitch-tilt)<.092
          dash=i===205&&high||!high&&target?.phase==='wind'&&target.progress>.76
          skill=i===283
        }
      }
    }else if(ch.flight){
      const a=angle(pad,goal),u=clamp((time-1.05)/(pad.ticks/60),0,1)
      f=time<.8||time>4.22?.96:0
      jump=i===63
      const under=game.enemies.filter(q=>q.hp&&Math.abs(diff(a,angle(p,q)))<.92&&line(eye,weak(q),map))
      const victim=under.sort((a,b)=>dist(p,a)-dist(p,b))[0]
      const pick=victim&&time>(party?4.25:2.9)?weak(victim):null
      const middle=game.players[2],follow=party&&time>.48&&time<3.92
      const up=follow?Math.atan2(middle.y+1.35-eye.y,dist(p,middle))+.11:
        -.07-.37*Math.sin(u*Math.PI)-.175*Math.sin(u*.91*Math.PI)-.22*clamp(1-time,0,1)
      view.update(1/60)
      yaw+=clamp(diff(yaw,pick?angle(p,pick):follow?a+.235:a-.15*Math.sin(u*4.1))*.143,-.04,.04)+view.x
      pitch+=clamp(((pick?Math.atan2(pick.y-eye.y,dist(p,pick)):up)-pitch)*(follow?.274:.132),-.043,.043)+view.y
      fire=!!pick&&Math.abs(diff(yaw,angle(p,pick)))<.11
    }else if(ch.prism){
      view.update(1/60)
      const lenses=game.danger.filter(q=>q.type==='prism'&&q.facets)
      const own=lenses.find(q=>q.to===p.id)
      const help=lenses.filter(q=>q!==own&&line(eye,q,map)).sort((a,b)=>dist(p,a)-dist(p,b))[0]
      const pick=party?(time>.72&&(time<1.86?help:own||help)):time>2.67?own:null
      const pos=pick||weak(king)
      if(!i){bearing=p.yaw;tilt=p.pitch}
      const a=angle(p,pos),b=Math.atan2(pos.y-eye.y,dist(p,pos))
      bearing+=clamp(diff(bearing,a)*.36,-.061,.061)
      tilt+=clamp((b-tilt)*.37,-.044,.044)
      yaw=bearing+view.x;pitch=tilt+view.y
      fire=!!pick&&time>(party?1.05:3.15)&&Math.abs(diff(a,yaw))<.016&&Math.abs(pitch-b)<.017
      if(!party){
        r=time>1.82&&time<2.53?-.86:time>3.66?.76:0
        if(!pick&&time>3.8)fire=true
        ads=time>2.83&&time<3.72
      }else{
        r=time>2.06&&time<2.51?-.92:time>3.25?.57:0
        if(!pick&&time>3.47)fire=true
      }
    }else if(ch.wheel){
      view.update(1/60)
      const edge=game.danger.find(h=>h.type==='wheel')
      const at=weak(king),up=ch.wheel==='break'
      const d=angle(p,at),a=Math.atan2(at.y-eye.y,dist(p,at))
      if(!i){bearing=d+(up?.34:-.24);tilt=a-.31}
      const yawDrift=up?0:Math.sin(time*1.65)*.14
      const aim=up?0:.216+.17*Math.cos((time-3.84)*2.94)
      bearing+=clamp(diff(bearing,d+yawDrift)*.13,-.026,.026)
      tilt+=clamp((a-aim-tilt)*.15,-.03,.03)
      yaw=bearing+view.x;pitch=tilt+view.y
      r=time<1.24?.62:0
      f=time<1.04?.24:0
      if(up){
        ads=time>1.97&&time<3.34
        fire=time>2.26&&king.phase==='strike'
        r=time>3.61?-.65:r
      }else if(edge){
        const cue=ringCue(game.snapshot(),p,0,{f,r,yaw})
        if(cue?.stage==='jump'&&committed<0)committed=i+15
        jump=i===committed
        if(committed>=0&&i>committed+25)committed=-1
      }
    }else if(ch.solar){
      const cover=ch.id==='shelter',at=weak(king),high=cover?1:clamp((2.54-time)/.62,0,1)
      const a=angle(eye,at),tilt=Math.atan2(at.y+2.4*high-eye.y,dist(at,eye))
      view.update(1/60)
      yaw+=diff(yaw,a)*(i?.21:1)
      pitch+=(tilt-pitch)*(i?.19:1)
      yaw+=view.x;pitch+=view.y
      if(cover){
        const to={x:k.x+18.5,z:k.z+(p.x<k.x+17.9?3.1:0)}
        const d=angle(p,to)-yaw
        if(time>1.1&&dist(p,to)>.32){f=Math.cos(d);r=Math.sin(d)}
      }else{
        r=time<2.41?.65:-.26
        fire=time>2.98;ads=time>2.51&&time<4.33
      }
    }else if(travel){
      if(zone===1){
        const bend=clamp((time-3.52)/.97,0,1),pan=bend*bend*(3-2*bend)
        yaw+=diff(yaw,1.26*pan)*.19
        pitch+=(-.074-.245*Math.sin(pan*1.99)+.197*clamp(time-4.54,0,1)-pitch)*.09
        f=1;dash=i===32||i===185;jump=i===217
      }else{
        const want=zone===2?-.21-.65*Math.sin(time*.96):.17*Math.sin(time*1.55)-.52
        yaw+=diff(yaw,want)*.11;pitch+=(.062+.043*Math.sin(time*1.66)-pitch)*.11
        f=1;jump=i===64;dash=i===151
      }
    }else{
      const list=game.enemies.filter(e=>e.hp&&line(eye,weak(e),map))
      const priority=e=>dist(p,e)-(e.id===lastTarget?6:0)-(e.kind==='titan'?32:0)-(e.link?42:0)
      const prey=list.sort((a,b)=>priority(a)-priority(b))[0]
      const rocket=game.projectiles.filter(b=>b.seek===p.id).sort((a,b)=>dist(a,p)-dist(b,p))[0]
      const pos=!ch.evade&&rocket&&dist(p,rocket)<13?rocket:prey&&weak(prey)
      if(pos){
        lastTarget=prey?.id
        const angleX=angle(eye,pos),angleY=Math.atan2(pos.y-eye.y,dist(eye,pos))
        if(!i){bearing=angleX;tilt=angleY}
        bearing+=clamp(diff(bearing,angleX)*.22,-.047,.047)
        tilt+=clamp((angleY-tilt)*.236,-.026,.026)
        view.update(1/60)
        yaw=bearing+.004*Math.sin(7*time)+view.x
        pitch=tilt+.004*Math.cos(time*4)+view.y
        const delay=marksman?1.84:boss?.8:.58
        fire=time>delay&&Math.abs(diff(yaw,angleX))<.096&&Math.abs(pitch-angleY)<.079
        ads=hero===0&&time>1.21&&time<2.32&&!party
        if(hero===2)ads=marksman?time>.52&&time<2.29:time>1.34&&time<2.18
      }
      if(boss){
        r=time<1.19?.27:time<3.5?.77:time<5?-.93:.37
        if(zone===2){f=time<1.69?.77:time<3.93?-.55:.54;r=time<1.38?.13:1}
        else f=dist(p,king)>16?.54:dist(p,king)<9?-.84:.03
        const wave=game.danger.find(h=>h.type==='wave'&&dist(p,h)-h.r<4.7&&dist(p,h)>h.r)
        jump=!!wave&&!p.air
        dash=zone===2&&Math.abs(time-2.62)<.009||zone===3&&time>2&&game.danger.some(a=>a.type==='storm'&&dist(a,p)<a.r&&a.life<.39)
        if(zone===0&&king.action==='leap'&&king.phase==='strike'&&king.progress>.26)dash=true
        if(ch.evade){
          const star=game.projectiles.find(b=>b.cutoff&&b.seek===p.id)
          if(star?.spent&&committed<0)committed=i
          const responded=committed>=0&&i>=committed+16
          dash=responded&&i===committed+16
          r=responded?-1:time>1.45?1:.05
          f=time<1.4?.4:0
          ads=false
          fire=time>3.88
        }
        if(party&&time>3.6&&!p.skill)skill=true
      }else if(marksman){
        r=time>1.15&&time<1.99?-1:0
        f=time>2.15?.72:.16
      }else{
        f=time<1.41?.7:time<2.7?.08:-.65
        r=time<1.18?0:time<2.66?.72:-.74
        skill=i===177;dash=i===212
      }
    }
    const commands=new Map([[p.id,{n:i+1,f,r,yaw,pitch,fire,held:fire,jump,dash,ads,skill}]])
    if(party)for(const q of game.players.slice(1)){
      const start=21+q.slot*9
      if(ch.flight&&(i<=start||q.flight)){
        const r=i>=start?(q.slot-2)*.86:0
        commands.set(q.id,{f:0,r,jump:i===start,yaw:angle(pad,goal),pitch:-.28})
      }else{
        const s=game.snapshot()
        // Keep allies focused on the linked guards for the support shot.
        if(ch.id==='rescue')s.hazards=s.hazards.filter(h=>h.type!=='prism')
        commands.set(q.id,pilot(s,q,i+1))
      }
    }
    game.step(commands)
    if(game.events.some(e=>e.type==='shot'&&e.by===p.id&&e.n===i+1))view.fire(p,.72)
    if((i+1)%period===0){
      frames.push(structuredClone(game.snapshot()))
      game.events=[]
    }
  }
  return frames
}
