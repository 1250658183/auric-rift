import {Forge,TAU,sides,iris,ribbon,black,steel,bronze,gold,pale,bone,jade,azur,glyph,crimson,silk,fire,coal,sun} from './forge.js'

const {sin,cos,PI}=Math
function elytra(f,s){
  // Cut a pair of curved carapace doors from the same shell. When folded,
  // both halves follow the beetle's rib cage. Opening reveals the hot vanes.
  f.bone('shell'+s,'thorax',[s*.068,.301,.052])
  const plate=(u,v,k=0)=>{
    const a=u*PI*.65+.061,r=.467+.092*sin(v*PI)+k
    const q=.37+.61*sin(v*PI)**.781
    return [s*(sin(a)*r*q+.012*(1-v)+v*v*.146),-.832*v+.084*cos(a),-cos(a)*r*q-.083+v*.37]
  }
  f.grid(glyph,12,12,(u,v)=>plate(u,1-v))
  f.grid(jade,10,10,(u,v)=>plate(u,1-v,-.018))
  const curve=(fn,m,w)=>f.path(m,Array.from({length:15},(_,i)=>fn(i/14)),w,5)
  for(const j of [0,.96])curve(v=>plate(j,v,.002),gold,.022)
  for(const j of [0,1])curve(u=>plate(u,j),gold,.021)
  curve(v=>plate(.072,v,.003),fire,.008)
  curve(v=>plate(.289+.088*sin(PI*v),v,.007),pale,.011)
  for(let j=0;j<5;j++){
    const t=.169+j*.139
    f.grid(j%2?jade:bone,6,3,(u,v)=>plate(.34+.61*u,t-.064+.14*u+v*.09,.027))
    curve(u=>plate(.345+.61*u,t+.021+.14*u,.036),gold,.014)
  }
  f.path(gold,[[s*.081,0,.132,.062],[s*.406,.112,.313,.046],[s*.588,.241,.491,.002]],.024,8)
  // The translucent parts of a real wing are replaced by gold ribs with
  // emissive threads. No alpha sorting or extra draw calls on a mobile GPU.
  f.bone('fan'+s,'thorax',[s*.228,.198,.154])
  for(let j=0;j<5;j++){
    const a=.416-j*.266,L=1.094-.049*j
    const at=(u,v,off=0)=>{
      const d=u*L,w=v*(.044+.104*sin(PI*u))*(1-u**4)
      return [s*(d*cos(a)-w*sin(a)),d*sin(a)+w*cos(a)-.104*d*d,.126*d+.081*j*u+off]
    }
    for(const side of sides){
      f.grid(side===1?gold:jade,7,1,(u,v)=>at(u,v*side,-.047*v+.004))
      f.path(side===-1?coal:fire,[at(.06,.6*side,-.036),at(.44,.6*side,-.039),
        at(.83,.62*side,-.032),[...at(.986,0,-.013),.001]],.012,5)
    }
    f.path(pale,[at(.02,0,-.059),at(.49,0,-.074),[...at(1,0,-.051),.002]],.017)
  }
}

import {seaCrown} from './regalia.js'
export function wingForm(crowned=false){
  const f=new Forge()
  f.bone('thorax','base',[0,.668,0])
  f.shell(black,[[-.15,.292,.32],[.031,.421,.443],[.244,.373,.393],
    [.471,.284,.302],[.73,.106,.098],[.814,.019,.022]],14,1,'z')
  for(let i=0;i<7;i++){
    const r=.395-.041*i
    f.shell(i%2?jade:steel,[[.128+i*.089,r,r],[.205+i*.089,r+.008,r+.012],[.247+i*.089,r*.92,r*.96]],13,1,'z')
    f.ring(i%2?fire:gold,[0,0,.192+.089*i],r+.013,.015,'z',16,5)
  }
  f.shell(glyph,[[.117,.376,.253],[.342,.397,.298],[.451,.278,.183],[.511,.066,.091]],14,.84)
  for(const s of sides){
    f.plate(bone,[[0,.356,-.354],[s*.231,.387,-.289],
      [s*.303,.459,-.128],[s*.043,.543,.162],[0,.491,-.026]],[.027*s,.07,-.041],gold,.17)
    f.path(gold,[[0,.366,-.226,.077],[s*.113,.528,-.218,.049],[s*.184,.598,-.354,.002]],.041,9)
  }
  f.bone('turret','base',[0,.67,-.49])
  f.shell(steel,[[.017,.252,.251],[.134,.347,.352],[.243,.355,.377],[.454,.236,.268]],14,.84,'z')
  f.ring(gold,[0,0,.159],.359,.041,'z',24,6)
  f.ring(fire,[0,0,.219],.364,.017)
  f.bone('focus','turret',[0,0,-.14])
  iris(f,[0,0,.211],.211,12,true)
  f.bone('drum','turret')
  for(let j=0;j<9;j++){
    const a=j*TAU/9
    const at=(r,d,t)=>[r*cos(a+t),r*sin(a+t),d]
    f.plate(j%3?glyph:bone,[at(.252,-.033,-.174),at(.354,.032,-.322),
      at(.416,.093,.047),at(.303,.036,.401),at(.235,-.029,.229)],[0,0,-.073],gold,.152)
    if(j%3===0)f.orb(fire,at(.348,-.017,0),.042,8,4)
  }
  for(const s of sides){
    f.bone('jaw'+s,'turret',[s*.218,-.178,.072])
    f.path(steel,[[0,0,0,.089],[s*.178,-.104,-.04,.073],[s*.146,-.217,-.089,.057],
      [s*.047,-.272,-.167,.015]],.061,9)
    f.path(pale,[[s*.112,-.214,-.073,.057],[s*.086,-.252,-.151,.041],[s*-.087,-.22,-.182,.001]],.03,8)
    f.path(fire,[[s*.142,-.132,-.113],[s*.104,-.206,-.149],[s*.008,-.218,-.184]],.011)
    for(let j=0;j<3;j++){
      f.bone('leg'+s+':'+j,'thorax',[s*.253,-.203+j*.013,-.055+j*.196])
      f.orb(black,[0,0,0],.076,8,4)
      f.path(gold,[[0,0,0,.059],[s*.128,-.079,.046,.045],[s*.241,-.053,.031,.034]],.041)
      f.orb(jade,[s*.231,-.052,.031],.069,8,4)
      f.path(steel,[[s*.216,-.054,.041,.049],[s*.269,-.161,.053,.026],[s*.273,-.289,.031,.025]],.033)
      f.path(bone,[[s*.273,-.288,.031,.036],[s*.24,-.357,-.041,.019],[s*.196,-.39,-.108,.001]],.022)
      f.path(fire,[[s*.253,-.069,-.011],[s*.303,-.139,.044],[s*.28,-.266,.015,.005]],.015)
    }
    ribbon(f,'tail'+s,'thorax',[s*.097,-.091,.565],.596,.05,4,silk)
    elytra(f,s)
  }
  if(crowned)seaCrown(f)
  return f.finish('wing',2.1,1.27)
}
