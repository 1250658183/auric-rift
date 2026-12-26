import * as T from 'three'
import {m,Forge,half,vec} from './forge.js'
import {armor,silk} from './helmets.js'
const {black,ink,steel,iron,gold,brass,edge,ceramic,chalk,gasket,leather,cobalt}=m

// Local sleeve axis goes from the wrist, through the elbow, towards the
// shoulder. Only this outer section scales, the glove retains its dimensions.
function bracer(hero){
  const b=new Forge(),plate=hero===2?m.iris:armor[hero]
  b.profile(leather,[[0,.098,.09],[.038,.103,.096],[.056,.127,.109],[.134,.143,.126],[.224,.16,.138],[.271,.146,.135],[.295,.114,.121]],0,true,14)
  const wall=hero===1?steel:hero===2?armor[2]:cobalt
  for(let j=0;j<4;j++){
    const r=.052+j*.0017
    b.ring(j===3?brass:ink,0,0,j*.012,r,r-.011,.009,12)
  }
  b.profile(wall,[[.056,.132,.124],[.073,.136,.13],[.23,.171,.151],[.259,.153,.143]],2)
  b.ring(gold,0,0,.063,.071,.057,.012,16)
  b.ring(brass,0,0,.248,.085,.068,.014,16)
  for(const side of [-1,1]){
    b.at([side*.046,.025,.156],[.057,-.087*side,-.625*side],()=>{
      b.profile(plate,[[-.091,.032,.04,0,-.004],[-.067,.058,.055],[.036,.072,.059],[.069,.058,.046,0,.005],[.081,.035,.027]],1)
      b.block(gold,side*.023,.022,0,.008,.011,.128,.29,[0,-.09*side,0])
      for(let j=0;j<4;j++)b.block(steel,0,.028,-.04+j*.02,.029,.004,.009,.1,[0,side*.32,0])
      b.block(ink,-side*.012,.026,.026,.011,.009,.076,.16)
      b.block(m.lines[hero],-side*.012,.031,.026,.006,.002,.052,.16)
    })
  }
  b.profile(gold,[[.074,.024,.009,0,.064],[.144,.063,.016,0,.078],[.216,.067,.014,0,.083],[.237,.039,.009,0,.081]],1)
  b.block(ink,0,.081,.173,.054,.015,.099,.17,[-.09,0,0])
  b.block(wall,0,.088,.171,.048,.008,.077,.17,[-.09,0,0])
    for(const sign of [-1,1]){
      const shell=(u,v,lift=0)=>{
        const a=sign*(.36+u*1.06)
        const r=.073+.023*v+.003*Math.sin(u*Math.PI)+lift
        return [Math.sin(a)*r,Math.cos(a)*r,.079+v*.15+.014*Math.sin(Math.PI*u)-.019*u,u,v,.76+.28*Math.sin(Math.PI*u)]
      }
      b.surface(plate,8,6,(u,v)=>shell(u,v))
      for(const edge of [.04,.91])b.surface(gold,1,6,(u,v)=>shell(edge+u*.038,v,.001))
      for(const z of [.071,.94])b.surface(brass,8,1,(u,v)=>shell(u,z+v*.019,.001))
      for(const v of [.183,.795]){
        const [x,y,z]=shell(.201,v,.002)
        b.tube(ink,x,y,z,.005,.003,8,[half,.57*sign,0])
        b.tube(gold,x,y+.001,z,.003,.004,6,[half,.57*sign,0])
      }
      b.surface(brass,1,6,(u,v)=>shell(.52+.021*u,.12+v*.77,.0012))
      b.surface(steel,5,1,(u,v)=>shell(.19+.6*u,.47+.083*u+.012*v,.001))
      if(hero===1)for(let j=0;j<3;j++){
        b.surface(steel,6,2,(u,v)=>shell(.21+u*.67,.17+j*.21+.108*v+.099*u,.006*Math.sin(v*Math.PI)+.001))
        b.surface(gold,6,1,(u,v)=>shell(.21+u*.67,.17+j*.21+.015*v+.099*u,.002))
      }
      if(hero===2)for(let j=0;j<3;j++){
        b.surface(silk[2],6,2,(u,v)=>shell(.21+u*.67,.17+j*.21+.108*v+.099*u,.001))
        b.surface(m.violet,6,1,(u,v)=>shell(.21+u*.48,.19+j*.21+.02*v+.099*u,.0014))
      }
    }
    b.surface(m.patina,4,4,(u,v)=>[(u-.5)*.046,.092+(v-.5)*.006,.167+(v-.5)*.061,u,1-v])
    b.block(m.lines[hero],0,.078,.118,.009,.008,.039,.2,[-.125,0,0])
    for(const x of [-.019,.019])for(const z of [.139,.202])b.tube(edge,x,.092+(z-.156)*.103,z,.004,.005,6,[half,0,0])
    b.ring(ink,0,0,.231,.089,.071,.008,18)
    b.ring(gold,0,0,.222,.089,.067,.006,18)
    b.ring(steel,0,0,.075,.072,.058,.008,18)
    for(let k=0;k<7;k++){
      const a=(k-3)*.362
      b.block(k===3?m.lines[hero]:gold,Math.sin(a)*.072,Math.cos(a)*.072,.077,.012,.007,.008,.19,[0,0,-a])
    }
  return b.mesh('vambrace').geometry
}
function hand(s){
  const b=new Forge()
  if(s<0){
    b.profile(leather,[[-.109,.062,.034,-.014,-.092],[-.069,.128,.073,-.025,-.091],[.033,.147,.086,-.031,-.094],[.091,.099,.087,-.071,-.101],[.117,.058,.061,-.078,-.104]],2)
    for(let j=0;j<4;j++){
      const z=-.087+j*.04,h=Math.sin((j+.35)*.79)
      b.block(gasket,.003,-.099,z,.125-h*.013,.049,.041,.35,[.069,-.041,.052],2)
      b.block(leather,.052,-.074,z,.048,.089,.039,.39,[.03,0,.172],2)
      b.block(gasket,.045,-.038,z,.039,.049,.037,.4,[.03,0,.55],2)
      b.block(ink,-.07,-.079,z,.048,.059,.039,.31,[.059,0,-.3],2)
      b.block(steel,-.092,-.074,z,.019,.041,.034,.21,[.06,0,-.3])
      b.block(m.gum,-.101,-.072,z,.007,.019,.024,.26,[.06,0,-.38])
    }
    b.block(gasket,-.08,-.047,.043,.06,.105,.08,.37,[.127,.231,-.19],2)
    b.block(iron,-.106,-.047,.046,.022,.068,.055,.39,[.114,.23,-.093],2)
    b.block(brass,-.117,-.032,.044,.012,.028,.039,.22,[.11,.23,-.094])
    b.block(black,-.124,-.032,.044,.005,.022,.029,.22,[.11,.23,-.094])
    b.block(m.mint,-.127,-.032,.044,.003,.009,.017,.21,[.11,.23,-.094])
    // Thumb points along the handguard, with two independently bevelled plates.
    b.profile(leather,[[-.073,.018,.025,-.076,.018],[-.061,.04,.048,-.081,.018],[-.035,.044,.053,-.087,.009],[.005,.049,.057,-.092,.002],[.037,.052,.062,-.085,-.019],[.063,.047,.043,-.08,-.032]],2)
    b.block(steel,-.091,.018,-.04,.039,.041,.05,.36,[.31,-.15,.15],2)
    b.block(chalk,-.102,.025,-.042,.025,.033,.044,.36,[.31,-.15,.15],2)
    b.block(black,-.093,.007,-.014,.046,.049,.01,.36,[.31,-.15,.15],2)
    b.block(ceramic,-.105,.006,.008,.031,.04,.034,.32,[.41,-.2,.17],2)
    b.block(gold,-.119,.012,.009,.007,.009,.023,.17,[.41,-.2,.17])
  }else{
    b.block(ink,.052,-.111,.024,.071,.13,.118,.41,[.18,0,-.13],2)
    b.block(steel,.079,-.096,.034,.042,.093,.102,.4,[.21,-.16,-.16],2)
    b.block(ceramic,.096,-.1,.039,.023,.078,.085,.23,[.19,-.13,-.16])
    for(let j=0;j<3;j++){
      const y=-.1-j*.029
      b.block(gasket,0,y,-.033,.12,.034,.047,.34,[.14,0,-.035],2)
      b.block(leather,-.036,y,-.008,.041,.033,.058,.41,[.15,.12,.02],2)
    }
    b.block(gasket,.018,-.086,-.061,.046,.034,.074,.38,[0,.46,-.08],2)
    b.block(ink,-.025,-.069,.015,.05,.054,.117,.44,[.12,.33,.08],2)
    b.block(iron,-.043,-.061,.007,.036,.042,.081,.44,[.12,.33,.08],2)
  }
  return b.mesh(s<0?'support':'trigger')
}
const forward=vec(0,0,1)
// Geometry is shared by both wrists and cached across respawns. Switching
// heroes does not allocate new buffers, change the pose or duplicate draws.
let sleeves
export function glove(parent,s){
  const palm=hand(s);parent.add(palm)
  sleeves??=[0,1,2].map(bracer)
  const sleeve=new T.Mesh(sleeves[0],palm.material)
  sleeve.name='vambrace'
  parent.add(sleeve)
  const joint=vec(),anchor=vec(),shoulder=vec(),out=vec(),q=new T.Quaternion()
  const snap=s<0?vec(-.076,-.107,.089):vec(.055,-.135,.056)
  return {palm,sleeve,follow(gun,aspect,hero,dir=0){
    sleeve.geometry=sleeves[hero]||sleeves[0]
    palm.position.applyQuaternion(gun.quaternion).add(gun.position)
    palm.quaternion.premultiply(gun.quaternion)
    anchor.copy(snap).applyQuaternion(palm.quaternion).add(palm.position)
    sleeve.position.copy(anchor)
    shoulder.set(s*.265*Math.min(1,aspect),-.247,.056)
    // Solve a two-segment chain, elbow plane angled away from the receiver.
    const d=out.subVectors(shoulder,anchor).length()
    out.normalize()
    const len=Math.max(.333,d*.51),upper=Math.max(.326,d*.515)
    const along=(d*d+len*len-upper*upper)/Math.max(.01,2*d)
    joint.set(s*.68,-1,.024)
    joint.addScaledVector(out,-joint.dot(out)).normalize().multiplyScalar(Math.sqrt(Math.max(0,len*len-along*along))).addScaledVector(out,along)
    sleeve.scale.z=len/.282
    sleeve.quaternion.setFromUnitVectors(forward,joint.normalize())
    sleeve.quaternion.multiply(q.setFromAxisAngle(forward,s*.44+dir*.27))
  }}
}
