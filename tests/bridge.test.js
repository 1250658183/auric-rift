import test from 'node:test'
import assert from 'node:assert/strict'
import {maps,ground} from '../shared/maps.js'
import {line,point,EYE,motor,beasts,DT,dist,free,cap,IDLE} from '../shared/rules.js'
import {Run} from '../server/run.js'
import {stepEnemy} from '../server/ai.js'
import {onBridge,acrossDeck} from '../shared/terrain.js'
import {stepThreats} from '../server/fields.js'
import {Masonry,dice} from '../src/scenery/craft.js'
import {districts} from '../src/scenery/districts.js'
import {greenery} from '../src/scenery/oasis.js'

function room(map){
  const r=new Run('BRIDGE',true,9903)
  const p=r.join('哨兵',0)
  r.start();r.zone=map.index;r.resetScene()
  const {x,y,lo,hi}=map.bridge
  Object.assign(p,{x,y,z:(lo+hi)/2,inv:0})
  return {r,p}
}
for(const m of maps){
  const {x,y,w,lo,hi,bank}=m.bridge,z=(lo+hi)/2
  test(m.name+' clips passing shockwave edges on the deck',()=>{
    const [left,right]=acrossDeck(m.bridge,x-9,z,x+9,z,.26)
    assert.ok(Math.abs(left.x-x+w)<1e-6&&Math.abs(right.x-x-w)<1e-6)
    assert.ok(right.y===y+.26&&left.z===z&&right.z===z)
    assert.equal(acrossDeck(m.bridge,x+4,lo,x+5,hi),undefined)
    const [north,south]=acrossDeck(m.bridge,x,hi+2,x,lo-2)
    assert.equal(north.z,hi);assert.equal(south.z,lo)
  })
  test(m.name+' gives one shared reload per crossing and does not trigger from below',()=>{
    const r=new Run('SPRING',false,356)
    const p=r.join('流沙',0),q=r.join('紫藤',1)
    r.start();r.act=m.index;r.begin()
    for(const member of [p,q])Object.assign(member,{ammo:[2,1,1],dash:1,skill:6,reload:.7})
    Object.assign(p,{x,z,y:ground(m,x,z)})
    r.control(p,IDLE)
    assert.equal(q.skill,6)
    Object.assign(p,{x,z,y})
    r.control(p,IDLE)
    for(const member of [p,q]){
      assert.equal(member.skill+member.dash+member.reload,0)
      assert.deepEqual(member.ammo,[0,1,2].map(j=>cap(member,j)))
    }
    q.skill=4
    r.control(p,IDLE)
    assert.equal(q.skill,4)
    assert.equal(r.events.filter(e=>e.kind==='spring').length,1)
  })
  test(m.name+' keeps the approach and the whole bridge clear at jump height',()=>{
    const batch=new Masonry()
    districts(batch,m)
    greenery(batch,new Masonry(),m.index,m,dice(315+m.index))
    const {coords,uv}=batch
    for(let j=0;j<coords.length;j+=3){
      const u=coords[j],h=coords[j+1],v=coords[j+2],sway=uv[j/3*4+3]
      if(Math.abs(u-x)>w+.53+.49*sway||v<lo-1-.38*sway||v>hi+1+.38*sway)continue
      assert.ok(h<y-.25||h-.11*sway>y+3.73,'blocked at '+[u,h,v].join(','))
    }
  })
  test(m.name+' allows a continuous run onto and across the bridge in both directions',()=>{
    for(const dir of [1,-1]){
      const {p}=room(m)
      p.z=dir===1?lo-2.8:hi+2.8;p.y=ground(m,x,p.z)
      const to=dir===1?hi:lo
      for(let i=0;i<1000&&(p.z-to)*dir<1;i++){
        motor(p,{f:-dir,r:0,dash:i===80||i===259},m)
        if(p.z>=lo&&p.z<=hi)assert.ok(Math.abs(p.y-y)<.001,m.name+' dropped at '+p.z)
      }
      assert.ok((p.z-to)*dir>.95,'blocked at '+p.z)
    }
  })
  test(m.name+' allows a crossing under the bridge, blocks shots through it and lets players drop off',()=>{
    const {p}=room(m)
    const bottom=ground(m,x,z)
    assert.ok(y-bottom>5)
    assert.equal(line(point(p,EYE),{x,y:bottom+EYE,z},m),false)
    for(let t=lo+bank;t<hi-bank;t+=.45)for(let d=-w;d<w;d+=.45)assert.ok(y-ground(m,x+d,t)>5.4)
    p.x=x-w-.58;p.y=ground(m,p.x,z)
    for(let j=0;j<90&&p.x<x+w+.4;j++){
      motor(p,{f:0,r:1,jump:j===10},m)
      assert.ok(p.y+EYE<y-.45)
    }
    assert.ok(p.x>x+w+.3,'underpass at '+p.x)
    Object.assign(p,{x,y,z,vx:0,vz:0,vy:0,air:false})
    for(let i=0;i<80;i++)motor(p,{f:0,r:p.x<x+w+.59?1:0},m)
    assert.ok(!p.air&&Math.abs(p.y-ground(m,p.x,z))<.05)
  })
  test(m.name+' allows enemies to close on a sniper from either bank and from below',()=>{
    for(const kind of ['hound','guard','wing','ray'])for(const side of [-1,0,1]){
      const {p,r}=room(m)
      const z0=side<0?lo-2.73:side?hi+2.73:z
      let x0=x
      if(!free(x0,z0,beasts[kind].r,m))x0+=3
      const e=r.spawn(kind,false,{x:x0,z:z0})
      for(let i=0;i<1700&&e.phase!=='wind';i++){
        r.time+=DT;stepEnemy(e,r)
      }
      const name=kind+' from '+side+' stopped at '+[e.x,e.y,e.z]
      assert.equal(e.phase,'wind',name)
      assert.ok(line(point(e,1),point(p,1),m),name)
      if(kind!=='wing'&&kind!=='ray'){
        assert.ok(onBridge(m,e.x,e.z,e.base,.6),name)
        assert.ok(dist(e,p)<9,name)
      }
    }
  })
  test(m.name+' keeps a rooftop burst from hurting a player below',()=>{
    const {r,p}=room(m)
    r.danger.push({type:'storm',life:.001,r:3.5,x,z,y,dmg:48})
    p.y=ground(m,x,z)
    const sh=p.sh
    stepThreats(r)
    assert.equal(p.sh,sh)
  })
}
