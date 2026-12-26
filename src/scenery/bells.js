import {at,PI,TAU,gold,bone,lazuli,black,bronze,shade,turquoise,ash,amber,celadon,scarlet} from './craft.js'
import {standard} from './temple.js'

// Bell silhouettes are round from both approaches. The inset faces share
// their centre with the server target, with the rim a little wider than it.
export function hangingBell(b,trail,index){
  const {x,y,z}=trail.bell
  const light=trail.high?amber:celadon
  const fill=trail.high?[scarlet,lazuli,ash,black][index]:turquoise
  const iron=shade(bronze,.52)
  const sides=[-1,1]
  for(const gate of trail.gate){
    const s=Math.sign(gate.x-x)
    const anchor=[gate.x-s*1.03,y+2.38,z]
    b.strut(gold,[gate.x,y+2.38,z],anchor,.14,.12)
    b.strut(iron,anchor,[x+s*.83,y+1.02,z],.072,.066,6)
    for(const side of sides){
      const u=gate.x+side*.72
      b.strut(gold,[u,y+2.41,z],[gate.x,y+3.04,z],.092,.107)
      b.drum(gold,u,y+2.41,z,.14,.38,7,.6)
    }
    const pennant=trail.high?index===0?scarlet:[2,0xffb851]:[9,0x50dfed,1.36]
    standard(b,gate.x-s*1.24,y+1.78,z+1.22,1.47,3.28,-s*.13,pennant,2)
  }
  // Octagonal throat and ribbed bronze skirt, with an open band between
  // them. The floating core goes dark as soon as a party rings either bell.
  b.drum(gold,x,y+1.23,z,.18,.86,8,.62)
  b.strut(iron,[x,y+1.34,z],[x,y+3.39,z],.093,.093)
  b.profile(iron,x,y,z,[[.67,1.03],[.86,1.01],[1.16,.67],[1.3,.27]],12)
  b.profile(iron,x,y,z,[[-1.13,1.42],[-.92,1.25],[-.62,1.05]],12)
  b.profile(fill,x,y,z,[[-1.06,1.43],[-.87,1.28]],12)
  b.profile(fill,x,y,z,[[.77,1.06],[.92,.99]],12)
  b.drum(bone,x,y-1.22,z,.14,.42,6)
  b.drum(gold,x,y-1.51,z,.25,.41,8,.63)
  for(const [r,level,d] of [[1.44,-1.1,.09],[1.31,-.89,.065],[1.1,-.66,.11],[1.08,.69,.079],[.96,.99,.11],[.56,1.24,.09]]){
    b.drum(gold,x,y+level,z,r,d,12)
  }
  b.drum(light,x,y-.76,z,1.18,.062,12)
  b.drum(light,x,y+.78,z,1.069,.056,12)
  b.profile(black,x,y,z,[[-.69,.71],[-.21,.89],[.23,.89],[.69,.68]],10)
  for(let i=0;i<8;i++){
    const a=i*PI/4
    b.strut(bronze,[x+1.07*Math.cos(a),y-.72,z+1.07*Math.sin(a)],
      [x+.95*Math.cos(a),y+.7,z+.95*Math.sin(a)],.091,.061,5)
  }
  for(const s of sides){
    const side=z+s*.96
    b.arc(iron,x,y,side,.01,.78,.17,0,TAU,24)
    b.arc(gold,x,y,side,.65,.74,.24,0,TAU,24)
    for(let i=0;i<4;i++){
      const a=i*.5*PI
      b.arc(light,x,y,side,.47,.53,.21,a+.14,a+1.43,6)
      b.strut(gold,at(x,y,side+s*.12,.29,a),at(x,y,side+s*.12,.45,a),.057,.016,4)
    }
    b.relief(fill,[0,1,2,3].map(i=>at(x,y,side+s*.16,.31,i*PI*.5)),[0,0,s*.09])
  }
}
