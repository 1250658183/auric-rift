// Hand-held relics use the armory's shared rigid meshes, keeping the world
// pickup and first-person silhouettes identical. Local forward is minus Z.
import {m,Forge,half,tau,vertical,lit} from './forge.js'

const {gold,bronze,ink,teal,mint,ceramic,edge,cobalt,ice,steel}=m
const frost=lit(0x60ffbf,1.46),white=lit(0xe5ffff,1.39)
const mirror=[-1,1]

function jadeSeal(b,socket,radius){
  b.at(socket,null,()=>{
    b.tube(ink,0,0,0,radius,.013,8)
    for(const [j,c] of [gold,teal,frost,ink].entries()){
      const r=radius*(.94-.166*j)
      b.ring(c,0,0,.006+j*.0008,r,r-radius*.15,.009,8)
    }
    for(let i=0;i<6;i++)b.at([0,0,.016],[0,0,i*tau/6],()=>{
      b.fin(edge,[[-.004,radius*.38],[0,radius*.85],[.004,radius*.38],[0,.004]],0,.002)
    })
    b.tube(white,0,0,.017,radius*.18,.006,6)
  })
}

// A broad split jade blade with a recurved spine, contrasting bevels and
// inlaid fuller. Each ribbon follows the cutting edge all the way to the tip.
export function moonBlade(b,blade,bolt,hatch){
  b.profile(steel,[[-.204,.095,.077],[-.124,.085,.074],[-.05,.079,.067],[.039,.053,.057]],2)
  b.tube(ink,0,-.102,0,.039,.2,12,vertical)
  for(let i=0;i<8;i++)b.ring(i%4?teal:gold,0,-.04-i*.021,0,.042,.033,.016,12,vertical)
  b.ring(bronze,0,0,-.133,.076,.043,.039)
  b.ring(gold,0,0,-.104,.067,.051,.012)
  jadeSeal(b,[0,0,.042],.051)
  for(const s of mirror){
    b.profile(teal,[[-.27,.011,.016,.167*s,.052],[-.21,.064,.055,.115*s,.045],[-.135,.072,.087,.066*s,.012],[-.082,.035,.064,.041*s,.005]],2)
    b.link(gold,[.167*s,.054,-.27],[.118*s,.071,-.208],.003,.012)
    b.link(gold,[.118*s,.071,-.208],[.05*s,.047,-.106],.012,.006)
    b.link(frost,[.148*s,.062,-.236],[.075*s,.045,-.122],.002,.007)
    b.link(steel,[.025*s,-.158,.005],[.083*s,-.055,-.194],.008,.014)
    for(let i=0;i<4;i++)b.block(i===0?mint:gold,(.075+i*.017)*s,.034+i*.007,-.136-i*.019,.008,.026,.018,.19,[0,-s*.69,.16*s])
    bolt.link(mint,[.033*s,0,-.094],[.07*s,.02,-.133],.003,.009)
  }
  hatch.ring(gold,0,0,0,.037,.029,.014,16)
  hatch.tube(mint,0,0,0,.024,.007,8)
  const layers=[[-1,0,white],[-.94,.15,frost],[-.79,.32,frost],[-.35,.83,mint],[-.18,1,edge],[-.1,.94,frost],[.08,.94,cobalt],[.6,.48,teal],[.75,.35,teal],[1,0,steel]]
  for(const side of mirror){
    for(let i=1;i<layers.length;i++){
      const a=layers[i-1],b=layers[i]
      blade.surface(b[2],20,1,(u,v)=>{
        const width=(.058+.016*Math.sin(Math.PI*u))*(1-Math.pow(u,7))
        const x=width*(v?b[0]:a[0])+.038*u*u
        const y=side*(v?b[1]:a[1])*(.017-.012*u)
        return [x,y,-.152-.77*u,u,v,.84+.16*Math.cos(u*22)]
      })
    }
    for(let i=0;i<7;i++){
      const z=-.23-i*.042
      blade.at([.012,side*(.016-i*.00062),z],[half,0,0],()=>{
        blade.fin(i%2?edge:mint,[[0,.013],[-.007,0],[0,-.014],[.009,.004]],0,.003)
      })
    }
  }
}

// A detached ice blossom spins about a faceted seed. Blades and engraved
// suspension rings are separate bodies so recoil can break their alignment.
export function coldOrrery(b,bar,rack,gate){
  b.at([0,0,-.166],[-.27,0,0],()=>{
    b.ring(cobalt,0,0,0,.094,.085,.014,32)
    b.ring(edge,0,0,.006,.094,.09,.006,32)
    b.ring(ice,0,0,-.008,.096,.094,.003,32)
    for(let j=0;j<12;j++)b.at([0,0,0],[0,0,j*tau/12],()=>{
      b.arc(j%3?ice:gold,0,0,.012,.087,.082,.004,.06,.401,6)
      b.block(j%3?edge:ice,.094,0,0,j%3?.012:.024,.009,.021,.23)
      b.tube(mint,.094,0,.012,.0025,.004,6)
    })
  })
  for(let i=0;i<5;i++)bar.at([0,0,-.17],[0,0,tau*i/5],()=>{
    bar.profile(ceramic,[[-.095,.004,.004,.08,.018],[-.048,.022,.027,.115,.022],[.005,.038,.049,.131,-.009],[.03,.012,.043,.123,-.034],[.051,.004,.006,.112,-.066]])
    bar.fin(cobalt,[[.11,-.023],[.118,.029],[.139,.012],[.133,-.031]],.027,.004)
    bar.link(gold,[.119,.033,.022],[.124,-.044,.046],.006,.003)
    bar.link(white,[.13,.02,.023],[.124,-.047,.045],.004,.002)
    bar.tube(ice,.108,.051,0,.009,.016,4)
  })
  rack.at([0,0,-.169],[0,0,.15],()=>{
    rack.ring(ice,0,0,0,.063,.059,.007,24)
    for(let i=0;i<4;i++)rack.at([0,0,.01],[0,0,tau*i/4],()=>{
      rack.fin(gold,[[0,.08],[-.014,.055],[0,.037],[.014,.055]],0,.008)
      rack.tube(mint,0,.055,.005,.008,.005,4)
    })
  })
  gate.profile(ice,[[-.076,.003,.003],[-.02,.08,.08],[.02,.065,.065],[.057,.002,.002]],0,true,6)
  for(let i=0;i<6;i++)gate.at([0,0,0],[0,0,tau*i/6],()=>{
    gate.link(cobalt,[.041,0,-.02],[.005,0,.059],.008,.001)
    gate.link(white,[.043,0,-.019],[.005,0,.059],.003,.001)
  })
}

export function frostRune(b){
  b.ring(gold,0,0,0,.037,.031,.007,6)
  b.ring(cobalt,0,0,0,.031,.016,.01,6)
  b.tube(ice,0,0,0,.018,.012,6)
  for(let i=0;i<6;i++)b.arc(white,0,0,.007,.027,.023,.003,i*tau/6,.79,4)
}

// Wrist origin matches the normal trigger hand, but the fingers extend
// independently towards the floating stone rather than wrapping a pistol.
export function castingHand(){
  const b=new Forge()
  b.profile(m.leather,[[-.126,.108,.038,-.006,-.074],[-.071,.136,.058,0,-.077],[.002,.119,.07,.015,-.089],[.066,.084,.079,.047,-.119]],2)
  for(let j=0;j<4;j++){
    const x=.042-j*.031,w=.015-j*.001,z=-.175+.008*Math.abs(j-1)
    const p0=[x,-.078,-.103],p1=[x*1.29,-.067+j*.005,z],p2=[x*1.47,-.025+j*.004,z-.034],p3=[x*1.31,-.006+j*.004,z-.012]
    b.link(m.gasket,p0,p1,w,w,10)
    b.link(m.gasket,p1,p2,w,w*.85,10)
    b.link(m.leather,p2,p3,w*.86,w*.74,10)
    b.ring(gold,x*1.21,-.071+j*.004,z+.016,w+.002,w-.002,.007,10)
    b.block(j===0?gold:ceramic,...p2,w*1.73,w*1.88,w*1.9,.38,[-.37,0,0],2)
    b.block(ink,...p3,w*1.53,w*1.71,w*1.5,.39,[-.59,0,0],2)
  }
  b.link(m.leather,[-.024,-.094,-.018],[-.084,-.06,-.08],.036,.024)
  b.link(m.gasket,[-.084,-.06,-.08],[-.081,-.017,-.118],.023,.016)
  b.block(ceramic,-.091,-.042,-.095,.025,.044,.049,.33,[.75,0,0],2)
  b.block(gold,-.103,-.04,-.099,.006,.022,.035,.25,[.75,0,0])
  b.at([.005,-.049,-.072],[half,0,0],()=>{
    b.ring(gold,0,0,0,.041,.032,.007,14)
    b.ring(ice,0,0,-.002,.033,.028,.007,14)
    b.tube(cobalt,0,0,-.002,.028,.008,14)
    for(let i=0;i<6;i++)b.at([0,0,-.008],[0,0,tau*i/6],()=>{
      b.fin(mint,[[0,.012],[-.004,.017],[0,.029],[.004,.017]],0,.002)
    })
    b.tube(gold,0,0,-.008,.009,.007,6)
  })
  for(let j=0;j<3;j++)b.ring(j===1?gold:m.ink,.041,-.115,.027+.013*j,.054,.047,.012,16,[.46,-.55,0])
  return b.mesh('casting-hand').geometry
}
