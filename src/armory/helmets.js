import {Forge,m,pi,tau,half,side,vertical,coat,mix} from './forge.js'

const {ink,black,steel,gold,edge,brass,ceramic,chalk,iron,bronze}=m
export const burgundy=coat(0x902723,3,.37,0,1)
export const grape=coat(0x452467,1,.15,0,.66)
export const armor=[ceramic,burgundy,coat(0x201e33,1,.39)]
export const silk=[coat(0x095b71,1,.025),coat(0x581323,1,.024),grape]
const trim=[chalk,m.red,brass]
const signs=[-1,1]
const mercury=coat(0x0a101e,1,.38)
const lamps=[m.sky,m.hot,m.violet]

// Lay the visor, face plates and inlaid sun rays on the *same* elliptical
// surface. Panels diverge towards the cheek instead of being flat decals.
function visor(b,h){
  const heavy=h===1,veil=h===2
  const w=heavy?.181:veil?.136:.152
  const shade=armor[h]
  function point(t,y,lift=0){
    const a=t*1.48,jaw=Math.min(1,.51+Math.max(0,y+.16)*2.89)
    const height=y>.107?1-25*(y-.107)**2:1
    const x=w*jaw*Math.sin(a)*height
    const z=-.01-(.179+.023*(1-jaw))*Math.cos(a)*height-.022*(1-jaw)-lift-.013*(1-Math.abs(t))**7
    return [x,y,z]
  }
  const line=t=>.017+Math.abs(t)**1.24*(heavy?.043:.067)
  b.surface(mercury,24,8,(u,v)=>[...point(u*2-1,mix(-.147,.144,v)),u,v,.49+.34*v])
  for(const s of signs){
    function panel(c,ts,bottom,top,lift,n=8,p=3){
      b.surface(c,n,p,(u,v)=>{
        const t=mix(ts[0],ts[1],u)
        return [...point(s*t,mix(bottom(t,u),top(t,u),v),lift+Math.sin(pi*v)*.003),u,v,.78+.27*v]
      })
    }
    const brow=t=>line(t)+.028-(heavy?.005:.069)*Math.exp(-t*t/.019)
    if(!veil){
      panel(shade,[0,.97],brow,t=>.184-.036*t,.019,12,5)
      panel(gold,[.015,.945],t=>brow(t)-.005,brow,.022,12,1)
      panel(ink,[.01,.94],t=>brow(t)-.011,t=>brow(t)-.005,.016,10,1)
      panel(trim[h],[.013,.76],t=>brow(t)+.002,t=>brow(t)+.017+.046*t,.024,11,2)
      panel(gold,[.01,.03],t=>brow(t),()=>.182,.026,1,4)
      panel(brass,[.004,.091],t=>.155-.073*t,t=>.182-.073*t,.022,2,1)
    }else{
      panel(armor[2],[0,.91],brow,t=>.185-.018*t,.012)
      panel(gold,[.01,.03],()=>-.13,()=>.163,.018,1,5)
      panel(brass,[.075,.72],t=>line(t)+.017,t=>line(t)+.021,.017,7,1)
    }
    const ends=heavy?[0,.728]:veil?[.159,.695]:[.096,.726]
    const glow=(t,u)=>.0015+(heavy?.015:.011)*Math.sin(pi*(heavy?.49+.51*u:u))
    panel(black,[0,.79],t=>line(t)-.029,t=>line(t)+.022,.003)
    panel(lamps[h],ends,(t,u)=>line(t)-glow(t,u), (t,u)=>line(t)+glow(t,u),.011,9,2)
    panel(heavy?m.sun:m.mint,[ends[0]+.046,ends[1]-.051],(t,u)=>line(t)-.002*Math.sin(pi*u),(t,u)=>line(t)+.002*Math.sin(pi*u),.015,8,1)
    const cheek=(t,u)=>-.146+.12*u+.039*u**2
    if(!heavy){
      panel(gold,[.034,.938],cheek,(t,u)=>-.121+.141*u+.028*u*u,.017,9,2)
      panel(shade,[.059,.934],(t,u)=>cheek(t,u)+.004,(t,u)=>-.074+.113*u+.031*u*u,.018)
      panel(veil?brass:gold,[.108,.91],(t,u)=>-.071+.108*u+.028*u*u,(t,u)=>-.068+.111*u+.028*u*u,.022,10,1)
      panel(veil?ink:clayWhite,[.548,.998],(t,u)=>-.066+.046*u,(t,u)=>-.013+.071*u,.012,5)
    }else{
      panel(burgundy,[.013,.743],(t,u)=>-.13+.073*u,(t,u)=>line(t)-.025,.018)
      panel(m.red,[.02,.193],(t,u)=>-.101+.019*u,t=>line(t)-.019,.027,3)
      panel(ink,[.202,.257],()=>-.126,t=>line(t)-.026,.026,2)
      b.block(black,s*.107,-.061,-.145,.096,.099,.071,.27,[.18,-s*.72,s*.13])
      b.block(burgundy,s*.111,-.055,-.153,.089,.077,.073,.28,[.19,-s*.67,s*.139])
      b.block(brass,s*.101,-.079,-.168,.041,.039,.035,.27)
      b.link(gold,[s*.098,-.074,-.184],[s*.081,-.146,-.22],.021,.004,9)
      b.tube(ceramic,s*.079,-.133,-.21,.007,.011,8)
      b.block(steel,s*.033,-.111,-.157,.063,.064,.063,.19,[0,-s*.51,s*.47])
      b.block(burgundy,s*.035,-.108,-.164,.069,.055,.063,.21,[0,-s*.51,s*.47])
    }
    for(let j=0;j<4;j++){
      const t=.054+j*.091,end=t*1.52
      const y=.075+.022*j/4,top=.178-j*.011
      b.surface(gold,1,5,(u,v)=>[...point(s*(mix(t,end,v)+(u-.5)*(.02-.009*v)),mix(y,top,v),.029),u,v])
    }
    b.tube(black,s*w,.018,.004,.068,.024,16,side)
    b.tube(shade,s*(w+.012),.018,.004,.062,.021,12,side)
    b.tube(brass,s*(w+.026),.018,.004,.045,.01,14,side)
    b.tube(gold,s*(w+.032),.018,.004,.038,.006,12,side)
    b.tube(ink,s*(w+.035),.018,.004,.02,.005,10,side)
    b.tube(lamps[h],s*(w+.039),.018,.004,.012,.004,10,side)
  }
  b.surface(gold,16,4,(u,v)=>{
    const a=pi*u
    return [...point((.21+.033*v)*Math.cos(a),.075+(.047+.006*v)*Math.sin(a),.032),u,v]
  })
  b.surface(heavy?edge:gold,10,3,(u,v)=>{
    const a=pi*u
    return [...point(.174*Math.cos(a)*v,.075+.039*v*Math.sin(a),.029),u,v]
  })
}
const clayWhite=coat(0xc5bba1,3,.23)

// A ridge with separated edge trim and a concave underside.
function vane(b,s,j){
  const height=.182-j*.079,lift=.087-j*.024
  const x=s*(.061+.033*j),depth=.251+j*.01
  function wing(u,v,d=0){
    const t=2*v-1,w=(1-u)**.52
    const span=t*w*(j===0?.041:.055)
    return [x+s*(.054*u+span*(j===0?1:.28)),height+lift*u+.036*Math.sin(pi*u)+span*(j===0?.09:.92)-.032*t*t*w+d,-.093+depth*u+.102*u*u]
  }
  b.surface(j===2?m.clay:ceramic,7,4,(u,v)=>[...wing(u,v),u,v,1-.38*Math.abs(2*v-1)])
  b.surface(gold,7,1,(u,v)=>[...wing(u,.91+.09*v,.002),u,v])
  b.surface(steel,7,2,(u,v)=>[...wing(u,v,-.011*(1-u)),u,v])
}
function cowl(b){
  const drape=(t,v,edge=0)=>{
    const a=t*1.63,side=Math.abs(t)
    const width=.179+.061*v
    return [Math.sin(a)*width,.238-.246*side-.123*v-.049*v*side+.018*Math.cos(9*t)*v,-.19+.298*v+.063*side-.015*Math.sin(11*t)*v-edge]
  }
  b.surface(grape,26,9,(u,v)=>[...drape(2*u-1,v),u,v,.72+.35*Math.sin(3.2*u)+.076*Math.sin(30*u)])
  for(const line of [0,.081])b.surface(gold,26,1,(u,v)=>[...drape(2*u-1,line+.019*v,.001),u,v])
  for(const sign of signs){
    b.surface(grape,7,6,(u,v)=>{
      const [x,y,z]=drape(sign,u)
      return [x*(1-.24*v)+sign*.02*Math.sin(pi*v),y-.216*v,z-.041*v,u,v,.86-.28*v]
    })
    b.at([sign*.124,.142,.029],[.31,.18*sign,-.14*sign],()=>{
      b.at([0,0,0],vertical,()=>{
        b.profile(ink,[[0,.089,.084],[.084,.09,.072],[.17,.055,.042],[.286,.002,.002]],1)
      })
      b.fin(gold,[[-.034,.06],[0,.272],[.034,.06],[0,.008]],-.037,.005)
      b.fin(brass,[[-.028,.06],[0,.252],[0,.019]],-.042,.003)
      for(let j=0;j<5;j++){
        const h=.043+j*.022
        b.link(ink,[-.02,h,-.043],[.02-j*.002,h+.022,-.043],.0024,.0021,4)
      }
    })
  }
}
export function helmet(hero){
  const b=new Forge()
  b.at([0,0,0],vertical,()=>{
    b.profile(ink,[[-.149,.142,.166,0,.061],[-.067,.255,.242,0,.027],[.047,.298,.306,0,.005],[.143,.239,.208],[.184,.071,.085]],0,true,16)
    b.profile(armor[hero],[[-.119,.124,.122,0,-.058],[-.033,.279,.206,0,-.062],[.103,.289,.233,0,-.041],[.151,.256,.223,0,-.006],[.191,.137,.146],[.193,.034,.059]],2)
  })
  visor(b,hero)
  if(hero===0){
    for(const s of signs)for(let j=0;j<4;j++)vane(b,s,j)
    b.profile(chalk,[[-.132,.008,.017,0,.169],[-.009,.043,.036,0,.187],[.12,.047,.053,0,.204],[.246,.002,.002,0,.297]])
  }else if(hero===1){
    b.profile(burgundy,[[-.142,.119,.043,0,.122],[-.061,.122,.073,0,.173],[.108,.12,.076,0,.171],[.165,.103,.064,0,.103]])
    b.block(gold,0,.212,.007,.011,.008,.19,.17)
    for(const s of signs){
      b.block(black,s*.068,.181,.013,.029,.042,.142,.14)
      b.fin(burgundy,[[s*.126,.018],[s*.161,.12],[s*.195,.064],[s*.181,-.017]],-.027,.123)
    }
  }else cowl(b)
  return b.mesh('helmet')
}
