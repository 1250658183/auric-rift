import {tideHorizon} from './scenery/tide-palace.js'
import {foundryHorizon} from './scenery/foundry.js'
import {detachRotors} from './scenery/machinery.js'
import {landmark} from './scenery/landmarks.js'
import * as T from 'three'
import {maps,ground} from '../shared/maps.js'
import {warmWorldAssets,workshop} from './scenery/materials.js'
import {courtyard} from './scenery/courtyard.js'
import {astrolabe} from './scenery/astrolabe.js'
import {Masonry,dice} from './scenery/craft.js'
import {skyline} from './scenery/skyline.js'
import {greenery} from './scenery/oasis.js'
import {atmosphere} from './scenery/air.js'
import {landmarks} from './scenery/wonders.js'
import {cover,northernGate} from './scenery/temple.js'
import {districts} from './scenery/districts.js'
import {crossing} from './scenery/crossing.js'
import {launchPads} from './scenery/launch.js'
import {riftAtmosphere} from './rift-atmosphere.js'

export {warmWorldAssets}

export function createWorld(index,high=true){
  if(!Number.isInteger(index)||!maps[index])throw new RangeError('Unknown court')
  warmWorldAssets()
  const map=maps[index]
  const root=new T.Group()
  root.name=map.name
  const context=workshop(index,root,high)
  const {sky,light,fog,sunDir,time,quality}=context
  const field=courtyard(root,map,context)
  const rotations=astrolabe(root,index,map,context)
  const align=(batch,start=0)=>{
    const p=batch.coords
    for(let k=start;k<p.length;k+=3)p[k+1]+=ground(map,p[k],p[k+2])
  }
  const architecture=new Masonry({packed:true}),far=new Masonry({packed:true})
  skyline(far,architecture,index,map,dice(7217+index))
  align(architecture)
  const horizon=far.coords.length
  const levitate=landmarks(root,far,index,map,context)
  align(far,horizon)
  if(index===1)tideHorizon(far,map)
  if(index===2)foundryHorizon(far,map)
  cover(architecture,index,map)
  districts(architecture,map)
  crossing(architecture,map)
  launchPads(architecture,map)
  const arch=architecture.coords.length
  northernGate(architecture,index,map)
  align(architecture,arch)
  const casting=mesh=>{
    mesh.customDepthMaterial=context.windDepth
    root.add(mesh)
  }
  casting(architecture.mesh(context.skin,'Gate and pillars',true))
  if(far.coords.length)root.add(far.mesh(context.skin,'The outer city'))
  const detail=new T.Group()
  const {shell,fine}=landmark(map)
  const mechanisms=detachRotors(shell,context.skin,root,context.windDepth,true)
  const ornaments=detachRotors(fine,context.skin,detail,context.windDepth,false)
  const name=map.points[1].name
  casting(shell.mesh(context.skin,name+' · architecture',true))
  if(fine.coords.length)detail.add(fine.mesh(context.skin,name+' · ornaments',false,true))
  const greens=new Masonry({packed:true}),fragments=new Masonry({packed:true})
  greenery(greens,fragments,index,map,dice(315+index))
  align(greens);align(fragments)
  if(greens.coords.length)casting(greens.mesh(context.skin,'Date palms and arid gardens',true))
  detail.add(fragments.mesh(context.skin,'Windblown petals and chips',false,true))
  atmosphere(detail,map,index,context)
  const rift=riftAtmosphere(index,root)
  detail.name='Fine atmospheric details'
  root.add(detail)
  function setQuality(full){
    quality.value=+!!full
    light.castShadow=!!full
    detail.visible=!!full
    rift.setQuality(full)
  }
  setQuality(high)
  const sunOffset=light.position.clone()
  root.add(light.target)
  fog.density*=.73
  function update(dt,elapsed,camera,state){
    time.value=Number.isFinite(elapsed)?elapsed:time.value+dt
    sky.position.copy(camera.position)
    light.target.position.copy(camera.position).round()
    light.position.addVectors(sunOffset,light.target.position)
    rotations(time.value)
    mechanisms?.(time.value)
    if(detail.visible)ornaments?.(time.value)
    levitate?.(time.value)
    rift.update(dt,time.value,camera,state)
  }
  function dispose(){
    rift.dispose()
    root.removeFromParent()
    const mats=new Set([context.windDepth]),geoms=new Set()
    root.traverse(item=>{
      if(item.geometry)geoms.add(item.geometry)
      if(item.material)mats.add(item.material)
    })
    for(const geometry of geoms)geometry.dispose()
    for(const material of mats)material.dispose()
    light.shadow.dispose()
    field.dispose()
    root.clear()
  }
  return {root,sky,light,fog,sunDir,update,setQuality,dispose}
}
