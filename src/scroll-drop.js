import {Forge,m,side,lit} from './armory/forge.js'

// One atlas-backed draw per scroll including rods, seal, gilding and silk.
// Both sides are decorated so the risk sigil never rotates out of sight.
export function scrollDrop(cursed){
  const b=new Forge(),accent=cursed?lit(0xff533e,1.7):lit(0x64ffdb,1.5)
  const cloth=cursed?m.red:m.teal
  b.block(cloth,0,0,0,.38,.52,.014)
  for(const s of [-1,1]){
    b.tube(m.gold,0,s*.252,0,.038,.52,10,side)
    b.tube(m.ink,0,s*.252,0,.042,.386,10,side)
    for(const dir of [-1,1]){
      b.tube(accent,dir*.216,s*.252,0,.046,.028,8,side)
      b.tube(m.brass,dir*.26,s*.252,0,.052,.03,8,side)
      b.block(m.edge,dir*.17,0,s*.009,.011,.46,.005)
      b.block(m.gold,dir*.146,0,s*.009,.004,.46,.005)
    }
    b.at([0,0,s*.014],[0,s===1?0:Math.PI,0],()=>{
      b.fin(m.ink,[[0,.20],[-.135,0],[0,-.20],[.135,0]],0,.009)
      b.ring(m.gold,0,0,.012,.113,.096,.009,8)
      b.ring(accent,0,0,.021,.088,.08,.01,8)
      if(cursed){
        for(const tilt of [-.58,.58])b.block(accent,0,0,.032,.019,.26,.008,.12,[0,0,tilt])
      }else b.fin(accent,[[0,.072],[-.043,0],[0,-.072],[.043,0]],.023,.012)
      for(const sign of [-1,1])b.tube(m.edge,0,sign*.14,.017,.013,.009,6)
    })
  }
  for(const sign of [-1,1])b.fin(cloth,[[.08*sign,-.26],[.115*sign,-.26],[.18*sign,-.425],[.125*sign,-.39]],0,.009)
  return b.mesh(cursed?'cursed-folio':'blessing-folio')
}
