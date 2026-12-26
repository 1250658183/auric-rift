import {PI,TAU,bronze,sandstone,bone,scarlet,lazuli,turquoise,black,gold,shade,amber,celadon} from './craft.js'
import {standard} from './temple.js'

const suncloth=[12,0xffffff,1.57],springcloth=[13,0xffffff,1.78]
const both=[-1,1]

// Brass sights for the sniper nest, a four-point spring for the sheltered road.
// The colours come from the same loom as the large room standards.
function crest(b,x,y,z,high,r){
  const light=high?amber:celadon
  b.arc(black,x,y,z,r*.82,r*1.08,.26,0,TAU,20)
  b.arc(gold,x,y,z,r*.85,r*1.03,.31,0,TAU,20)
  if(high){
    for(const side of both){
      b.strut(light,[x+side*r*.54,y,z],[x+side*r*1.42,y,z],r*.1,r*.08,5)
      b.strut(light,[x,y+side*r*.54,z],[x,y+side*r*1.42,z],r*.1,r*.08,5)
      for(let j=0;j<3;j++){
        const a=x+side*r*(.88-.09*j),h=y+r*(.27-.36*j),end=[a+side*r*(1.7-.39*j),h+r*(.89-.31*j),z]
        b.face(shade(gold,1.43),[a,h,z],end,[a,h-r*.28,z])
      }
    }
    b.drum(light,x,y,z,r*.24,r*.47,6)
  }else{
    b.block(light,x,y,z,1.29*r,.39*r,.24,0,.07)
    b.block(light,x,y,z,.39*r,1.29*r,.21,0,.07)
    for(const s of both)for(let j=0;j<2;j++){
      const a=x+s*r*(1.35+j*.46)
      b.profile(j?gold:light,a,y,z,[[-.67*r,.014],[-.1*r,.18*r],[.65*r,.014]],5)
    }
  }
}

export function waymarks(b,map,road){
  const {x,z,top}=road.mast,from=map.points[3],high=road.high
  const colour=high?suncloth:springcloth,light=high?amber:celadon
  const yaw=Math.atan2(from.x-x,from.z-z),co=Math.cos(yaw),sn=Math.sin(yaw)
  b.drum(bronze,x,top+1.37,z,.25,2.79,8,.78)
  b.drum(gold,x,top+.29,z,.59,.61,8,.7)
  b.drum(light,x,top+.62,z,.42,.11,8)
  const anchor=[x+sn*1.55,top+1.82,z+co*1.55]
  b.strut(gold,[x,top+1.82,z],anchor,.14)
  standard(b,...anchor,4.68,5.82,yaw,colour,high?0:1)
  for(const s of both){
    b.strut(bronze,[x,top+2.59,z],[anchor[0]+2.33*co*s,anchor[1],anchor[2]-2.33*sn*s],.057)
    b.drum(light,anchor[0]+2.52*s*co,top+1.89,anchor[2]-2.52*s*sn,.12,.34,5,.39)
  }
  crest(b,x,top+3.61,z,high,1.16)
  const [a,c]=road.gate
  const cap=Math.max(a.top,c.top)+1.12
  for(const post of [a,c]){
    const s=post.x>a.x||post.x>c.x?1:-1
    const v=post.x+s*2.64
    b.strut(gold,[post.x,cap,post.z],[v+s*1.78,cap,post.z],.125,.095)
    b.strut(bronze,[post.x,cap-1,post.z],[v+s*.91,cap,post.z],.11)
    b.drum(gold,post.x,cap+.46,post.z,.63,1.14,8,.43)
    b.drum(light,post.x,cap+1.53,post.z,.36,1.23,6,.08)
    standard(b,v,cap-.08,post.z,3.15,4.52,-s*.12,colour,high?0:1)
  }
  const mid=(a.x+c.x)*.5
  b.strut(bronze,[mid,cap-2.35,a.z],[mid,cap+.99,a.z],.16)
  crest(b,mid,cap+2.18,a.z,high,1.21)
}

// The outer shoulder is solid, so these structures never cross the two
// shooting lanes. Each regional gate has a recognisable profile from behind.
export function watershed(b,m,r){
  const s=Math.sign(r.x),x=r.gate.reduce((t,p)=>p.x*s>t.x*s?p:t)
  const rock=m.blocks.find(p=>p.pass&&p.type==='rock'&&p.z===x.z)
  if(!rock)return
  const a=x.x,z=x.z,y=Math.max(...r.gate.map(g=>g.top))+1.41
  const X=rock.x,h=rock.top
  const anchor=Math.max(h+2.5,y+1.37)
  const style=[sandstone,bone,black,lazuli][m.index]
  const light=[amber,celadon,[8,0xff4d08,2.4],[8,0xd6a7ff,2]][m.index]
  const w=Math.max(.83,rock.w*.5)
  b.profile(style,X,h,z,[[-2.72,w*1.29],[.45,w],[.94,w*1.33],[1.23,w],[1.5,.61*w]],10)
  b.drum(gold,X,h+.71,z,w*1.26,.16,10)
  b.drum(light,X,h+1.32,z,w*.96,.14,10)
  if(m.index===0){
    // Two lateen sails billow between the ridge spar and the sandstone.
    const pole=anchor+10.4
    b.strut(bronze,[X,h,z],[X,pole,z],.28,.127)
    b.drum(gold,X,pole+.26,z,.27,1.25,7,.06)
    for(const v of both){
      const end=[a,y,z],top=[X,pole-.56,z]
      b.strut(bronze,top,[X+v*3,h+.31,z+v*4.93],.046,.055,4)
      const ribbon=(u,t)=>{
        const swell=Math.sin(u*PI)*Math.sin(t*PI)
        return [X+(a-X)*u*t+v*(1-u)*t*2.86,
          pole-.6-(pole-y)*t-.93*4*swell+(1-u)*t*(h-y+1.6),
          z+v*(.12+3.99*(1-u)*t+1.8*swell)]
      }
      b.strut(gold,top,end,.069,.079)
      for(let i=0;i<9;i++)for(let j=0;j<10;j++){
        const u=i/9,U=(i+1)/9,t=.02+.93*j/10,T=t+.093
        b.face(v>0?suncloth:shade(scarlet,1.85),ribbon(u,t),ribbon(U,t),ribbon(U,T),ribbon(u,T),
          .94,1,[u,t,U,T],.36*Math.sin(PI*t),.36*Math.sin(PI*T))
      }
    }
  }else if(m.index===1){
    // Twin spillways. The falling sheets run down solid faces of the
    // aqueduct piers, leaving the space under the arch entirely clear.
    b.profile(turquoise,X,h+1.48,z,[[0,.91],[.36,.75],[.61,.69],[.92,.47],[1.13,.037]],10)
    for(const p of r.gate){
      const v=p.x,z=p.z,cap=Math.max(...r.gate.map(g=>g.top))+.9
      for(const side of both){
        const edge=z+side*1.12
        b.block(turquoise,v,cap-.16,edge,1.84,.44,.77,0,.07)
        b.block(gold,v,cap,edge,1.88,.11,.83,0,.08)
        const length=r.high?3.64:4.89
        b.block(bone,v,cap-length-.39,edge+side*.53,2.44,1.05,1.88,0,.4,1.18)
        b.block(gold,v,cap-length+.09,edge+side*.53,2.81,.22,2.16,0,.46)
        b.block([10,0xffffff],v,cap-length+.23,edge+side*.53,2.58,.14,1.94,0,.46)
        b.block(turquoise,v,cap-length-.71,edge+side*.53,2.61,.19,2.09,0,.46)
        for(const d of both)b.strut(shade(gold,.74),
          [v+d*.25,cap-length-1.44,z+side*.88],[v+d*.75,cap-length-.71,edge+side*1.05],.154)
        const water=[10,0xffffff],fall=(u,t)=>[v+u*(1.41+t*.55),
          cap+.08-length*t,edge+side*(.47+.12*t+.09*Math.sin(t*4))+.06*Math.sin(7*u+t)]
        for(let i=0;i<9;i++)for(let j=0;j<5;j++){
          const u=j/5-.5,v=u+.2,t=i/9,T=t+1/9
          b.face(water,fall(u,t),fall(v,t),fall(v,T),fall(u,T),1,1,[u+.5,t,v+.5,T])
        }
      }
    }
  }else if(m.index===2){
    // Hoisting wheel, heated cable, cast-iron buckets and counterweight.
    const H=anchor+2.4
    b.strut(black,[X,h,z],[X,H,z],.33)
    b.strut(gold,[X,H,z],[a,y,z],.12)
    b.strut(bronze,[X,H+.56,z],[a,y+.56,z],.09)
    b.arc(black,X,H,z,2.31,2.86,.58,0,TAU,32)
    b.arc(light,X,H,z,2.3,2.41,.64,0,TAU,32)
    for(let i=0;i<12;i++){
      const angle=i*TAU/12
      b.strut(bronze,[X,H,z],[X+2.97*Math.cos(angle),H+2.97*Math.sin(angle),z],.13,.19)
    }
    for(let i=0;i<3;i++){
      const u=(i+1)/4,B=a+(X-a)*u,Y=y+(H-y)*u
      b.strut(bronze,[B,Y,z],[B,Y-1.53,z],.056)
      b.drum(black,B,Y-1.93,z,.58,.95,8,1.26)
      b.drum(gold,B,Y-1.5,z,.78,.15,8)
      b.drum(light,B,Y-1.38,z,.653,.17,8)
    }
  }else{
    // Two superposed crescents above a dark pool.
    const H=h+5.85
    b.strut(gold,[X,h+1.22,z],[X,H-3.1,z],.15)
    for(let i=0;i<4;i++){
      const start=i*PI*.5
      b.arc(gold,X,H,z,3.13,3.52,.37,start+.058,start+PI*.5-.058,9)
      b.arc(light,X,H,z,3.12,3.41,.28,start-.09,start+.05,4)
      const u=X+4.22*Math.sin(start),v=H+4.22*Math.cos(start)
      b.profile(light,u,v,z,[[-.79,.01],[0,.35],[.79,.01]],5)
    }
    for(let j=0;j<2;j++){
      const a=(r.high?-1:1)*PI*.53+j*.13
      b.arc(j?gold:light,X+j*s*.37,H,z,1.77-j*.14,2.21-j*.17,.28,a,a+PI*1.16,24)
    }
  }
}
