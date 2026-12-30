import {gearAltAmmo,gearCap,lootTuning,validResonance} from '../shared/loot.js'
import {equippedGun} from '../shared/weapons.js'

const pulses=new WeakMap()
const bonus={text:'共鸣 +'+Math.round(lootTuning.elementDamage*100)+'%',hit:true}
const swap={text:'切枪补弹'}

function supply(p){
  if(p.resonance?.mode!=='reload'||!validResonance(p))return
  // The held weapon has its own reload display. On the third slot show
  // the first linked gun that will be ready, then the other one.
  const slots=p.resonance.slots
  let next,seconds=Infinity
  for(const slot of slots){
    const left=p.backgroundReload?.[slot]
    if(slot!==p.gun&&left>0&&left<seconds&&p.ammo[slot]<gearCap(p,slot)){
      next=slot;seconds=left
    }
  }
  if(next!==undefined)return {text:equippedGun(p,next).name+'装填 '+(Math.ceil(seconds*10)/10).toFixed(1)+'s'}
  if(!slots.includes(p.gun)||p.backgroundReload?.[p.gun]>0||p.swap)return
  const ammo=p.ammo[p.gun],full=gearCap(p)
  if(p.stock?.[p.gun]!==0&&ammo<full&&(ammo<=full/3||ammo<gearAltAmmo(p)))return swap
}

// The server can confirm a delayed hit after a swap. Never infer the
// bonus from the current gun, reaction, or locally predicted shots.
export function pairCue(game,p,now=performance.now()){
  const s=game.state
  let pulse=pulses.get(game)
  if(!pulse||pulse.id!==p.id||pulse.run!==s.run||pulse.epoch!==s.epoch||pulse.code!==s.code){
    pulse={id:p.id,run:s.run,epoch:s.epoch,code:s.code,until:0,ready:0}
    pulses.set(game,pulse)
  }
  const fresh=s.events!==pulse.events&&(s.t===undefined||pulse.tick!==s.t)
  pulse.events=s.events;pulse.tick=s.t
  if(s.phase!=='play'||s.wait||s.paused||!p.hp){
    pulse.until=pulse.ready=0
    return
  }
  // A volley (or continuous fire) produces one short cue with a quiet
  // gap. Repainting a snapshot cannot restart or extend its lifetime.
  const carried=s.recentResonance&&s.recentResonance.by===p.id
  if(fresh&&now>=pulse.ready&&(carried||s.events?.some(e=>e.type==='hit'&&e.by===p.id&&e.resonated===true))){
    pulse.until=now+800;pulse.ready=now+1150
  }
  return now<pulse.until?bonus:supply(p)
}
