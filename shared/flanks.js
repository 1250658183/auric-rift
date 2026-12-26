import {ground} from './terrain.js'

// Extend the central height field without moving the existing bridge, arena,
// wind pads or their landing points. Each spoke has two open ends as well as
// lateral access. The two paths take opposite height profiles.
const regions=[
  {width:24,rise:-1,ridge:['赤帆高地',14,63,-55],gully:['风蚀河床',-9,62,-60]},
  {width:26,rise:1,ridge:['白鹭崖',9,67,-59],gully:['落英溪',-12,65,-59]},
  {width:28,rise:-1,ridge:['炉顶矿道',19,71,-62],gully:['沉铁沟',-4,71,-62]},
  {width:25,rise:-1,ridge:['观星台',-8,74,-64],gully:['影月谷',11,74,-64]}
]
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t)
const limit=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
// The along-seam bound must match the original grid. A tighter limit here
// would introduce a step across a steep section of the existing rim.
const grade=.403,seam=.412

export function extendFlanks(m){
  const {w:edge,d,index,terrain:core}=m
  const {width,rise,ridge,gully}=regions[index]
  const w=edge+width,cols=w*2+1,original=edge*2+1
  const h=new Float32Array(cols*(2*d+1))
  const cell=(x,z)=>(z+d)*cols+x+w
  for(let row=0;row<=2*d;row++)
    h.set(core.subarray(row*original,(row+1)*original),row*cols+width)
  m.w=w;m.terrain=h;m.heart=edge;m.trails=[]

  for(const side of [rise,-rise]){
    const high=side===rise,[name,centre,entry,exit]=high?ridge:gully
    const place=u=>side*(edge+u)
    const z=t=>Math.round(t*d)
    const u=high?width-10:width-11
    const points=[
      [-20,entry],[1,entry],[8,z(.55)],[u+(high?-1:2),z(.41)],
      [u+(high?1:-2),centre+10],[u,centre],[u,centre-11],
      [u+(high?-1:2),z(-.32)],[8,z(-.45)],[1,exit],[-20,exit]
    ]
    const path=points.map(([a,b])=>[place(a),b])
    const site=Math.sign(m.points[1].x)===side?1:2
    const trail={name,high,side,path,site,x:place(u),z:centre}
    m.trails.push(trail)

    // Interpolate the road centre for each row. Leave a level cross-section
    // for walking between the shoulders. Widen the transition at both ends.
    const sections=[]
    for(let k=-d;k<=d;k++){
      let mid=0
      for(let i=2;i<points.length-1;i++){
        const [x0,z0]=points[i-1],[x1,z1]=points[i]
        if(k>z0||k<z1)continue
        mid=x0+(x1-x0)*(z0-k)/(z0-z1)
        break
      }
      sections.push(mid)
    }
    // A continuous shoulder and a cut through the old riverbed. Tighten the
    // slope on both axes, keeping the seam fixed for collision and earth rays.
    for(let j=1;j<=width;j++){
      const x=place(j)
      for(let k=-d;k<=d;k++){
        const base=h[cell(place(0),k)]
        const lip=ease((.92-Math.abs(k/d))/.34)
        const crown=ease((.61-Math.abs((k-centre)/d))/.41)
        const lane=sections[k+d],bank=Math.max(.4,lane-2.47)
        const ripple=Math.sin(k*.116+index*2.6)
        const profile=high?2.25+5.3*crown+.76*ripple:-4.6-3.1*crown+1.7*ripple
        const slope=limit(profile/bank,-grade,grade)
        const cliff=(high?-1.9:3.2)*ease((j-lane-2.6)/(width*.33))
        const desired=base+lip*(slope*Math.min(j,bank)+cliff)
        const prev=h[cell(x-side,k)]
        h[cell(x,k)]=limit(Math.max(.28,desired),prev-grade,prev+grade)
      }
      for(let k=1-d;k<=d;k++){
        const q=cell(x,k)
        h[q]=Math.min(h[q],h[q-cols]+seam)
      }
      for(let k=d-1;k>=-d;k--){
        const q=cell(x,k)
        h[q]=Math.min(h[q],h[q+cols]+seam)
      }
    }
    trail.y=ground(m,trail.x,centre)
    const add=(a,b,w,d,h,type)=>{
      const x=place(a),base=ground(m,x,b)
      const block={x,z:b,w,d,h,type,base,top:base+h,flank:true}
      m.blocks.push(block)
      return block
    }
    // Interior rock shoulders screen the high road from the main approach.
    // Leave the centre clear for the overlook in both directions.
    add(width-9,z(.78),4.1,6.8,high?14.2:9.6,'rock')
    add(width-4.9,z(.56),2.31,3.36,8.2,high?'ruin':'rock')
    add(5.3,z(.42),2.51,4.32,high?8.2:13.8,'rock')
    const gate=high?centre-8:centre+8
    trail.gate=[add(u-5.4,gate,1.42,1.42,9.2,'pier'),add(u+4.5,gate,1.42,1.42,9.2,'pier')]
    const [a,b]=trail.gate
    trail.bell={x:(a.x+b.x)*.5,y:Math.max(a.top,b.top)-2.67,z:gate}
    add(4.7,z(-.31),2.32,3.69,high?6.8:12.7,'rock')
    add(width-5.6,z(-.47),2.44,4.2,7.9,high?'rock':'ruin')
    add(width-11,z(-.73),4.26,6.95,high?11.05:15.17,'rock')
  }
  for(const sample of h)if(sample>m.peak)m.peak=sample
  return m
}
