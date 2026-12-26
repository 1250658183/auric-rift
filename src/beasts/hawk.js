import {shoulder,wrist as wingJoint,tip} from '../../shared/flightpose.js'
import {Forge,sides,iris,black,steel,bronze,gold,pale,bone,jade,azur,glyph,crimson,silk,fire,sun} from './forge.js'

const {PI,sin,cos}=Math
// Primary feathers overlap at the quill, open at the tips and taper with a
// slightly asymmetric vane. The ridge is visible from above and underneath.
function plume(f,s,length,chord,taper,dip,fill,accent,shaft=true){
  const at=(u,v,y=0)=>{
    const span=Math.pow(Math.max(0,sin(PI*(u*.94+.06))),.64)
    const curl=dip*u*u+.042*sin(PI*u)
    return [s*(u*length-.046*v*v*span),curl+(.027*(1-v*v)+y)*span,
      u*taper+.054*u*u+v*chord*span, .77+.21*u+.14*(1-v*v)]
  }
  f.grid(fill,10,5,(u,v)=>at(u,v*2-1),s>0)
  for(const face of [-1,1]){
    f.grid(accent,3,2,(u,v)=>at(.57+.18*u+(v-.5)**2*.27,v*2-1,.009*face),s*face>0)
    f.grid(gold,3,1,(u,v)=>at(.29+.56*u,(.82+.18*v),face*.008),s*face>0)
  }
  if(shaft)f.path(pale,[0,.28,.64,1].map(u=>[...at(u,0,.008).slice(0,3),.018-.016*u]),.01,5)
}
function wing(f,s){
  const elbow='elbow'+s,wrist='wrist'+s
  f.bone(elbow,'thorax',shoulder(s))
  f.orb(glyph,[s*.076,0,0],[.294,.189,.251])
  f.rod(black,[0,0,0],[s*.72,.06,.11],.159,.117)
  f.rod(gold,[0,.045,-.152],[s*.739,.081,-.056],.064,.042)
  for(let i=0;i<6;i++){
    f.bone('covert'+s+':'+i,elbow,[s*(.057+i*.117),.071+.012*i,.012+.014*i])
    plume(f,s,.59+.036*i,.151,0,-.083,i%2?jade:azur,gold,false)
  }
  f.bone(wrist,elbow,wingJoint(s))
  f.orb(black,[0,0,0],[.136,.141,.156])
  f.rod(bronze,[0,0,0],tip(s),.121,.075)
  f.rod(pale,[0,.067,-.11],[s*.78,.127,-.292],.057,.006)
  f.ring(gold,[0,0,-.107],.102,.03,'z',12,5)
  f.orb(fire,[0,0,-.13],[.067,.067,.057])
  for(let i=0;i<8;i++){
    const u=i/7
    f.bone('primary'+s+':'+i,wrist,[s*(.67-.601*u),.052-.09*u,-.187+.335*u])
    const n=i<2?bone:i<5?crimson:jade
    plume(f,s,1.12-.30*u,.145+.032*u,.11+.061*u,-.255+.118*u,n,i<2?crimson:i<5?fire:pale)
  }
  f.on(wrist)
  f.plate(silk,[[0,0,-.146],[s*.453,.12,-.282],[s*.662,.16,-.196],[s*.705,.09,.185],[s*.245,.05,.285]], [0,.03,0],pale)
}
function talons(f,s){
  f.bone('leg'+s,'thorax',[s*.239,-.126,.01])
  f.rod(bronze,[0,0,0],[s*.04,-.19,.145],.079,.061)
  f.orb(gold,[s*.04,-.204,.141],[.084,.074,.068])
  f.rod(black,[s*.04,-.203,.144],[s*.051,-.361,-.064],.056,.046)
  f.rod(pale,[s*.05,-.32,-.012],[s*.051,-.357,-.059],.072,.062)
  f.bone('claw'+s,'leg'+s,[s*.05,-.362,-.064])
  for(const j of [-1,0,1]){
    const x=j*.084,z=-.129+.033*Math.abs(j)
    f.path(gold,[[0,0,0,.039],[x,-.036,z,.035],[x*1.2,-.085,z*1.2,.024]],.03,6)
    f.path(black,[[x*1.2,-.073,z*1.2,.03],[x*1.18,-.114,z*1.15,.017],[x,-.15,z*.89,.003]])
  }
  f.path(pale,[[0,.026,.018,.037],[0,-.006,.095,.023],[0,-.054,.129,.014],[0,-.103,.103,.002]])
}
function head(f){
  f.bone('head','base',[0,.93,-.583])
  f.orb(black,[0,.037,.077],[.303,.294,.349],15,8)
  f.orb(bone,[0,.12,.069],[.307,.235,.325],15,8)
  f.path(bronze,[[0,.056,-.159,.147],[0,-.016,-.382,.122],[0,-.138,-.491,.075],[0,-.249,-.452,.007]],.11,8)
  f.path(pale,[[0,.093,-.194,.116],[0,.022,-.406,.087],[0,-.065,-.48,.057],[0,-.137,-.511,.022]])
  f.bone('beak','head',[0,-.068,-.174])
  f.path(gold,[[0,0,.02,.09],[0,-.068,-.115,.081],[0,-.071,-.258,.029]],.09,7)
  f.on('head')
  for(const s of sides){
    f.orb(crimson,[s*.203,.078,-.137],[.131,.132,.147])
    f.orb(black,[s*.213,.079,-.196],[.105,.085,.119])
    f.orb(sun,[s*.233,.071,-.23],[.066,.048,.085])
    f.orb(black,[s*.242,.075,-.305],[.019,.044,.021])
    f.plate(jade,[[s*.079,.103,-.288],[s*.224,.173,-.31],[s*.39,.245,-.086],[s*.371,.221,.2],[s*.205,.167,.03]],[s*.039,.035,-.07],gold)
    f.path(gold,[[s*.083,.13,-.284,.033],[s*.23,.171,-.323,.043],[s*.331,.205,-.155,.043],[s*.418,.288,.133,.024],[s*.474,.32,.28,.004]])
    f.plate(bone,[[s*.17,-.067,-.26],[s*.31,.036,-.158],[s*.372,-.01,.167],[s*.406,-.166,.347],[s*.181,-.178,-.01]],[s*.047,-.012,-.01],pale)
    f.path(crimson,[[s*.153,.193,-.102,.064],[s*.24,.267,.103,.091],[s*.211,.26,.454,.05],[s*.131,.152,.712,.004]])
  }
  f.plate(crimson,[[0,.228,-.321],[-.125,.326,-.026],[0,.475,.287],[.125,.326,-.026]],[0,.036,-.016],gold)
  // The jewel in the brow is the shootable anchor, including during a bank.
  f.bone('focus','head',[0,.219,-.325])
  iris(f,[0,0,.147],.147,8,true)
}
export function hawkForm(){
  const f=new Forge()
  f.bone('thorax','base',[0,.694,0])
  f.shell(black,[[-.603,.086,.09],[-.442,.312,.345],[-.08,.47,.43],[.22,.422,.39],[.49,.318,.28],[.75,.14,.159],[.86,.017,.019]],15,.92,'z')
  for(const s of sides){
    f.plate(jade,[[s*.103,.383,-.306],[s*.307,.265,-.453],[s*.495,-.05,-.18],[s*.419,.043,.371],[s*.125,.275,.54]],[s*.094,.045,-.031],gold)
    for(let j=0;j<5;j++){
      const z=-.44+.173*j,h=.24+.139*sin(j*.69),w=.34+.106*sin(j*.91)
      f.plate(j%2?bronze:pale,[[s*.05,-h,z-.127],[s*(w-.022),-.212,z-.096],[s*w,-.13,z+.029],
        [s*w*.53,-h,z+.176],[0,-h-.054,z+.093]],[s*.017,-.061,.012],j%2?gold:bronze)
    }
  }
  f.ring(gold,[0,0,-.323],.388,.042,'z',20)
  // Shingled gorget over the dark breast. The only luminous disc is above
  // the beak, so a player looking upward can read the weak point.
  for(const s of sides){
    for(let i=0;i<3;i++){
      const y=-.33+.126*i,z=-.467-.063*i
      f.plate(i===2?jade:i===1?crimson:bronze,[[0,y,z],[s*.221,y+.051,z+.036],
        [s*(.267+.033*i),y+.214,z+.097],[s*.134,y+.159,z-.064],[0,y+.116,z-.039]],
        [s*.02,-.03,-.039],i===1?pale:gold)
    }
    f.rod(pale,[s*.009,-.205,-.559],[s*.276,-.044,-.512],.014,.026)
  }
  f.plate(glyph,[[0,.131,-.603],[.096,-.021,-.645],[0,-.151,-.658],[-.096,-.021,-.645]],[0,0,-.05],gold)
  for(const s of sides){wing(f,s);talons(f,s)}
  for(let i=-3;i<=3;i++){
    f.bone('tail'+i,'thorax',[i*.053,.037-.021*Math.abs(i),.534])
    plume(f,1,1.223-.156*Math.abs(i),.133,0,-.128,i===0?bone:Math.abs(i)%2?crimson:jade,i===0?fire:gold)
  }
  head(f)
  return f.finish('hawk',3.6,1.42)
}
