import * as T from 'three'
import {black,white,gold,pale,TAU} from './forge.js'
const {sin,cos}=Math

export const enamel=(hex,light=0,metal=.38)=>({
  color:new T.Color(hex).toArray(),tile:1,surface:[.36,metal,.12,light]
})

// Exactly one focus per rig. Its root-space position is owned by controlFauna.
export function pupil(f,light,r){
  f.bone('focus')
  f.orb(black,[0,0,.087],[r*1.24,r*1.24,r*.63],18,9)
  f.ring(gold,[0,0,0],r*1.18,r*.102,'z',28)
  f.ring(light,[0,0,-.03],r*.87,r*.12,'z',28)
  f.orb(light,[0,0,-.018],[r*.69,r*.69,r*.46],18,8)
  f.orb(white,[0,0,-r*.54],[r*.26,r*.41,r*.124],12,6)
  for(let i=0;i<8;i++){
    const a=TAU*i/8
    f.rod(pale,[cos(a)*r*.92,sin(a)*r*.92,-.046],[cos(a)*r*1.28,sin(a)*r*1.28,-.024],.009,.019,5)
  }
}
