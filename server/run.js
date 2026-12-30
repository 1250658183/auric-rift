import {refillStock,stockMax,SIDEARM,RESERVE_MAGS} from '../shared/weapons.js'
import {groundPosition} from '../shared/ground-loot.js'
import {favors} from '../shared/favors.js'
import {stepDepth,depthElite} from './depth.js'
import {applyTree,sanitizeTree} from '../shared/constellation-tree.js'
import {campMove,campSites,nearCamp} from '../shared/camp.js'
import {maps,ground} from '../shared/maps.js'
import {deck} from '../shared/terrain.js'
import {guardians} from '../shared/guardians.js'
import {channeling,eclipseLimit} from '../shared/eclipse.js'
import {forging,wheelLimit} from '../shared/wheel.js'
import {advanceFlap} from '../shared/flightpose.js'
import {activeAwakening,build,buildThemes,draftable,omens,tierOf,pursuitCoins,draftCost,skipCoins} from '../shared/buildcraft.js'
import {school,DT,beasts,boons,place,point,dist,angle,clamp,motor,cycle,SWAP,RELOADED,IDLE,shieldMax,lifeMax,cap,line,rescueTarget,free,cancelTrigger} from '../shared/rules.js'
import {branch} from '../shared/forks.js'
import {equippedGun} from '../shared/weapons.js'
import {target,between,cast,weak} from '../shared/target.js'
import {EYE,aim,tip} from '../shared/rules.js'
import {stepTempo,hurtTempo,tempoSnapshot} from './tempo.js'
import {clearRelays} from './relay.js'
import {stepEnemy,stepThreats} from './ai.js'
import {separate} from './fields.js'
import {mirrors} from './prism.js'
import {reveal,vigil,wake,intercept} from './pass.js'
import {fireWeapon,ability,ailment,reloadBurst,harm,restore} from './arsenal.js'
import {placeLookouts,patrol,counterPosition} from './outpost.js'
import {stepWeaponActions,weaponTraces,sigils} from './weapon-actions.js'
import {initKit,beginLootZone,giveOffers,grantCoins,spendCoins,expireOffers} from './loot.js'
import {acceptBoon,resetTrades,tradeIds,claimBook,shareBook,dropRelic,dashEcho,reloadEcho,stepEcho} from './confluence.js'
import {validateLoadout} from '../shared/loot.js'
import {sanitizeTuning,resetDisciplines} from '../shared/disciplines.js'
import {disciplineStep} from './disciplines.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {waveCount,formationSpot,planWave,arriveWave,rewardBounty,entryFlank,expireCourier} from './director.js'
import {initEnemy,substituteWave,waveElite,roleSnapshot} from './squad.js'
import {expeditionCollectibles,expeditionEnding,expeditionRegions} from '../shared/expedition.js'
import {openExpedition,useExpedition,stepExpedition,expeditionEvent,expeditionState} from './expedition.js'

import {startStory,election,storyWave,storySpawn,rescue,checkClock,storyKill} from './chronicle.js'

// A late arrival gets their own draft. Copy the guide's pre-camp build
// so rewards already taken in this camp cannot be collected a second time.
const campBuilds=new WeakMap()
const boss='titan'
const canDraft=(p,i)=>Number.isInteger(i)&&i>=0&&!!boons[i]&&
  (p.mods[i]??0)<boons[i].max&&draftable(p,i)
export function rng(seed){
  return ()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296}
}
export class Run{
  constructor(code,solo=false,seed=Date.now()){
    this.code=code;this.solo=solo;this.rand=rng(seed);this.hitRand=rng(seed^0x9e3779b9);this.players=[];this.journal=[]
    this.host=0;this.phase='lobby';this.run=0;this.t=0;this.time=0;this.tier=0;this.hard=false
    this.firstStory=Math.floor(rng(seed^0x96b30d75)()*3)
    this.marketOffset=seed&1
    this.favorRand=rng(seed^0x6c993901)
    this.marketRand=rng(seed^0x4d4b5431)
    this.directorRand=rng(seed^0xc24e720b)
    this.omenRand=rng(seed^0x8fac3e91);this.lootRand=rng(seed^0x2c1b3c6d);this.worldRand=rng(seed^0x5bc16a13)
    this.relicRand=rng(seed^0x2079d331)
    this.counter=0;this.events=[];this.resetScene()
  }
  get map(){return maps[this.zone]}
  get online(){return this.players.filter(p=>p.online)}
  get alive(){return this.players.filter(p=>p.online&&p.hp>0)}
  uid(){return ++this.counter}
  event(type,body={}){
    const event={type,...body}
    this.events.push(event)
    if(type==='hit'&&event.kill){expeditionEvent(this,event);storyKill(this,event)}
    if(type==='expedition'&&Object.hasOwn(expeditionCollectibles,event.collect)&&!this.journal.includes(event.collect))
      this.journal.push(event.collect)
  }
  resetScene(){
    this.campTime=undefined
    this.relicGroup=0;this.ammoKills=0
    this.enemies=[];this.projectiles=[];this.weaponEffects=[];this.danger=[];this.history=[];this.drops=[]
    this.director=null;this.tempo=null;this.courierSent=false
    this.queue=[];this.fallen=0;this.total=0;this.group=0;this.next=0;this.nextSpawn=0
    this.bossStage=0;this.paused=false;this.left=0;this.readyAge=0;this.cleared=false
    this.signals=[];this.site=0;this.visited=0;this.travel=[];this.patrol=false;this.hunt=null;this.posted=false;this.response=null
    this.guardianDrop=null;this.guardianRewarded=false;this.finalLootUntil=0
  }
  player(p){
    delete p.hive
    delete p.favorOptions
    delete p.favor
    if(this.tier>=2){
      const pool=favors.map((_,i)=>i)
      p.favor=null
      p.favorOptions=Array.from({length:3},()=>pool.splice(Math.floor(this.favorRand()*pool.length),1)[0])
    }
    p.forks={}
    resetTrades(p)
    Object.assign(p,{hp:0,sh:0,rank:0,gun:0,mods:boons.map(()=>0),kills:0,hits:0,shots:0,crits:0,damage:0,
      casts:0,saves:0,breaks:0,lastKill:-10,prime:false,options:[],vote:null,choice:null,campReady:false,ack:0,stress:0,signalAt:0,
      runes:0,blueprints:[],etch:null,rerolls:2,offerRev:0,bursts:0,arcHits:0,series:0,focusId:0,focusUntil:0})
    initKit(p,p.startingKit[this.hiveTrial?0:p.hero])
    p.tuning=p.startingTuning;resetDisciplines(p)
    place(p,this.map,p.slot)
  }
  // The ready message commits the offer once. A reattached client still
  // acknowledges its own first frame but cannot reroll or replace a favor.
  chooseFavor(p,id){
    if(this.tier<2||p.favor!=null)return id===undefined||p.favor!=null&&p.favor===id
    const pick=id===undefined?p.favorOptions?.[0]:id
    if(!Number.isInteger(pick)||!p.favorOptions?.includes(pick))return false
    p.favor=pick
    delete p.favorOptions
    return true
  }
  join(name,hero,wanted,tuning,tree){
    const slot=[0,1,2,3].find(i=>!this.players.some(p=>p.slot===i))
    if(slot===undefined||this.solo&&this.players.length)return
    const p={name,id:this.uid(),slot,hero,online:true,startingKit:validateLoadout(this.hiveTrial?[12,1,2]:wanted),startingTuning:sanitizeTuning(tuning),startingTree:sanitizeTree(tree)}
    this.players.push(p)
    if(!this.host)this.host=p.id
    if(this.phase!=='lobby'){
      this.player(p);p.inv=4
      if(!this.wait||this.act>0)this.chooseFavor(p)
      const peers=this.players.filter(b=>b!==p&&b.mods)
      p.rank=Math.max(0,...peers.map(b=>b.rank))
      p.rerolls=Math.min(p.rerolls,this.rerollFloor,...peers.map(b=>b.rerolls))
      // Arrivals should not be six upgrades behind friends on the boss.
      const guide=peers.find(b=>b.online&&b.hp&&!b.air)||
        peers.find(b=>b.online&&b.hp)||peers.find(b=>b.online)||peers[0]
      if(guide){
        const build=this.phase==='forge'?campBuilds.get(guide)??guide:guide
        p.mods=build.mods.map((n,i)=>boons[i].hero===undefined||boons[i].hero===p.hero?n:0);p.runes=build.runes
        place(p,this.map,p.slot);p.inv=4
        this.arrive(p,guide)
      }
      beginLootZone(this,p)
      if(this.phase==='forge'){p.stations=campSites(p,this.map,this.site);this.offer(p)}
    }
    return p
  }
  arrive(p,guide){
    // Join the living party on solid ground. If every guide is airborne,
    // rendezvous beside the destination disc, clear of the landing path.
    const m=this.map,pad=guide.flight&&m.pads[guide.flight-1],home=pad||guide
    const yaw=pad?angle(home,m.points[pad.site]):guide.yaw
    const floor=guide.air&&!pad?deck(m,home.x,home.z,home.y):home.y
    let fallback
    for(const distance of [2.6,3.65,1.4,0])for(let i=0;i<(distance?16:1);i++){
      const a=i*2.4+p.slot*.87
      const x=home.x+Math.sin(a)*distance,z=home.z+Math.cos(a)*distance
      const y=deck(m,x,z,floor),candidate={x,y,z,yaw}
      if(!free(x,z,.52,m,y)||Math.abs(y-floor)>2.6||
        !line({x:home.x,y:floor+1.18,z:home.z},point(candidate,1.18),m))continue
      fallback??=candidate
      if(this.players.some(q=>q!==p&&q.online&&dist(q,candidate)<1))continue
      if(this.enemies.some(e=>e.hp&&dist(e,candidate)<3.4))continue
      if(this.danger.some(h=>(h.type==='storm'||h.type==='feather')&&dist(h,candidate)<h.r+1))continue
      if(m.pads.some(a=>dist(a,candidate)<2))continue
      Object.assign(p,candidate);return
    }
    if(fallback)Object.assign(p,fallback)
  }
  start(tier=this.tier){
    this.tier=tierOf(tier);this.hard=this.tier>0
    const keys=Object.keys(omens)
    this.omen=this.tier>=2?keys[Math.floor(this.omenRand()*keys.length)]:undefined
    this.time=0;this.run++;this.rerollFloor=2;this.act=0;this.zones=[0,1,2,3]
    this.journal=[];this.fork=0;this.ending=undefined;this.ecologyPattern=Math.floor(this.worldRand()*7)
    this.story=startStory(this.firstStory,this.run)
    this.zone=0;this.events=[];this.revives=Math.ceil(this.online.length*.66)+(this.hard?0:1)
    for(const p of this.players){
      this.player(p)
      if(this.omen)p.mods[omens[this.omen].boon]=1
      applyTree(p,p.startingTree)
      p.gear[2].level=p.gear[0].level
    }
    this.begin()
  }
  begin(){
    this.resetScene()
    this.zone=this.zones[this.act];this.phase='play'
    this.aided=new Set()
    openExpedition(this)
    const b=this.map.bridge
    this.drops.push({kind:'spring',x:b.x,z:(b.lo+b.hi)/2,y:b.y,id:this.uid(),life:3600})
    for(const p of this.players){
      place(p,this.map,p.slot);p.choice=null;p.campReady=false;p.vote=null;p.options=[];p.blueprints=[];p.etch=null
      p.prime=false;beginLootZone(this,p);resetDisciplines(p,true)
    }
    this.wave(0)
    this.event('zone',{zone:this.zone})
  }
  wave(site=0,by,opening){
    this.site=site;this.group++;this.travel=[]
    this.storyAmbush=2
    storyWave(this)
    this.response=null
    const n=Math.max(1,this.online.length)
    const count=waveCount(this.group,this.act,n)
    const here=this.map.points[site]
    const lookout=this.enemies.find(e=>e.post&&e.post===site&&e.hp)
    if(lookout)lookout.post=0
    this.fallen=0;this.total=this.enemies.filter(e=>e.hp&&!e.post).length
    this.queue=[];this.next=0;this.nextSpawn=this.time
    if(site===4){
      this.bossStage=1
      if(lookout){
        // The party can change while the guardian is still on lookout.
        // Lock its strength at first contact, before applying the hit.
        lookout.hp=lookout.max=this.health(boss,false)
        wake(this,lookout,by,opening)
      }
      else this.spawn(boss,false,here)
      this.queue=Array.from({length:Math.ceil(n/2)},(_,j)=>j%2?'wing':'guard')
      this.nextSpawn+=2
    }else{
      const pool=this.zone===1?['wing','guard','wing','hound','hound']:this.zone===2?['guard','hound','guard','wing']:['hound','guard','hound','wing']
      for(let j=0;j<count;j++){
        let kind=pool[Math.floor(this.rand()*pool.length)]
        if(this.group===1&&j<4)kind=['guard','hound','wing','hound'][j]
        // Long sight lines matter on the flanks. Substitute a marksman
        // within the existing wave budget and keep the first fight gentle.
        if((this.group>1||this.act>0)&&j===4)kind='ray'
        if((this.hard||n>=3)&&this.group>1&&j===count-3)kind='ray'
        // Mid-run flybys replace ground spawns, leaving the marksmen and
        // guaranteed core carrier intact. Solo players get a later introduction.
        if(j<count-4&&(j===6&&this.act>=(n===1?3:n===4?1:2)||
          n===4&&this.act>=2&&j===13||n===3&&this.act===3&&j===13||
          n===4&&this.act===3&&j===20))kind='hawk'
        this.queue.push(kind)
      }
    }
    if(lookout&&site!==4){
      // The sentry is a member of the garrison. Preserve the wave budget,
      // both marksmen and the elite reserved near the end of the queue.
      const i=this.queue.findIndex((kind,j)=>kind==='guard'&&j<4)
      this.queue.splice(Math.max(0,i),1)
      const j=this.queue.indexOf('ray')
      if(by&&j>=0){
        const pos=counterPosition(this,lookout,this.alive.find(p=>p.id===by))
        if(pos){
          this.response={pos,by,until:this.time+1.12}
          this.queue[j]=this.queue[0];this.queue[0]='ray'
        }
      }
    }
    this.queue=substituteWave(this,this.queue)
    this.director=planWave(this)
    this.total+=this.queue.length
    this.event('wave',{index:this.group,site,by,opening,answer:this.response?true:undefined})
  }
  depart(){
    this.tempo=null
    const list=this.group===1?[1,2]:this.group===2?[(this.visited&2)?2:1]:this.group===3?[3]:[4]
    this.travel=list;this.patrol=false
    this.next=0;this.fallen=this.total=0
    if(list[0]===4)reveal(this)
    this.event('travel',{goals:list})
  }
  journey(){
    let d=Infinity,site=0,lead
    for(const j of this.travel)for(const q of this.alive){
      const distance=dist(q,this.map.points[j])
      if(distance<d){d=distance;site=j;lead=q}
    }
    placeLookouts(this)
    if(d<(site===4?27:18.5)){this.wave(site);return}
    if(site===4&&!this.patrol&&lead&&lead.z<=this.map.pass.entry+6){
      this.patrol=true
      if(d>88)intercept(this,lead)
    }
    if(!this.patrol&&d<47&&site!==4&&lead){
      this.patrol=true
      const to=this.map.points[site],a=angle(lead,to)
      for(let i=0;i<1+Math.ceil(this.online.length*.68);i++){
        const side=(i%2?1:-1)*(i<2?8:13)
        const v={x:lead.x+Math.sin(a)*17+Math.cos(a)*side,z:lead.z-Math.cos(a)*17+Math.sin(a)*side}
        const safe=free(v.x,v.z,.92,this.map)&&this.alive.every(p=>dist(p,v)>7)
        this.spawn(i%2?'wing':'hound',false,safe?v:undefined)
      }
    }
  }
  spawnPoint(kind,formation=0,flank=0){
    const living=this.alive
    const goal=this.map.points[this.site]
    // Pin the pressure beat to the player closest to the objective.
    // Alternate entry lanes without overriding exclusion and sniper checks.
    const lead=flank&&living.length&&living.reduce((a,b)=>dist(a,goal)<dist(b,goal)?a:b)
    const eligible=this.map.spawns
    const active=this.enemies.filter(e=>e.hp)
    let spot,best=-Infinity
    const melee=kind==='hound'||kind==='guard'
    const desired=(kind==='ray'?26:14)+this.rand()*9-(melee?formation*4.1:0)
    for(const s of eligible){
      let d=Infinity
      for(const p of living)d=Math.min(d,dist(p,s))
      let space=8
      for(const m of active)space=Math.min(space,dist(m,s))
      const lane=kind==='ray'&&d>18&&d<41&&living.some(p=>line(point(s,3.1),point(p,1.1),this.map))?8:0
      const ready=formation>0&&d>9&&d<23&&living.some(p=>line(point(s,1.24),point(p,1.13),this.map))
      const angleBias=lead?Math.sin(angle(lead,s)-lead.yaw)*flank*6:0
      const score=this.rand()*6+angleBias-.82*Math.abs(d-desired)+space-(d<9?80:0)+(ready?formation*4:0)-
        (space<3.2?30:0)-.186*Math.min(56,dist(goal,s))+lane
      if(score>best){spot=s;best=score}
    }
    return spot||goal
  }
  health(kind,elite){
    const n=Math.max(1,this.online.length),king=kind===boss,b=king?guardians[this.zone]:enemyRoles[kind]
    const factor=king?[0,1,1.92,2.86,3.78][n]*(1+this.act*.16):
      1+.225*this.act+(elite?.31:.16)*(n-1)
    return Math.round(b.hp*factor*(elite?3:1)*(this.tier>=2?1.48:this.hard?1.35:1))
  }
  spawn(key,elite,spot,wave=false){
    const king=key===boss,b=king?guardians[this.zone]:enemyRoles[key],kind=king?boss:b.family
    spot??=this.spawnPoint(kind)
    const max=this.health(key,elite)
    const hover=b.kind==='wing'?3.35:kind==='wing'?1.7:kind==='ray'?2.46:kind==='hawk'?2.62:0
    const base=ground(this.map,spot.x,spot.z)
    const nearest=this.alive.sort((p,q)=>dist(p,spot)-dist(q,spot))[0]||{x:0,z:20}
    const sh=king?0:Math.round(max*(kind==='wing'||kind==='ray'?.32:elite?.16:0))
    const ar=king?0:Math.round(max*(kind==='guard'?.22:elite?.18:0))+Math.round(max*(this.omen==='gilded'?.18:0))
    const flesh=max-sh-ar
    const e={id:this.uid(),kind,elite,max:flesh,hp:flesh,sh,ar,shMax:sh,arMax:ar,x:spot.x,z:spot.z,y:base+hover,base,aspect:king?this.zone:undefined,
      yaw:angle(spot,nearest),vx:0,vz:0,phase:'spawn',progress:0,duration:king?1.44:.62,
      side:this.rand()<.5?-1:1,seed:Math.floor(this.rand()*65536),cool:.72,pattern:0,pathAt:0,action:'',victim:0}
    if(kind==='hawk')advanceFlap(e,0)
    initEnemy(this,e,key,{wave})
    this.enemies.push(e)
    if(king)this.total++
    return e
  }
  protect(king){
    // A direct, destructible link to the king. Keep it in the same part of
    // the arena, within the sight lines and out of the players' capsules.
    const count=this.online.length>2?2:1
    for(let i=0;i<count;i++){
      const kind=(i+this.bossStage)%2?'wing':'guard'
      let spot
      for(let j=0;j<22;j++){
        const a=king.yaw+(i?-1:1)*(1.05+j*2.4),d=6.5+j%5
        const s={x:king.x+Math.sin(a)*d,z:king.z-Math.cos(a)*d,y:0}
        s.y=ground(this.map,s.x,s.z)
        if(free(s.x,s.z,beasts[kind].r,this.map)&&line(point(king,3),point(s,1.25),this.map)
          &&this.enemies.every(q=>dist(q,s)>2)&&this.alive.every(p=>dist(p,s)>4)){spot=s;break}
      }
      const e=this.spawn(kind,false,spot)
      const sabotage=this.act===3&&this.story?.choices[2]===2
      e.link=true;e.relayAt=this.time+.63+i*.91;e.max=e.hp=Math.ceil(e.max*(sabotage?.93:1.86));this.total++
    }
    if(this.act===3&&this.story?.choices[2]===2)this.event('aid',{effect:'sabotage'})
    king.ward=this.enemies.filter(e=>e.link&&e.hp).length
  }
  targets(at){
    const live=this.enemies.filter(e=>e.hp)
    const h=this.history
    if(!Number.isFinite(at)||!h.length)return live.map(target)
    // At most 250ms, and only within the current room and scene.
    const wanted=clamp(at,Math.max(this.t-15,h[0].t),this.t)
    const i=h.findIndex(f=>f.t>=wanted)
    if(i<0)return live.map(target)
    const a=h[Math.max(i-1,0)],b=h[i],t=a===b?1:(wanted-a.t)/(b.t-a.t)
    return live.map(e=>{
      const right=b.poses.get(e.id)
      return target(right?between(a.poses.get(e.id),right,t):e)
    })
  }
  remember(){
    const poses=new Map()
    for(const e of this.enemies)if(e.hp)poses.set(e.id,pose(e))
    this.history.push({t:this.t,poses})
    // Immediate membership updates can arrive between the usual 20 Hz
    // snapshots. Keep a full rewind window plus its interpolation anchor.
    while(this.history.length>1&&this.history[1].t<=this.t-15)this.history.shift()
  }
  mark(p,yaw,pitch,at){
    if(this.phase!=='play'||this.paused||this.wait||this.solo||p.signalAt>this.time)return
    p.signalAt=this.time+1.2
    const eye=point(p,EYE),dir=aim(yaw,pitch)
    const hit=cast(eye,dir,this.map,this.targets(at))
    const enemy=this.enemies.find(e=>e.id===hit.id&&e.hp)
    const site=tip(eye,dir,Math.min(hit.length,24))
    site.x=clamp(site.x,-this.map.w+.65,this.map.w-.65)
    site.z=clamp(site.z,-this.map.d+.65,this.map.d-.65)
    const floor=deck(this.map,site.x,site.z,site.y)
    const a={by:p.id,until:this.time+5.6,kind:!p.hp?'help':enemy?'focus':'here',
      mob:enemy&&p.hp?enemy.id:0,pos:!p.hp?point(p,1.24):enemy?weak(enemy):{...site,y:clamp(site.y,floor+.5,floor+3.5)}}
    this.signals=this.signals.filter(s=>s.by!==p.id)
    this.signals.push(a)
    this.event('mark',{by:p.id,kind:a.kind,pos:a.pos})
  }
  followMarks(){
    if(!this.signals.length)return
    this.signals=this.signals.filter(s=>{
      const author=this.players.find(q=>q.id===s.by&&q.online)
      if(!author||this.time>s.until)return false
      if(s.kind==='help')return !author.hp
      if(!s.mob)return true
      const mob=this.enemies.find(e=>e.hp&&e.id===s.mob)
      if(!mob)return false
      s.pos=weak(mob)
      return true
    })
  }
  hurt(p,amount,source){
    if(!p.hp||p.inv>0)return
    const dmg=Math.round(amount*(this.hard?1.28:1))
    const shield=Math.min(p.sh,dmg)
    p.hp=Math.max(0,p.hp-(dmg-shield));p.sh-=shield
    hurtTempo(this,p,dmg)
    p.healWait=4.18;p.inv=.19
    this.event('hurt',{id:p.id,heading:angle(p,source),amount:dmg,layer:shield?'shield':'flesh',broken:shield&&!p.sh||undefined,
      hazard:source.type==='wheel'||source.type==='relay'||source.type==='expedition'?source.type:undefined})
    if(shield&&!p.sh)rescue(this,p)
    if(!p.hp){
      p.down=12;p.revive=0;p.reload=0;p.ads=false;cancelTrigger(p)
      if(!p.flight)p.vx=p.vz=0
      this.event('down',{id:p.id})
    }
  }
  revive(p,helper){
    if(helper)helper.saves++
    p.down=0;p.revive=0;p.hp=Math.ceil(lifeMax(p)*.67);p.sh=Math.min(20,shieldMax(p));p.inv=2.75
    this.event('revive',{id:p.id,by:helper?.id})
  }
  weaponStep(p,input){
    const reloading=p.reload>0,empty=p.reloadFromEmpty||!p.ammo[p.gun]
    const f=cycle(p,input,DT,(g,alt,commit)=>fireWeapon(this,p,input,g,alt,commit))
    if(f&SWAP&&p.mods[8])p.prime=true
    if(f&RELOADED&&p.mods[build.recovery])this.event('relic',{by:p.id,boon:build.recovery})
    if(f&RELOADED&&reloading&&!p.reload&&!(f&SWAP)){
      if(p.mods[build.shockReload])reloadBurst(this,p)
      reloadEcho(this,p,empty)
    }
  }
  control(p,c){
    if(c?.n)p.ack=c.n
    stepEcho(this,p,harm)
    if(!p.hp){
      if(p.air)motor(p,IDLE,this.map)
      disciplineStep(this,p,IDLE)
      return
    }
    const input=c||IDLE
    const boosting=p.boost,flying=p.flight,shifting=input.dash&&p.dash<=DT
    const departure=shifting&&point(p,1.22)
    motor(p,input,this.map)
    if(shifting&&p.boost)dashEcho(this,p,departure,harm)
    if(!flying&&p.flight)this.event('launch',{by:p.id,pos:point(p),to:p.flight})
    if(!boosting&&p.boost)this.event('dash',{id:p.id})
    if(shifting&&p.boost&&p.mods[build.momentum])this.event('relic',{by:p.id,boon:build.momentum})
    const healing=(input.use||input.interact)&&rescueTarget(p,this.players,this.map)
    if(healing){
      healing.revive+=DT/1.34;healing.saved=true
      if(healing.revive>=1)this.revive(healing,p)
    }else if(input.interact)useExpedition(this,p)
    if(input.skill)ability(this,p)
    if(input.tactic||input.ultimate||p.ultTarget)
      disciplineStep(this,p,healing?IDLE:input,{harm:(e,raw,source,element)=>harm(this,p,e,raw,false,source,{element}),restore})
    else disciplineStep(this,p,IDLE)
    if(healing)cancelTrigger(p)
    this.weaponStep(p,healing?IDLE:input)
    if(!p.healWait)p.sh=Math.min(shieldMax(p),p.sh+(this.omen==='drought'?8:13)*DT)
    this.collectDrops(p)
  }
  collectDrops(p,ammoOnly=false){
    for(const d of this.drops)if((ammoOnly?d.kind==='ammo':d.kind!=='relic')&&d.life>0&&dist(d,p)<2.3&&Math.abs(p.y-d.y)<2.8&&line(point(p,1.2),point(d,.55),this.map)){
      if(d.kind==='ammo'){
        // A single pickup serves all seats, even a briefly disconnected ally.
        let restored=false
        for(const q of this.players)if(q.stock)for(let i=0;i<2;i++){
          const max=stockMax(q,i)
          if(q.stock[i]>=max)continue
          q.stock[i]=Math.min(max,q.stock[i]+max/RESERVE_MAGS)
          restored=true
        }
        if(restored){d.life=0;this.event('loot',{id:p.id,kind:d.kind})}
        continue
      }
      if(d.kind==='spring'){
        if(Math.abs(p.y-d.y)>2.1)continue
        for(const q of this.alive){
          q.dash=0;q.skill=0;q.reload=0;cancelTrigger(q)
          q.ammo=q.ammo.map((_,j)=>cap(q,j))
        }
        d.life=0;this.event('loot',{id:p.id,kind:d.kind,pass:d.pass})
        continue
      }
      if(d.kind==='core'){
        // Keep a reserved seat in sync while its player reconnects.
        for(const q of this.players)q.rank++
      }else if(p.hp>=lifeMax(p)&&p.sh>=shieldMax(p))continue
      p.hp=Math.min(lifeMax(p),p.hp+32);p.sh=Math.min(shieldMax(p),p.sh+18)
      d.life=0;this.event('loot',{id:p.id,kind:d.kind,mob:d.mob})
    }
  }
  claimRelic(p,id,n,confirm){return claimBook(this,p,id,n,confirm)}
  shareRelic(p,n,rank){return shareBook(this,p,n,rank)}
  grantExpedition(p,reward){
    const gift=expeditionRegions[this.zone].reward.boon
    if(reward.kind==='relic'&&gift!==undefined&&acceptBoon(p,gift)){
      this.event('expeditionGift',{by:p.id,boon:gift})
    }else {
      const coins=reward.kind==='relic'?5:reward.amount
      grantCoins(p,coins)
      this.event('expeditionGift',{by:p.id,coins})
    }
  }
  rewardKill(p,e){
    const origin={x:e.x,y:e.y,z:e.z}
    if(e.kind===boss&&this.site===4)this.guardianDrop=origin
    if(e.hunter&&!e.bountyPaid){
      e.bountyPaid=true
      const coins=pursuitCoins(this.tier)
      for(const ally of this.online)grantCoins(ally,coins)
      this.event('pursuit',{label:'拦截精英已击败 · 每人 +'+coins+' 铸币'})
    }
    if(e.elite||e.kind===boss||++this.ammoKills%3===0){
      const ground=groundPosition(this.map,origin)
      if(ground){
        const packs=this.drops.filter(d=>d.kind==='ammo')
        if(packs.length>=16)this.drops.splice(this.drops.indexOf(packs[0]),1)
        this.drops.push({...ground,kind:'ammo',life:45,id:this.uid()})
      }
    }
    dropRelic(this,p,e)
    giveOffers(this,p,e.elite?'elite':'kill',origin)
    rewardBounty(this,e)
    if(e.id===this.hunt?.leader)for(const q of this.online)giveOffers(this,q,'hunt',origin)
  }
  offer(p,refresh=false,paid=false){
    if(!refresh){
      p.etch=null
      p.blueprints=this.cleared?[0,2,4].map(i=>{
        const left=[i,i+1].filter(n=>!(p.runes&1<<n))
        return left[Math.floor(this.rand()*left.length)]??-1
      }):[]
      p.choice=null;p.vote=null;p.campReady=false
      campBuilds.set(p,{mods:p.mods.slice(),runes:p.runes})
    }
    const pool=boons.map((b,i)=>i).filter(i=>canDraft(p,i))
    const common=pool.filter(i=>boons[i].kind==='boon'||boons[i].kind==='relic')
    const routes=pool.filter(i=>boons[i].kind==='awakening')
    const themes=new Set([...(buildThemes[equippedGun(p)?.element]??[]),...buildThemes.supply])
    // Positive weights keep off-theme choices reachable; sampling is bounded.
    const pick=items=>{
      if(paid){
        const fresh=items.filter(i=>!p.options.includes(i))
        if(fresh.length)items=fresh
      }
      const weight=i=>themes.has(i)?3:1
      let at=this.rand()*items.reduce((sum,i)=>sum+weight(i),0)
      for(const i of items)if((at-=weight(i))<0)return i
      return items.at(-1)
    }
    const options=[],safe=common.filter(i=>boons[i].kind==='boon')
    if(safe.length){
      const first=pick(safe)
      options.push(first);common.splice(common.indexOf(first),1)
    }
    const current=activeAwakening(p)
    if(routes.length&&(current!==undefined||this.group>=2||this.cleared)){
      const route=current===undefined&&paid?pick(routes):current===undefined?routes[Math.floor(this.rand()*routes.length)]:
        routes.find(i=>i===current)
      if(route!==undefined)options.push(route)
      // A first visit lets the player compare both specializations. A
      // deliberate redraw trades that extra route slot for a general card.
      if(!refresh&&!this.hiveTrial&&!this.cleared&&this.act===0&&this.group===2&&
        current===undefined&&routes.length===2)options.push(routes.find(i=>i!==route))
    }
    while(options.length<3&&common.length){
      const next=pick(common)
      options.push(next);common.splice(common.indexOf(next),1)
    }
    p.options=options;p.offerRev++
  }
  // Ground/shop gains can exhaust one of the pending cards. Repair only
  // that slot without granting a free redraw of the rest of the hand.
  syncDraft(p){
    if(this.phase!=='forge'||p.choice!==null||p.options.every(i=>canDraft(p,i)))return
    const pool=boons.map((_,i)=>i).filter(i=>boons[i].kind!=='awakening'&&!p.options.includes(i)&&canDraft(p,i))
    p.options=p.options.map(i=>canDraft(p,i)?i:pool.shift()).filter(i=>i!==undefined)
    p.offerRev++
  }
  reroll(p,paid=false){
    if(this.phase!=='forge'||!this.players.includes(p)||!p.online||!Number.isFinite(p.hp)||p.hp<=0||
      this.paused||this.wait||p.choice!==null||
      !Number.isSafeInteger(p.rerolls)||p.rerolls<0||!p.options.length)return false
    const charge=p.rerolls===0
    if(charge){
      if(paid!==true||!boons.some((_,i)=>!p.options.includes(i)&&canDraft(p,i))||!spendCoins(p,draftCost))return false
    }else{
      p.rerolls--;this.rerollFloor=Math.min(this.rerollFloor,p.rerolls)
    }
    this.offer(p,true,charge);this.dirty=true
    return true
  }
  forge(cleared){
    this.phase='forge';this.cleared=cleared;this.campTime=this.time
    for(const p of this.players){
      if(this.hiveTrial)delete p.hive
      if(!p.hp)this.revive(p)
      cancelTrigger(p);p.reload=0;p.ads=false
      p.stations=campSites(p,this.map,this.site)
      this.offer(p)
    }
    if(cleared){
      const missed=this.drops.filter(d=>d.kind==='core'&&d.life>0).length
      for(const p of this.players)p.rank+=missed
    }
    for(const p of this.players)p.ultTarget=p.ultWind=0
    this.projectiles=[];this.weaponEffects=[];this.danger=[];this.signals=[]
  }
  // A visit belongs to one player and this set of stations. A modal can
  // safely finish a purchase even if the player's last step carries on.
  visitedCamp(p){
    const build=campBuilds.get(p)
    return !!(this.phase==='forge'&&build&&(build.visited||nearCamp(p,p.stations,this.map)))
  }
  canUseCamp(p){
    return this.phase==='forge'&&!this.paused&&!this.wait&&this.players.includes(p)&&
      p.online&&Number.isFinite(p.hp)&&p.hp>0
  }
  setCampReady(p,ready){
    if(!this.canUseCamp(p)||p.choice===null||typeof ready!=='boolean'||p.campReady===ready)return false
    p.campReady=ready;this.dirty=true
    return true
  }
  choose(p,n,v,etch,skip=false,hive,fork,stay=false){
    if(!this.canUseCamp(p)||p.choice!==null||typeof stay!=='boolean')return
    // A stale inventory must not spend a choice, grant skip coins, or
    // silently apply the selection to a different weapon in that slot.
    if(fork!==undefined){
      if(this.hiveTrial||!fork||typeof fork!=='object'||Array.isArray(fork)||fork.kit!==p.kit||
        fork.gun===SIDEARM||!Number.isInteger(fork.gun)||!p.loadout.includes(fork.gun)||
        (fork.id!=='stock'&&!branch(fork.gun,fork.id)))return
    }
    if(n===-2&&skip===true){
      if(!p.options.length)return
      grantCoins(p,skipCoins)
    }else if(n===-1){if(p.options.length)return}
    // Commit before trading opens. A later purchase or gift cannot take
    // the last rank away, and sharing this reward must survive departure.
    else if(!p.options.includes(n)||!canDraft(p,n)||!acceptBoon(p,n))return
    if(this.hiveTrial&&this.act===0&&!this.cleared&&this.group===2&&
      (hive==='wire'||hive==='drill'))p.hive=hive
    if(fork!==undefined){
      const {gun,id}=fork
      // Copy on write. Snapshots already in flight retain their old state.
      p.forks={...p.forks}
      if(id==='stock')delete p.forks[gun]
      else p.forks[gun]=id
      if(gun===12)p.hive=p.forks[12]
    }
    p.choice=n;p.vote=v===2?2:1;p.campReady=!stay
    p.etch=this.validRune(p,etch)
    if(p.etch!==null)p.runes|=1<<p.etch
    this.dirty=true
  }
  validRune(p,wanted){
    if(!this.cleared)return null
    if(Number.isInteger(wanted)&&wanted>=0&&p.blueprints.includes(wanted))return wanted
    const weapon=school(equippedGun(p))
    if(p.blueprints[weapon]>=0)return p.blueprints[weapon]
    return p.blueprints.find(i=>i>=0)??null
  }
  advance(){
    this.campTime=undefined
    this.weaponEffects=[]
    for(const p of this.players){
      cancelTrigger(p);p.swap=p.refire=p.flash=p.reloadSpan=0;p.ads=false
      delete p.stations
      campBuilds.delete(p)
      // Disconnected seats may miss departure. Keep their fallback free of pacts.
      if(p.choice===null){
        const n=p.options.find(i=>boons[i]?.kind==='boon'&&canDraft(p,i))
        if(n!==undefined)acceptBoon(p,n)
        const entry=this.validRune(p,p.etch)
        if(entry!==null)p.runes|=1<<entry
      }
      p.etch=null;p.blueprints=[]
      p.options=[];p.choice=null;p.campReady=false
      if(p.stock)refillStock(p)
      p.reload=0;p.ammo=p.ammo.map((_,j)=>cap(p,j));p.backgroundReload=[0,0,0];p.backgroundSpan=[0,0,0]
      p.inv=2;p.hp=Math.min(lifeMax(p),p.hp+22);p.skill=0
    }
    if(this.cleared){
      const decision=election(this)
      if(!this.act){
        this.fork=decision
        if(this.fork===2){
          this.zones=[0,2,1,3]
          for(const p of this.players)p.rank++
        }else this.revives++
      }
      this.act++;this.begin()
    }else{
      this.phase='play';this.depart()
    }
  }
  step(inputs){
    if(!this.online.length||this.paused)return
    if(this.phase==='forge'){
      // Advance weapons while keeping the run time and ground loot frozen.
      this.campTime=(this.campTime??this.time)+DT
      for(const p of this.online){
        const c=inputs.get(p.id)
        campMove(p,c,this.map)
        this.weaponStep(p,c||IDLE)
        this.collectDrops(p,true)
        const build=campBuilds.get(p)
        if(build&&!build.visited&&nearCamp(p,p.stations,this.map))build.visited=true
      }
      stepWeaponActions(this)
      // Only live seats vote to leave. Rejoining before the last ready
      // restores the existing draft and puts that seat back in the quorum.
      if(this.online.every(p=>p.choice!==null&&p.campReady))this.advance()
      return
    }
    if(this.phase!=='play')return
    this.t++;this.time+=DT
    checkClock(this)
    // Resolve the chase before a shot or burn can claim an expired courier.
    if(this.courierSent)for(const e of this.enemies)expireCourier(this,e)
    for(const p of this.players){p.saved=false;expireOffers(this,p)}
    for(const p of this.online)this.control(p,inputs.get(p.id))
    for(const p of this.online)if(!p.hp){
      p.down=Math.max(0,p.down-DT)
      if(!p.saved)p.revive=Math.max(0,p.revive-DT*.65)
      if(!p.down&&this.revives){this.revives--;this.revive(p)}
    }
    if(!this.alive.length){
      if(this.revives>0){
        if(!this.online.some(p=>p.down>10.5)){
          this.revives--
          for(const p of this.online)this.revive(p)
        }
      }else {clearRelays(this);this.phase='lost'}
      return
    }
    stepWeaponActions(this)
    for(const e of this.enemies)ailment(this,e)
    stepTempo(this)
    if(this.tier>=3)stepDepth(this)
    // If a shot ends a boss fight this tick, its pending explosions must not
    // trigger a wipe while waiting for the death animation to finish.
    const defeated=this.site===4&&!this.enemies.some(e=>e.hp&&e.kind===boss)
    for(const e of this.enemies){
      if(e.post===4&&e.hp)vigil(e,this)
      else if(e.post&&e.hp)patrol(e,this)
      else if(!defeated||!e.hp)stepEnemy(e,this)
    }
    if(!defeated)stepThreats(this)
    stepExpedition(this)
    this.followMarks()
    this.enemies=this.enemies.filter(e=>e.hp>0||e.progress<1)
    this.drops=this.drops.filter(d=>(d.life-=DT)>0)
    const alive=this.enemies.filter(e=>e.hp>0&&!e.post)
    if(this.travel.length){this.journey();return}
    if(this.site===4){
      const king=alive.find(e=>e.kind===boss)
      if(!king){
        clearRelays(this)
        this.queue=[];this.projectiles=[];this.weaponEffects=[];this.danger=[]
        for(const e of alive){e.hp=0;e.phase='dead';e.duration=.68;e.progress=0}
        if(!this.enemies.length){
          if(!this.guardianRewarded){
            this.guardianRewarded=true
            const at=this.map.points[4],origin=this.guardianDrop??{x:at.x,y:ground(this.map,at.x,at.z),z:at.z}
            for(const p of this.online)giveOffers(this,p,'guardian',origin)
            expeditionEvent(this,{type:'guardianClear'})
            if(this.act===3){this.finalLootUntil=this.time+8;this.event('guardianLoot',{final:true})}
            else this.forge(true)
          }
          if(this.act===3&&this.time>=this.finalLootUntil){this.ending=expeditionEnding(this.fork,this.journal);this.phase='won'}
        }
        return
      }
      // Never add a ward or change the channel speed mid-countdown.
      // Read the surviving HP once. Crossing both lines in one volley
      // cues only the final response; lethal hits settle before this point.
      const stage=king.hp<=king.max*.34?3:king.hp<=king.max*.70?2:1
      if(stage>this.bossStage&&!channeling(king)&&!forging(king)){
        this.bossStage=stage
        if(this.bossStage===2||this.act>=2)this.protect(king)
        // The other two guardians have a dedicated wheel and eclipse.
        if(king.aspect===0)king.reprisal=this.bossStage===2?'leap':'nova'
        if(king.aspect===1)king.reprisal=this.bossStage===2?'storm':'seek'
        const finale=king.aspect===3&&this.bossStage===3
        if(finale)mirrors(this,king)
        else if(this.bossStage===2||this.hard||this.act===3)separate(this)
        const additions=Array.from({length:Math.min(1+this.act,this.online.length+1)},(_,i)=>i%2===0?'hound':this.bossStage===3?'wing':'guard')
        if(this.online.length>1&&this.act>=2&&!finale)additions[0]='hawk'
        this.queue.push(...additions);this.total+=additions.length
        this.event('enrage',{phase:this.bossStage})
      }
    }
    if(this.queue.length&&this.nextSpawn<=this.time&&alive.length<6+this.online.length*2){
      const first=this.group===1&&this.fallen+alive.length<4
      let spot
      if(first){
        const [x,d]=[[0,20],[-4.4,16.75],[5.2,22.4],[2,28]][this.fallen+alive.length]
        spot={x,z:this.map.d-d}
        if(!free(x,spot.z,.78,this.map))spot=undefined
      }
      const hunter=this.tier>=3&&depthElite(this)
      const elite=waveElite(this)||hunter||this.site!==4&&this.omen==='vanguard'&&this.queue.length===2
      const answer=this.response
      this.response=null
      if(answer&&answer.until>=this.time&&this.alive.every(q=>dist(q,answer.pos)>9.5)&&
        this.enemies.every(e=>!e.hp||dist(e,answer.pos)>3.4))spot=answer.pos
      const kind=this.queue.shift()
      if(!spot)spot=formationSpot(this,kind)
      // Send a compact group through an empty lane. With a crowd still
      // fighting, preserve space to revive or reposition before the next.
      const seats=this.online.length
      // A normal duo must still be able to leave cover to pick up a partner.
      const grouped=seats>=3||seats===2&&this.hard
      const surge=this.act&&grouped&&this.site!==4&&!first?Math.min(1,.25*this.act+.09*(seats-1)):0
      const pressure=surge&&this.alive.length===seats?clamp((seats*2.05-alive.length)/seats,0,1)*surge:0
      const flank=entryFlank(this)
      if(!spot&&(pressure||flank))spot=this.spawnPoint(enemyRoles[kind].family,pressure,flank)
      const enemy=this.spawn(kind,elite,spot,true)
      if(hunter)enemy.hunter=true
      if(answer&&spot===answer.pos){
        enemy.aggro=answer.by;enemy.until=this.time+2.4
      }
      const relief=surge*clamp((alive.length-2.2*seats)/seats,0,1)
      this.nextSpawn=this.time+arriveWave(this,enemy,pressure,relief)
      storySpawn(this,enemy)
    }
    if(this.site!==4&&!this.queue.length&&!this.enemies.some(e=>e.hp&&!e.post)){
      if(!this.next)this.next=this.time+1.08
      if(this.next<=this.time){
        for(const p of this.online)giveOffers(this,p,'encounter',{x:p.x,y:p.y,z:p.z})
        this.visited|=1<<this.site
        expeditionEvent(this,{type:'route',site:this.site})
        if(this.group===2)this.forge(false)
        else this.depart()
      }
    }
  }
  snapshot(){
    const compact=this.phase==='lobby',markers=expeditionState(this),mode=markers[0]?.state
    const anomaly=mode==='fog'?.82:mode==='closing'?.42:mode==='armed'?.68:this.zone===0&&markers.length?.24:0
    return {type:'state',code:this.code,solo:this.solo,hiveTrial:this.hiveTrial||undefined,host:this.host,phase:this.phase,t:this.t,time:this.time,
      run:this.run,zone:this.zone,act:this.act,group:this.group,total:this.total,fallen:this.fallen,
      tempo:tempoSnapshot(this),site:this.site,travel:this.travel,visited:this.visited,bossStage:this.bossStage,hunt:this.hunt,
      story:!compact&&this.story?{...this.story,choices:[...this.story.choices]}:undefined,
      expedition:{markers,anomaly},journal:[...this.journal],fork:this.fork,ending:this.ending,
      left:this.left,lootLeft:Math.ceil(Math.max(0,this.finalLootUntil-this.time)),cleared:this.cleared,revives:this.revives,hard:this.hard,tier:this.tier,omen:this.omen,paused:this.paused,
      players:this.players.map(p=>publicPlayer(p,compact)),
      mobs:this.enemies.map(e=>({...pose(e),...roleSnapshot(e),kind:e.kind,max:e.max,hp:e.hp,seed:e.seed,elite:e.elite,
        sh:e.shMax?e.sh:undefined,shMax:e.shMax||undefined,ar:e.arMax?e.ar:undefined,arMax:e.arMax||undefined,
        element:e.hp&&e.status?.until>this.time?e.status.element:undefined,
        sigils:sigils(e,this.time),
        beam:e.phase==='wind'&&e.action==='lance'?e.beam:undefined,
        landing:e.phase==='wind'||!e.contact?e.landing:undefined,
        disruption:channeling(e)?(e.stress||0)/eclipseLimit(e):forging(e)?(e.stress||0)/wheelLimit(e):undefined,
        committed:e.phase==='wind'&&e.committed||undefined,lockedEnd:e.phase==='wind'?e.lockedEnd:undefined,
        duration:e.duration,victim:e.victim,reach:e.lunge,link:e.link,ward:e.ward,steadfast:e.steadfast,post:e.post||undefined,watch:e.watch,exposed:e.exposed})),
      traces:weaponTraces(this),shots:this.projectiles,hazards:this.danger,drops:this.drops,signals:this.signals,events:this.events}
  }
}
const riderFields=('x y z vx vy vz yaw pitch air wallKick stations flight glide padCD buffer coyote land dash boost dashMode dx dz '+
  'hp sh reload reloadSpan swap refire skill ads flash inv hide over down revive healWait focus charge charging weaponCharge '+
  'weaponHeld triggerGap vent venting reloadFromEmpty heatRest edge lastAlt shots gun hive forks loadout kit ammo stock rank mods runes choice campReady vote options blueprints etch rerolls offerRev ack '+
  'favorOptions favor ready kills hits crits damage casts saves breaks tuning tactic ult ultTarget ultWind relayId relayLeft').split(' ')
function publicPlayer(p,compact){
  const state={id:p.id,slot:p.slot,name:p.name,hero:p.hero,online:p.online}
  if(!compact)for(const field of riderFields)state[field]=p[field]
  if(!compact)state.shareable=tradeIds(p)
  return state
}
function pose(e){
  const entry={id:e.id,x:e.x,y:e.y,z:e.z,base:e.base,aspect:e.aspect,yaw:e.yaw,vx:e.vx,vz:e.vz,side:e.side,action:e.action,phase:e.phase,progress:e.progress,kind:e.kind}
  if(e.kind==='hawk'){entry.cruise=e.cruise;entry.bank=e.bank;entry.beat=e.beat}
  return entry
}
