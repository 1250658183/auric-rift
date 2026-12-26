import * as T from 'three'
import {Masonry,TAU,at,dice,bronze,gold,amber,celadon,bone,black,sandstone,ribbon} from './craft.js'

// The divided crown sits behind the northern gate. Each segment is a separate
// length of masonry and has a broken end, a patterned facing and a thin hot core.
export function astrolabe(root,index,map,{skin,globals}) {
  const pose=[
    // X, Y, distance beyond gate, radius, rotation about X and Y
    [2.9,23.8,24,16.9,-.28,-.28],
    [-6.8,23.9,27,16.7,.27,.35],
    [-4.4,21.8,28,15.7,-.16,.42],
    [0,25.8,27,17.2,.01,0]
  ][index]
  const [x,y,d,r,rx,ry]=pose
  const mount=new T.Group()
  // Sunlit brass rides above the dust layer. Keep the crown detailed even
  // through the backlight, while allowing its rubble to fade into the city.
  const crownSkin=skin.clone()
  crownSkin.fog=false
  crownSkin.onBeforeCompile=skin.onBeforeCompile
  mount.name='The celestial crown'
  mount.scale.setScalar(1.55)
  mount.position.set(x,y*1.46+map.points[4].y,-map.d-d)
  mount.rotation.set(rx,ry,0,'YXZ')
  const random=dice(4517+index)
  const outer=new Masonry(),inner=new Masonry(),debris=new Masonry()
  const metal=[[4,0x62acae,1.44],ribbon,black,bronze][index]
  const fire=index===1?celadon:amber
  const tooth=(b,a,base,length,width,height,style,taper=0)=>{
    const z=height
    const points=[
      at(0,0,z,base,a-width),
      at(0,0,z,base+length,a-width*taper),
      at(0,0,z,base+length,a+width*taper),
      at(0,0,z,base,a+width)
    ]
    if(taper===0)points.splice(2,1)
    b.relief(style,points,[0,0,height*1.68],at(0,0,z+.38,base+length*.47,a))
  }
  const n=[21,16,22,26][index],turn=TAU/n
  const broken=[[1,2,8,13,17],[0,1,2,5,8,9],[2,7,8,14,18],[1,7,11,17,20,25]][index]
  for(let i=0;i<n;i++){
    const a=i*turn+index*.21
    if(broken.includes(i))continue
    const first=a-turn*.474,last=a+turn*.474
    const h=random()*.62-.31,rad=r+random()*.46
    outer.arc(index===0?bronze:metal,0,0,h,rad-1.49,rad+1.57,2.16,first,last,4)
    outer.arc(metal,0,0,h+1.12,rad-.86,rad+.89,.29,first,last,4)
    for(const edge of [-1,1]){
      outer.arc(gold,0,0,h,rad+edge*1.11-.124,rad+edge*1.11+.124,2.47,first,last,4)
      outer.arc(metal,0,0,h,rad+edge*1.56-.12,rad+edge*1.56+.12,1.65,first,last,4)
    }
    outer.arc(fire,0,0,h,rad-1.58,rad-1.31,2.45,first,last,4)
    if(i%3===1||index===2){
      const long=index===2?2.4:i%2?3.8:2.6
      tooth(outer,a,rad+.81,long,.084,h+1.04,index===2?bronze:gold,index===2?.76:.055)
      tooth(outer,a,rad+.86,long*.78,.038,h+1.26,metal,index===2?.7:.05)
    }
    tooth(outer,a,rad-1.13,2.26,.05,h+1.42,gold,.84)
    for(const sign of [-1,1]){
      const da=.069*sign
      outer.strut(gold,at(0,0,h+1.33,rad-.79,a+da),at(0,0,h+1.33,rad+.79,a+da),.087,.063,4)
      outer.strut(gold,at(0,0,h+1.34,rad,a+da*1.51),at(0,0,h+1.37,rad,a+da*1.51),.162,.094,6)
    }
    outer.relief(fire,[
      at(0,0,h+1.94,rad+.63,a),at(0,0,h+1.94,rad,a+.029),
      at(0,0,h+1.94,rad-.63,a),at(0,0,h+1.94,rad,a-.029)
    ],[0,0,.15])
    // The final temple catches filaments that run all the way to the eclipse.
    if(index===3&&i%3===0)tooth(outer,a,r-1.45,-3.7,.026,.52,gold,.12)
  }
  const r2=r-2.84
  for(let j=0;j<6;j++){
    const a=TAU*j/6+.21
    if(index===1&&j===3)continue
    inner.arc(gold,0,0,.35,r2-.21,r2+.21,.56,a,a+.83,9)
    inner.arc(metal,0,0,.28,r2-.86,r2-.26,.64,a+.051,a+.78,8)
    inner.arc(fire,0,0,.37,r2-1.24,r2-1.09,.44,a+.11,a+.69,8)
    for(let i=0;i<8;i++)tooth(inner,a+.094*i+.11,r2-1.38,i%4?-.42:-.99,.009,.5,i%4?gold:fire,.78)
  }
  if(index===2)for(let j=0;j<10;j++){
    const a=j*TAU/10
    inner.strut(bronze,at(0,0,0,2.9,a+.18),at(0,0,0,r2-.53,a),.55,.23)
    inner.strut(amber,at(0,0,.38,2.9,a+.18),at(0,0,.2,r2-.53,a),.073,.031,4)
  }
  if(index===2||index===3){
    const core=index===3?7.8:3.8
    outer.arc(gold,0,0,-.46,core,core+.39,.68,0,TAU,64)
    outer.arc(fire,0,0,-.39,core-.32,core,.69,0,TAU,64)
    // A dark disc punctures the corona, or the forge radiates from a molten core.
    const plate=new T.Mesh(new T.CircleGeometry(core-.16,64),new T.ShaderMaterial({
      uniforms:globals,side:T.DoubleSide,
      vertexShader:`varying vec2 localUv;
        void main(){localUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 localUv;uniform float uTime,uIndex;
        void main(){
          vec2 p=localUv*2.-1.;
          float a=atan(p.y,p.x),t=length(p);
          float ring=sin(a*9.+uTime*.6+12.*t);
          vec3 c;
          if(uIndex==3.){
            c=mix(vec3(.011,.006,.034),vec3(.125,.034,.11),t*t*t);
            c+=vec3(1.7,.41,.059)*pow(t,30.+9.*ring);
          }else{
            c=vec3(2.9,1.25,.23)*(1.-.58*t+.23*ring*t);
          }
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    plate.position.z=-.39
    mount.add(plate)
  }
  for(let j=0;j<89;j++){
    const a=random()*TAU
    const near=j%3===0
    const s=.072+random()**3*(near?.52:1.12)
    const radius=r+(near?-4.1-random()*4.2:1.47+random()*8.1)
    const [x,y,z]=at(0,0,-1+random()*5.1,radius,a)
    debris.profile([sandstone,bone,bronze,metal,gold][j%5],x,y,z,
      [[-s,.083*s,.19*s,.24*s],[0,s,s*.79],[s*1.18,.47*s,.41*s,-.57*s]],5,a)
  }
  const shell=outer.mesh(crownSkin,'Broken sun')
  const rotor=inner.mesh(crownSkin,'Roving calendar')
  const stones=debris.mesh(skin,'Orbiting fragments')
  mount.add(shell,rotor,stones)
  root.add(mount)
  return t=>{
    mount.position.y=y+.38*Math.sin(t*.32)
    shell.rotation.z=.023*Math.sin(t*.22)-t*.004
    rotor.rotation.z=t*(index===2?.137:.061)
    rotor.rotation.x=.26*Math.cos(t*.3)
    stones.rotation.z=-t*.02
    stones.position.y=.77*Math.sin(t*.68)
  }
}
