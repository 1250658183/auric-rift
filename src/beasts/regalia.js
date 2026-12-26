// New ceremonial armour is forged directly into the moving bones. The
// principal lens stays exposed, with its shootable centre shared by the sim.
import {sides,black,steel,gold,pale,bone,jade,azur,crimson,fire,sun,bronze,TAU} from './forge.js'
const ice={...azur,color:[.033,.83,.96],surface:[.22,.47,.12,1.23]}
function sunwheel(f,x,y,z,r,heat,n=12){
  f.ring(black,[x,y,z],r,r*.054,'z',44)
  f.ring(gold,[x,y,z-.018],r*.99,r*.032,'z',44)
  f.ring(heat,[x,y,z],r*.886,r*.014,'z',44)
  for(let i=0;i<n;i++){
    const a=i/n*TAU
    const pos=(l,k=0)=>[x+r*l*Math.cos(a+k),y+r*l*Math.sin(a+k),z]
    f.plate(gold,[pos(.91),pos(1.05,.11),pos(i%3?1.24:1.42),pos(1.037,-.11)],[0,0,-.034],pale)
    f.orb(heat,pos(1.063),r*.044,8,4)
  }
}
export function jackalCrown(f){
  f.on('head')
  for(const k of sides){
    const horn=[[.165*k,.076,.071,.084],[.321*k,.153,.04,.082],[.464*k,.32,.087,.067],[.466*k,.491,.153,.044],[.346*k,.68,.06,.002]]
    f.path(gold,horn,.071,10)
    f.path(fire,horn.map(([x,y,z,r])=>[x,y,z-r*.94,r*.216]),.022)
    f.rod(bone,[k*.171,-.137,-.25],[k*.181,-.47,-.38],.046,.002)
    // Overlapping bronze mane, tipped with ember facets.
    for(let j=0;j<7;j++){
      const a=j*.437-.99
      const pt=(r,da,d)=>[k*r*Math.cos(a+da),r*Math.sin(a+da),d]
      f.plate(j%2?crimson:black,[pt(.155,-.26,.124),pt(.318,-.23,.104),pt(.55+.12*Math.sin(j),0,.255),pt(.369,.16,.083),pt(.155,.25,.12)],
        [k*.026,0,-.07],gold,.09)
      f.rod(j%2?sun:fire,pt(.268,-.155,.049),pt(.491,0,.149),.017,.003)
    }
  }
  f.on('back')
  sunwheel(f,0,.351,.077,.53,sun,15)
  for(const k of sides)for(let i=0;i<3;i++){
    f.path(black,[[k*.228,.051,.143*i,.101],[k*.449,.31,.141*i,.074],[k*(.58-i*.071),.55,.247+.152*i,.002]],.056)
    f.rod(fire,[k*.362,.209,.142*i-.041],[k*.511,.413,.114+.15*i],.023,.004)
  }
}
export function seaCrown(f){
  f.on('thorax')
  sunwheel(f,0,.39,.22,.77,ice,20)
  for(const k of sides){
    f.on('shell'+k)
    for(let i=0;i<6;i++){
      const a=i*.28-.44
      const pt=(l,t,j)=>[k*(.12+Math.cos(a+t)*l),.04+Math.sin(a+t)*l,j+.13*i]
      const n=1.47-i*.095
      f.plate(i%2?jade:azur,[pt(.16,-.29,-.083),pt(.77,-.18,-.125),pt(n,0,-.06),pt(n*.71,.134,.021),pt(.24,.17,.056)],[k*.025,.095,-.035],pale,.09)
      f.rod(ice,pt(.325,-.24,-.104),pt(n,0,-.08),.028,.008)
      f.path(bone,[pt(.238,.079,-.141),pt(n*.71,.113,-.035),[...pt(n,0,-.078),.001]],.023,6)
    }
    f.on('turret')
    f.path(gold,[[k*.3,0,.16,.082],[k*.46,-.12,.02,.078],[k*.547,-.371,-.004,.043],[k*.361,-.65,-.125,.002]],.048)
    for(let i=0;i<3;i++)f.orb(ice,[k*.465,-.102-.083*i,-.04],.05-i*.006,8,4)
  }
}
export function furnaceCrown(f){
  f.on('head')
  for(let i=-3;i<=3;i++){
    const x=.077*i,y=.475-Math.abs(i)*.048
    f.plate(black,[[x-.065,.039,.022],[x-.052,.167,.031],[x*1.44,y,.119],[x+.052,.168,.031],[x+.065,.041,.022]],[0,.016,-.073],gold)
    f.rod(fire,[x,.129,-.051],[x*1.36,y-.064,.04],.018,.003)
  }
  f.on('chest')
  for(const k of sides){
    f.path(bronze,[[k*.132,.084,0,.122],[k*.414,.223,.061,.201],[k*.598,.313,.117,.049]],.109)
    for(let i=0;i<4;i++){
      const x=k*(.29+i*.064)
      f.plate(i%2?black:crimson,[[x,.439-.027*i,.067],[x+k*.178,.31-i*.05,-.134],[x+k*.169,.101-i*.068,-.143],[x,.085-.051*i,.063]],[k*.047,0,-.045],gold)
      f.path(fire,[[x,.411-.027*i,.038],[x+k*.185,.304-i*.05,-.18],[x+k*.181,.198-i*.068,-.179,.003]],.014)
    }
  }
  f.on('shield')
  sunwheel(f,0,0,.034,.441,fire,12)
  for(const k of sides)f.rod(steel,[k*.216,0,0],[k*.393,-.244,-.079],.078,.016)
}
