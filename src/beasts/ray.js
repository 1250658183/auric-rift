import {Forge,sides,TAU,iris,black,steel,bronze,gold,pale,bone,crimson,glyph,fire,sun,coal} from './forge.js'

const {cos,sin,PI}=Math
// The leading edge is a series of stiff articulated rays. The fabric between
// two ribs blends to the adjoining joint as the wing flexes in a travelling wave.
function sail(f,s){
  const n=5,step=.425
  const name=j=>'spar'+s+':'+j
  for(let j=0;j<n;j++){
    f.bone(name(j),j?name(j-1):'thorax',j?[s*step,0,0]:[s*.345,.05,.025])
  }
  const outline=(j,u,v,h=0)=>{
    const t=(j+u)/n,chord=.015+1.46*(1-t**1.48)
    const z=-.51+.13*sin(t*PI)+.72*t*t+v*chord
    const y=.084*sin(v*PI)+.11*(1-v)-.18*v+.25*t*t+h
    return [s*step*u,y,z]
  }
  for(let j=0;j<n;j++){
    f.on(name(j))
    const point=(u,v,h=0)=>{
      const p=outline(j,u,v,h)
      if(j<n-1){p[3]=1;p[4]=[name(j+1),u]}
      return p
    }
    const edge=(m,a,b,h)=>f.grid(m,6,7,(u,v)=>point(u,a+v*(b-a),h))
    edge(j%2?steel:black,0,1,0)
    edge(j%2?crimson:glyph,.11,.89,.009)
    edge(fire,.8,.832,-.009)
    edge(gold,.06,.12,.017)
    edge(pale,.957,1,-.018)
    const pivot=outline(j,0,0)
    f.orb(bronze,pivot,.081,9,5)
    f.orb(fire,[pivot[0],pivot[1],pivot[2]-.037],.051,9,5)
    f.path(gold,[outline(j,0,0),outline(j,.46,0),outline(j,1,0)],.046,8)
    f.path(pale,[outline(j,0,0),outline(j,0,.38),outline(j,0,.79),[...outline(j,0,1.12),.002]],.027,6)
    f.grid(j%2?bone:gold,6,6,(u,v)=>point(u,.124+v*.54*(1-u),.022))
    f.grid(coal,6,2,(u,v)=>point(u,.752-.37*u+.04*v,-.019))
    // Each floating knife is visibly pulled back by the bow before release.
    f.bone('dart'+s+':'+j,name(j),outline(j,.32,0,-.023))
    const L=.355+.38*sin((j+.5)*PI/n)
    f.plate(j%2?gold:bone,[[s*-.099,0,.091],[s*.012,.136,-.191],[s*.175,.056,-L],
      [s*.177,-.029,-.227],[s*.11,-.094,-.013]],[0,.076,-.015],bronze,.13)
    f.path(sun,[[0,-.017,.036],[s*.082,-.041,-.193],[s*.175,.026,-L,.003]],.019)
  }
}

export function rayForm(){
  const f=new Forge()
  f.bone('thorax','base',[0,.64,0])
  f.shell(black,[[-.491,.278,.281],[-.29,.61,.393],[.22,.646,.386],[.623,.452,.309],
    [1.06,.173,.148],[1.36,.025,.016]],18,.86,'z')
  for(let j=0;j<7;j++){
    const z=-.174+j*.177,r=.562-j*.063
    f.shell(j%2?glyph:crimson,[[z,r,.716*r],[z+.082,r+.035,.75*r],[z+.184,r*.84,.66*r]],16,.82,'z')
    for(const s of sides)f.path(gold,[[s*r*.875,0,z],[s*r*.59,.56*r,z+.124],
      [0,r*.76,z+.17]],.022,6)
  }
  for(const s of sides){
    sail(f,s)
    f.bone('horn'+s,'thorax',[s*.31,.06,-.32])
    f.path(black,[[0,0,.093,.135],[s*.253,.12,-.249,.105],[s*.287,.25,-.58,.071],[s*.208,.311,-.921,.002]],.12,9)
    f.path(gold,[[0,.09,.083],[s*.219,.211,-.212],[s*.262,.318,-.573],[s*.208,.311,-.921,.003]],.043,8)
    f.path(fire,[[s*.031,-.062,-.071],[s*.235,.028,-.273],[s*.283,.218,-.596,.003]],.024)
    f.bone('keel'+s,'thorax',[s*.217,-.083,.17])
    f.plate(bone,[[0,0,0],[s*.47,-.22,.217],[s*.52,-.592,.833],[s*.214,-.542,.552],
      [s*.048,-.42,.3]],[s*.08,-.017,0],gold,.13)
    f.path(fire,[[0,0,0],[s*.204,-.351,.319],[s*.52,-.592,.833,.004]],.024)
  }
  for(let j=0;j<7;j++){
    const r=.131-.015*j
    f.bone('spine'+j,j?'spine'+(j-1):'thorax',[0,0,j?.27:.961])
    f.rod(black,[0,0,0],[0,0,.295],r,r*.69,9)
    f.ring(gold,[0,0,.083],r,.021,'z',12)
    f.orb(fire,[0,0,.279],r*.76,8,5)
    if(j===6){
      f.rod(pale,[0,0,.29],[0,0,.77],.079,.001,8)
      for(const s of sides)f.plate(crimson,[[0,0,0],[s*.297,.076,.52],[0,.059,.372]],
        [0,.042,.005],pale,.18)
    }
  }
  f.bone('turret','base',[0,.63,-.63])
  f.shell(bronze,[[.14,.21,.23],[.235,.376,.376],[.44,.421,.42],[.623,.272,.283]],18,.8,'z')
  f.ring(gold,[0,0,.414],.418,.055,'z',24)
  f.bone('focus','turret')
  iris(f,[0,0,.247],.247,12,true)
  f.bone('dial','turret')
  for(let i=0;i<8;i++){
    const a=i*TAU/8
    const point=(r,k,z)=>[r*cos(a+k),r*sin(a+k),z]
    f.plate(i%2?gold:bone,[point(.29,-.23,.146),point(.412,-.32,.228),point(.536,0,.281),
      point(.412,.32,.228),point(.29,.23,.146)],[0,0,-.072],bronze,.12)
    f.orb(fire,point(.419,0,.161),.044,8,5)
  }
  return f.finish('ray',4.22,1.22)
}
