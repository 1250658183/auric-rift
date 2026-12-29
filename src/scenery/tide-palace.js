// Egret shoals. The lacquered arcade, screens and water basins all grow out
// of the simulation's own footprints. The secondary batch carries filigree,
// tile ribs, water lilies and pendants, never an essential collision surface.
import {Masonry,PI,TAU,shade,gold,amber} from './craft.js'
import {rotor} from './machinery.js'
import {ground} from '../../shared/terrain.js'

const roofTile=[20,0xffffff],lacquer=[21,0xffffff],lime=[22,0xffffff]
const silk=[23,0xffffff],lamp=[24,0xffffff,1.08]
const green=[20,0x458e90],ink=[21,0x413442],red=[21,0xffc291,1.23]
const gilt=shade(gold,1.31),bone=shade(lime,1.26)
const water=[10,0x95ffff],stone=[22,0x637e83],pearl=[22,0xfffcf0,1.44]
const sides=[-1,1]
const {sin,cos,min,max,pow}=Math

// Local +Z points towards the viewer. Bake each transform rather than
// creating separate meshes/materials for the roof, frame and carvings.
function mount(b,x,y,z,a,emit){
  const p=b.coords,n=b.normals,start=p.length,c=cos(a),s=sin(a)
  emit()
  for(let j=start;j<p.length;j+=3){
    const u=p[j],v=p[j+2],nx=n[j],nz=n[j+2]
    p[j]=x+c*u+s*v;p[j+1]+=y;p[j+2]=z+c*v-s*u
    n[j]=c*nx+s*nz;n[j+2]=c*nz-s*nx
  }
}

function rod(b,t,p,q,r,end=r,n=5){b.strut(t,p,q,r,end,n,false)}
function lantern(b,x,y,z,k=1,line=.39){
  const p=y-line-k*.54
  rod(b,ink,[x,y,z],[x,y-line,z],k*.024)
  b.profile(lamp,x,p,z,[[-.452*k,.184*k],[-.34*k,.342*k],[0,.397*k],[.31*k,.339*k],[.438*k,.201*k]],10)
  for(const s of sides){
    b.drum(ink,x,p+s*.455*k,z,.243*k,.121*k,8)
    b.drum(gilt,x,p+s*.39*k,z,.31*k,.057*k,10)
  }
  b.drum(red,x,p-.743*k,z,.064*k,.485*k,7,1.36)
  b.drum(gilt,x,p-.578*k,z,.101*k,.097*k,7)
}

// Hipped green-tile roofs. Each course follows a swept eave, with the
// outside four hips rising into a second curve at their upturned tips.
function roof(b,x,y,z,a,w,d,h,details=null){
  const rich=!!details
  const emit=()=>{
    const ridge=max(.065,w-.97*d),lift=min(.235*d,.42*h)
    // At t=0 the surface starts at a shallow ridge and flares out to t=1.
    const point=(side,u,t,dy=0)=>{
      const k=u*2-1,r=ridge+(w-ridge)*t
      const i=side%2===0?k*r:d*t,v=side%2===0?d*t:-k*d*t
      const s=side<2?1:-1
      return [s*(side%2===0?i:r),h*pow(max(0,1-t),1.82)+lift*pow(k,4)*t*t+dy,
        s*v]
    }
    const n=rich?12:5,steps=rich?5:3
    for(let j=0;j<4;j++){
      const p=(u,t,dy=0)=>point(j,u,t,dy)
      const underside=u=>{const a=p(u,.71);a[1]=-.365;return a}
      for(let i=0;i<n;i++){
        const l=i/n,r=(i+1)/n
        for(let k=0;k<steps;k++){
          const t=k/steps,v=(k+1)/steps
          if(j%2&&k===0)b.face(roofTile,p(l,t),p(r,v),p(l,v))
          else b.face(roofTile,p(l,t),p(r,t),p(r,v),p(l,v),1.13,1,[l,t,r,v])
          if(i===0)rod(b,gilt,p(l,t,.037),p(l,v,.037),rich?.099:.07,rich?.099:.07,rich?5:3)
          else if(rich)rod(details,i%3?green:roofTile,p(l,t,.025),p(l,v,.025),.046,.062)
        }
        b.face(green,p(l,1),p(r,1),p(r,1,-.241),p(l,1,-.241))
        b.face(red,p(l,1,-.241),p(r,1,-.241),underside(r),underside(l))
        b.face(gold,p(l,1.002,-.112),p(r,1.002,-.112),p(r,1.002,-.187),p(l,1.002,-.187))
        if(rich)rod(details,woodTone(i),underside(l),p(l,1,-.25),.063,.077)
      }
      const tip=p(0,1)
      const v=[tip[0]*1.051,tip[1]+.287,tip[2]*1.051]
      rod(b,gold,tip,v,.127,.083)
      rod(b,gilt,v,[tip[0]*1.066,tip[1]+.67,tip[2]*1.066],.09,.007)
    }
    // Closed soffit set well above a jump. No false walls at the eaves.
    b.block(ink,0,-.313,0,2*(ridge+(w-ridge)*.72),.28,d*1.45)
    b.block(lacquer,0,-.443,0,2*(ridge+(w-ridge)*.69),.122,d*1.366)
    b.block(green,0,h+.043,0,ridge*2+.32,.244,.324)
    b.block(gilt,0,h+.163,0,ridge*2+.29,.045,.344)
    for(const s of sides){
      rod(b,gold,[s*ridge,h+.118,0],[s*(ridge+.22),h+.466,0],.18,.088)
      rod(b,gilt,[s*(ridge+.22),h+.466,0],[s*(ridge+.16),h+.68,0],.087,.009)
    }
  }
  if(details)mount(details,x,y,z,a,()=>mount(b,x,y,z,a,emit))
  else mount(b,x,y,z,a,emit)
}
function woodTone(i){return i%3===0?gold:lacquer}

function column(b,t){
  const {x,z,w,d,base,top,h}=t
  const k=min(w,d),floor=base+.68
  b.block(stone,x,base-.513,z,2*w,2.33,2*d,0,k*.2,.957)
  b.block(lime,x,base+.481,z,2*w+.033,.211,2*d+.033,0,k*.177)
  b.block(gold,x,floor-.049,z,2*w,.103,2*d,0,k*.181)
  b.profile(lacquer,x,floor,z,[[0,.96*w,.96*d],[.37,.886*w,.886*d],
    [h-1.66,.822*w,.822*d],[h-.68,.97*w,.97*d]],12,PI/12)
  for(const [y,m,r,height] of [[floor+.092,ink,.984,.177],[floor+.21,gold,.981,.068],
    [floor+.54,gilt,.901,.056],[top-1.212,gold,.896,.071],[top-.943,green,.926,.29],
    [top-.75,gold,.95,.078]]){
    b.drum(m,x,y,z,r*w,height,12,1,r*d,PI/12)
  }
  b.block(red,x,top-.264,z,w*1.859,.528,d*1.859,0,.097)
  for(const s of sides){
    const p=z+s*d*.89
    b.block(ink,x,floor+1.72,p,k*.55,2.31,.049)
    for(let j=-1;j<=1;j++){
      const y=floor+1.71+j*.654,Z=p+s*.046
      const r=k*(j?.183:.251)
      for(let i=0;i<5;i++){
        const a=i*TAU/5
        const pt=(a,d)=>[x+sin(a)*d*r,y+cos(a)*d*r,Z]
        b.face(j?gold:pearl,pt(a,.068),pt(a-.54,.58),pt(a,1),pt(a+.54,.58))
      }
      b.strut(gilt,[x,y,Z],[x,y,Z+s*.024],.038,.047,6)
    }
  }
}

// A continuous ink landscape painted across several panels. The foreground
// bamboo and a vermilion sun sit in front of successively paler mountain rows.
function landscape(b,u,w,h,i,n){
  const point=(x,y,z)=>[u+(x-.5)*w,y*h,z]
  for(let j=0;j<3;j++){
    const palette=[0xa7c6a8,0x62968c,0x226470],depth=.042+.004*j
    const ridge=x=>{
      const t=(i+x)/n
      const a=sin(13*t+2*j)*.083+sin(21*t+.3*j)*.05+sin(48*t)*.02
      return .114-.111*j+a
    }
    for(let k=0;k<8;k++){
      const x=k/8,v=x+.125
      b.face([22,palette[j]],point(x,ridge(x),depth),point(v,ridge(v),depth),
        point(v,-.417,depth),point(x,-.417,depth),1.07,.54)
    }
  }
  if(i===n-1){
    const center=point(.56,.235,.051),radius=w*.155
    const rim=a=>[center[0]+cos(a)*radius,center[1]+sin(a)*radius,.051]
    for(let j=0;j<18;j++)b.face(red,center,rim(j*TAU/18),rim((j+1)*TAU/18))
  }
  if(i===0||i===n-1){
    const sign=i===0?1:-1
    const stalk=t=>point(.5+sign*(.331*t-.293),-.427+.79*t,.061)
    rod(b,green,stalk(0),stalk(1),.028,.012)
    for(let j=0;j<6;j++){
      const a=stalk(.316+j*.126),s=(j%2?-1:1)*sign
      for(let k=-1;k<=1;k++){
        const leaf=(d,v)=>[a[0]+s*w*d,a[1]+h*(v+k*d*.304),.07]
        b.face(green,leaf(0,0),leaf(.114,.025),leaf(.237,-.007),leaf(.077,-.012))
      }
    }
  }
}

function screen(b,t){
  const {x,z,w,d,h,base}=t,r=max(w,d),k=min(w,d)
  mount(b,x,base,z,d>w?PI*.5:0,()=>{
    b.block(lime,0,h*.5-.98,0,2*r,h+1.96,2*k,0,.04)
    b.block(stone,0,-.275,0,2*r+.031,1.244,2*k+.036,0,.036)
    b.block(lacquer,0,h-.236,0,2*r+.031,.228,2*k+.046)
    b.block(roofTile,0,h-.065,0,2*r+.067,.13,2*k+.089)
    for(const s of sides){
      b.block(red,s*(r-.101),h*.5,0,.23,h-.044,2*k+.071)
      b.block(gold,s*(r-.101),h-.423,0,.253,.082,2*k+.084)
      const end=s*(r+.026)
      b.block(green,end,h*.521,0,.05,h-.89,1.49*k)
      b.block(silk,end+s*.022,h*.521,0,.057,h-1.067,1.31*k)
      for(let j=-2;j<=2;j++){
        const p=k*.219*j
        b.block(ink,s*(r+.085),h*.521,p,.039,h-1.062,.049)
      }
      for(const v of sides)b.block(gilt,end+s*.061,h*.521+v*(h*.5-.77),0,.041,.05,1.423*k)
    }
    const n=Math.max(2,Math.round(2*r/1.36)),W=(2*r-.361)/n,H=h-.83
    if(H<=.1)return
    for(const s of sides)mount(b,0,.396+H*.5,s*k,s>0?0:PI,()=>{
      for(let i=0;i<n;i++){
        const u=(i+.5-n*.5)*W
        b.block(silk,u,0,.018,W-.037,H,.031)
        b.block(lacquer,u-W*.5,0,.032,.078,H+.03,.059)
        for(const v of sides)b.block(green,u,v*(H*.5-.091),.043,W,.06,.033)
        if(H>.81)landscape(b,u,W-.081,H,i,n)
      }
    })
  })
}

function lotus(b,x,y,z,r){
  const p=(a,d,h=0)=>[x+cos(a)*r*d,y+h,z+sin(a)*r*d]
  for(let i=0;i<9;i++){
    const a=i*TAU/9,u=p(a-.42,.56,.029),v=p(a+.42,.56,.029)
    b.face(i%2?bone:pearl,p(a,.11),u,p(a,1,.064),v)
    b.face([22,0xff749d],p(a,.11,.02),p(a-.55,.31,.043),p(a,.64,.097),p(a+.55,.31,.043))
  }
  b.drum(gilt,x,y+.031,z,.19*r,.106,8,.87)
}
function basin(b,f,t){
  const {x,z,w,d,h,base}=t,r=max(w,d),k=min(w,d)
  mount(b,x,base,z,d>w?PI*.5:0,()=>{
    b.block(stone,0,-.58,0,2*r,1.94,2*k,0,.113)
    b.block(lime,0,h*.5,0,2*r-.14,h-.26,2*k-.14,0,.08)
    b.block(gold,0,h-.26,0,2*r-.05,.069,2*k-.05,0,.12)
    b.block(green,0,h-.151,0,2*r,.129,2*k,0,.108)
    b.block(water,0,h-.093,0,2*r-.18,.025,2*k-.18)
    for(const s of sides){
      b.block(roofTile,0,h-.06,s*(k-.084),2*r,.12,.175,0,.049)
      b.block(roofTile,s*(r-.084),h-.06,0,.176,.12,2*k-.35)
      b.block(gold,0,.32,s*(k-.019),2*r-.19,.058,.049)
      b.block(roofTile,0,.22,s*(k-.013),2*r-.32,.126,.042)
      b.strut(gold,[0,h*.54,s*(k-.1)],[0,h*.54,s*(k+.013)],.151,.101,8)
    }
  })
  mount(f,x,base,z,d>w?PI*.5:0,()=>{
    for(let i=-1;i<=1;i++){
      f.drum(green,r*i*.53,h-.081,i*.174,.345,.008,9)
      lotus(f,r*i*.53,h-.069,i*.174,i?.234:.328)
    }
  })
}

function cap(b,t,y){
  const {x,z,top}=t
  b.block(red,x,(top+y)*.5-.06,z,1.44,y-top+.19,1.44,0,.085)
  b.block(ink,x,y-.227,z,1.74,.147,1.74)
  b.block(gold,x,y-.127,z,1.77,.051,1.77)
  for(let i=0;i<3;i++){
    const m=i===1?green:lacquer
    for(const a of [0,PI*.5])b.block(m,x,y+i*.25+.051,z,2.16+.47*i,.267,.589,a)
  }
}
function portico(b,f,l,r,south=false){
  const x=(l.x+r.x)*.5,y=max(l.top,r.top)+.19,z=l.z,w=(r.x-l.x)*.5
  cap(b,l,y);cap(b,r,y)
  b.block(red,x,y+.321,z,w*2+1.33,.95,.78)
  b.block(green,x,y-.047,z,w*2+.71,.237,.837)
  b.block(gold,x,y-.182,z,w*2+.18,.061,.81)
  for(const s of sides){
    for(const v of sides){
      const p=x+w*s,q=z+v*.70
      rod(b,lacquer,[p,y-1.027,q],[p-s*1.62,y+.14,q],.198,.18,7)
      rod(b,gold,[p-s*.32,y-.996,q],[p-s*1.82,y+.044,q],.041)
      const X=p-s*1.09,Y=y+.21,Z=z+v*1.69
      const hang=()=>lantern(b,X,Y,Z,.93,.415)
      if(south&&v>0)rotor(b,[X,Y,Z],[0,0,1],time=>.082*sin(time*2.7+X*.6)+.021*sin(time*1.3+Z),hang)
      else hang()
      b.block(red,p-s*1.09,y+.353,z+v*.84,.249,.385,1.97)
    }
    mount(f,x,y,z+s*.452,s<0?PI:0,()=>{
      for(let j=-3;j<=3;j++){
        const u=j*.624
        f.relief(j?gold:amber,[[u,.652,0],[u+.293,.323,0],[u,-.012,0],[u-.293,.323,0]],[0,0,.037])
        if(j)f.strut(green,[u,.324,.038],[u,.324,.079],.143,.102,4)
      }
    })
  }
  roof(b,x,y+1.13,z,0,w+1.793,2.574,1.846,f)
}

export function tidePalace(map){
  if(map.index!==1||!map.district)return
  const shell=new Masonry(),fine=new Masonry(),columns={}
  for(const t of map.district.blocks){
    if(t.district==='column'){
      column(shell,t)
      columns[t.part]=t
    }else if(t.district==='screen')screen(shell,t)
    else basin(shell,fine,t)
  }
  portico(shell,fine,columns.column1,columns.column2,true)
  portico(shell,fine,columns.column5,columns.column6)
  for(const t of [columns.column3,columns.column4,columns.column7]){
    cap(shell,t,t.top+.21)
    roof(shell,t.x,t.top+1.372,t.z,0,2.43,2.32,1.84)
  }
  gallery(shell,fine,columns)
  skyline(shell,fine,map)
  return {shell,fine}
}

// Folded ceramic plumage. The primary feathers spread into separated
// points, and the neck bends back before turning into a gilded bill.
function egret(b,x,y,z,a,scale){
  mount(b,x,y,z,a,()=>{
    const p=(u,v,w)=>[u*scale,v*scale,w*scale]
    const quill=(m,u,v,r,k=r)=>rod(b,m,p(...u),p(...v),r*scale,k*scale,7)
    for(const s of sides){
      quill(ink,[s*.091,.06,-.16],[s*.116,.46,-.08],.038)
      quill(gilt,[s*.091,.06,-.16],[s*.091,.06,.26],.05,.022)
      for(let i=0;i<8;i++){
        const t=i/7,q=2.42-t*1.39,h=1.96-1.12*t**1.77
        const u=p(s*.18,.74,.27-.45*t),k=p(s*q,h,-.1-.94*t)
        const v=p(s*(q*.59+.12),h*.59+.51,.16-.84*t)
        const w=p(s*(q*.57+.02),h*.58+.18,-.12-.84*t)
        b.face(i%2?pearl:bone,u,v,k,w)
        b.face(i%2?bone:lime,u,w,k,p(s*q*.59,h*.61+.392,-.05-.84*t))
        if(i===0)rod(b,gilt,v,k,.036*scale,.011*scale)
      }
    }
    quill(bone,[0,.55,-1.08],[0,.69,-.26],.011,.289)
    quill(pearl,[0,.69,-.26],[0,.81,.214],.289,.226)
    quill(pearl,[0,.81,.214],[0,1.13,.488],.226,.118)
    quill(pearl,[0,1.13,.488],[0,1.47,.211],.118,.09)
    quill(pearl,[0,1.47,.211],[0,1.61,.381],.098,.149)
    quill(bone,[0,1.61,.381],[0,1.61,.613],.149,.089)
    quill(gilt,[0,1.61,.613],[0,1.543,1.189],.092,.006)
    quill(bone,[0,1.676,.39],[0,1.491,-.115],.082,.001)
    for(const s of sides)quill(ink,[0,1.653,.467],[s*.133,1.653,.467],.051,.037)
  })
}

function gallery(b,f,c){
  const {column1:l,column2:r,column3:a,column4:v,column5:t,column6:u,column7:e}=c
  const x=(l.x+r.x)*.5,z=(l.z+t.z)*.5,span=l.z-t.z
  // Break the ridge at the entrance and exit for higher, independent roof
  // crests. The long, off-centre roof leaves the launch side open to the sky.
  const beam=9.14,axis=x-1.20
  for(const s of sides){
    const p=axis+2.215*s
    b.block(lacquer,p,beam,z,.477,.597,span-1.34)
    b.block(green,p,beam-.31,z,.512,.17,span-1.34)
    b.block(gold,p,beam-.42,z,.524,.064,span-1.34)
  }
  for(const q of [a.z,v.z]){
    b.block(red,axis,beam-.074,q,5.84,.424,.519)
    b.block(gold,axis,beam-.258,q,5.75,.083,.528)
  }
  roof(b,axis,beam+.663,z,PI*.5,span*.5-1.14,3.386,1.329)
  // Brackets on offset supports keep the centre sightline clear.
  for(const q of [a,v]){
    b.block(red,q.x,beam-.37,q.z,.997,1.077,1.12)
    const s=q===a?1:-1
    rod(b,lacquer,[q.x,q.top-.671,q.z],[q.x+s*2.733,beam-.067,q.z],.196,.174,8)
    rod(b,gold,[q.x,q.top-.82,q.z],[q.x+s*2.71,beam-.228,q.z],.062)
  }
  for(let i=-2;i<=2;i++){
    const q=z+i*3.942
    if(i)lantern(f,axis-2.215,beam-.41,q,.76,.23)
    if(i%2)lantern(f,axis+2.215,beam-.41,q,.76,.23)
  }
  for(const [q,p,yaw] of [[l,r,-.511],[t,u,2.63]]){
    const crest=max(q.top,p.top)+.19+1.13+1.846+.18
    egret(b,x,crest,q.z,yaw,1.45)
    b.arc(gilt,x,crest+1.06,q.z-.324,1.588,1.69,.117,-.22*PI,1.22*PI,23)
    for(const s of sides)rod(b,gold,[x+s*1.254,crest,q.z],[x+s*1.496,crest+.422,q.z-.324],.071)
  }
  egret(b,e.x,e.top+3.44,e.z,-1.48,1.015)
}

// A family of open-sided bell houses marks the approach, the aqueduct
// and the mirror court. Their lower beams rest on real, tall pier tops.
function belfry(b,f,t,major){
  const {x,z,top:y,w}=t,h=major?3.69:2.476,r=w*.838
  b.block(lacquer,x,y+.17,z,2*w+.144,.4,2*w+.144,0,.124)
  b.block(gold,x,y+.373,z,2*w+.176,.064,2*w+.176)
  for(const s of sides)for(const v of sides){
    b.block(red,x+s*r,y+h*.5,z+v*r,.236,h,.236)
    f.drum(gilt,x+s*r,y+h-.694,z+v*r,.219,.23,6)
  }
  b.block(lacquer,x,y+h-.452,z,2*w+.25,.395,2*w+.25)
  b.block(green,x,y+h-.265,z,2*w+.492,.194,2*w+.492)
  roof(b,x,y+h+.267,z,0,w*2.22,w*2.046,h*.592)
  lantern(b,x,y+h-.54,z,major?1.48:.819,.185)
  if(major)egret(b,x,y+h*1.592+.442,z,x>0?-1.074:1.074,1.225)
}

// The stepped pagodas stand beyond the walkable shoreline. Use just the
// curved outlines of each tier at this distance, without individual rafters.
function pagoda(b,x,y,z,k,steps){
  const width=7*k
  b.block(stone,x,y*.5-4,z,width*1.34,y+8,width*1.34,0,.413,.76)
  for(let j=0;j<steps;j++){
    const u=y+j*4.31*k,w=width*(1-.064*j)
    b.block(lime,x,u+1.876*k,z,w,3.799*k,w,0,.246)
    for(const s of sides){
      b.block(ink,x,u+1.961*k,z+s*w*.5,w*.789,1.812*k,.14)
      b.block(ink,x+s*w*.5,u+1.961*k,z,.14,1.812*k,w*.789)
      for(const v of sides)b.block(red,x+s*w*.48,u+1.877*k,z+v*w*.48,.614*k,3.807*k,.614*k)
    }
    const row=(r,h,bend)=>{
      const pts=[]
      for(let i=0;i<4;i++){
        const c=cos(i*PI*.5),s=sin(i*PI*.5)
        for(const t of [-1,-.5,0,.5])pts.push([x+r*w*(t*c+s),u+k*(h+bend*t**4),z+r*w*(c-t*s)])
      }
      return pts
    }
    const edge=row(.879,3.14,1.22)
    b.connect(red,edge,row(.879,2.832,1.22))
    b.connect(roofTile,row(.52,4.332,0),edge)
    if(j===steps-1){
      b.connect(roofTile,row(.136,6.644,0),row(.52,4.332,0))
      b.drum(gilt,x,u+8.096*k,z,.877*k,4.81*k,7,.025)
    }
  }
}
function skyline(b,f,m){
  for(const t of m.blocks){
    if(t.type!=='pier'||t.flank)continue
    if(t.z===106||t.z===28||Math.round(t.z)===45||Math.round(t.z)===-4||t.z<-97)belfry(b,f,t,t.z<-125)
  }
}

export function tideHorizon(b,m){
  if(m.index!==1)return
  for(const [x,z,k,n] of [[m.w+12,69,1.47,5],[-m.w-11,39,1.235,4],[m.w+13,-21,1.48,5],
    [-m.w-12,-103,1.42,5],[31,-m.d-14,1.761,6],[-18,-m.d-13,1.355,5]]){
    pagoda(b,x,ground(m,x,z)+6,z,k,n)
  }
}
