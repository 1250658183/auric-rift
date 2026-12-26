import {dice,shade,limestone,bronze,gold,ash,celadon,amber,lazuli,turquoise,black,bone,scarlet} from './craft.js'

// The top face is the same plane as the walkable server deck. Trim is
// recessed into it. Both edges remain open along the whole playable span.
export function crossing(b,map){
  const {x,lo,hi,y,w,bank}=map.bridge,k=map.index
  const stone=[bronze,bone,ash,black][k],side=[lazuli,turquoise,bronze,lazuli][k]
  const glow=[amber,celadon,[8,0xff590d,1.79],[8,0xbe91ff,1.78]][k]
  const rim=[limestone,bone,black,gold][k]
  const n=Math.ceil((hi-lo)/(k===0?.83:2.24)),len=(hi-lo)/n,random=dice(417+k)
  const signs=[-1,1]
  const center=(hi+lo)*.5
  b.block(shade(stone,.62),x,y-.287,center,2*w,.345,hi-lo)
  for(let i=0;i<n;i++){
    const z=lo+len*(i+.5)
    b.block(shade(stone,.83+.31*random()),x,y-.061,z,w*2-.66,.122,len-.031,0,.027)
    for(const s of signs){
      const u=x+s*(w-.26)
      b.block(side,u,y-.094,z,.53,.189,len-.03)
      b.block(gold,u-s*.29,y+.003,z,.061,.015,len-.05)
      b.block(rim,x+s*(w+.012),y-.235,z,.092,.42,len-.09)
      if(i%3===0)b.drum(gold,u,y+.004,z,.095,.029,6)
      if(k===1||k===2)b.block(glow,u+s*.132,y+.002,z,.049,.012,len-.076)
      if(k===2){
        for(let j=-1;j<=1;j++)b.block(black,x+s*1.07,y+.002,z+j*len*.23,1.09,.01,.076,s*.28)
      }
    }
  }
  for(const s of signs){
    const u=x+s*(w+.023)
    b.block(gold,u,y-.36,center,.091,.089,hi-lo)
    for(const t of signs){
      const z=t===1?hi-bank:lo+bank
      // A keystone, framed mosaic courses, and a sun inset on each side.
      for(const j of [1,4.5,8.5,12.5]){
        const zz=z+t*j
        const bottom=Math.min(5.12,(bank-j)*.356)
        const h=bottom-.49
        if(h<.4)continue
        b.block(side,u,y-bottom+h*.5,zz,.093,h,1.17,0,.038)
        b.block(gold,u+s*.038,y-bottom+h*.5,zz,.048,.117,1.29)
        b.drum(glow,u+s*.072,y-bottom+h*.5,zz,.081,.32,6,.096)
      }
    }
  }
  const size=hi-lo-2*bank
  for(let j=0;j<=8;j++){
    const z=lo+bank+j*size/8
    b.block(black,x,y-.482,z,2*w+.14,.132,.28)
    for(const s of signs){
      const u=x+s*(w-.14)
      b.block(gold,u,y-.51,z,.46,.19,.39,0,.052)
      if(j%2===1){
        const colour=k===0?scarlet:side
        const flag=(side,dx,dz)=>[u+side*.14+dx,y-.55-dz,z+side*.36]
        b.face(colour,flag(-1,0,0),flag(1,0,0),[u,y-1.27,z],null,1,1.25,undefined,0,.14)
      }
    }
  }
  // Inlaid arrows point up the approaches and out along the bridge.
  for(const dir of signs)for(let j=0;j<3;j++){
    const z=(dir===1?lo:hi)+dir*(1.57+j*.99)
    for(const s of signs){
      b.block(j===0?glow:gold,x+s*.35,y+.011,z-.212*dir,.93,.016,.109,dir*s*.51)
    }
  }
  b.block(side,x,y+.013,center,2.11,.021,2.11,Math.PI*.25,.09)
  b.block(gold,x,y+.025,center,1.87,.018,1.87,Math.PI*.25,.09)
  b.block(stone,x,y+.034,center,1.65,.018,1.65,Math.PI*.25,.09)
  b.drum(glow,x,y+.046,center,.37,.012,12)
}
