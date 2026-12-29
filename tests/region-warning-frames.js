// Staged windups with server-produced attack anchors and the real renderer.
// All requests resolve in-memory. No external service or server required.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {regionalWind,openTide} from '../server/regional.js'
import {enemyRoles} from '../shared/enemy-roles.js'
import {angle,moves} from '../shared/rules.js'

const roles=['sapper','conch','smith','oracle']
function stage(role,near=false){
  const zone=roles.indexOf(role),room=new Run('DEMO',true,125)
  const p=room.join('旅者',0)
  room.start();room.zone=room.act=zone
  room.enemies=[];room.danger=[];room.drops=[]
  const {x,y,z}=room.map.points[4]
  Object.assign(p,{x:x+.4,y,z:z+.6,inv:0})
  const m=room.spawn(role,false,{x:x+[-1.6,0,-6,-2][zone],z:z+[-2.8,0,-1,-3.1][zone]})
  const action=enemyRoles[role].action
  Object.assign(m,{phase:'wind',progress:.6,action,yaw:angle(m,p),victim:p.id,duration:moves[action].wind})
  if(role==='conch'){
    for(const [kind,dx,dz] of [['guard',3,1],['hound',-3,2]]){
      const ally=room.spawn(kind,false,{x:x+dx,z:z+dz})
      Object.assign(ally,{phase:'move',progress:.4,yaw:angle(ally,p)})
    }
    openTide(room,m)
  }else regionalWind(room,m,p)
  assert.equal(room.danger.length,role==='smith'?3:1)
  for(const mark of room.danger)mark.life-=room.danger[0].span*.63
  // Elevated observation view after the lock, independent of the victim.
  const d=[6.2,11.8,9,6.8][zone],height=[2.7,4.35,3.8,2.4][zone]
  if(near)Object.assign(p,{x:x+.48,y,z:z+(role==='conch'?5.2:1.05),yaw:role==='smith'?-1.15:0,pitch:-.16})
  else Object.assign(p,{x,y:y+height,z:z+d,yaw:0,pitch:-Math.atan2(height+1,d)})
  return room.snapshot()
}

const code=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {Renderer,warm} from './src/renderer.js'
  import {finishTextures} from './src/textures.js'
  window.Renderer=Renderer
  window.ready=warm().then(finishTextures)`},bundle:true,write:false,target:'es2022'})
const out='proof/warnings'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
  args:['--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1120,height:630}})
  const errors=[]
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  page.on('console',message=>{if(message.type()==='error'){errors.push(message.text());console.error(message.text())}})
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas><canvas></canvas><script src="/stage.js"></script>'})
    if(path==='/stage.js')return route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text})
    if(/^\/(sky|metal|stone)(-start)?\.webp$/.test(path))return route.fulfill({path:'media'+path,contentType:'image/webp'})
    return route.abort()
  })
  await page.goto('http://127.0.0.1/')
  await page.evaluate(async()=>{
    await window.ready
    window.view=new window.Renderer(...document.querySelectorAll('canvas'),{quality:'high',fov:68,shake:0})
  })
  for(const role of roles)for(const near of [false,true]){
    const {gl,calls,image}=await page.evaluate(s=>{
      const view=window.view
      view.reset(s.zone)
      for(let i=0;i<3;i++)view.frame(s,s.players[0],1/60,1.5+i/60)
      const canvas=document.createElement('canvas')
      canvas.width=innerWidth;canvas.height=innerHeight
      const draw=canvas.getContext('2d')
      for(const c of document.querySelectorAll('canvas'))draw.drawImage(c,0,0,canvas.width,canvas.height)
      return {gl:view.renderer.getContext().getError(),calls:view.regional.floors.filter(f=>f.visible).length+
        Number(view.regional.batch.mesh.visible),image:canvas.toDataURL('image/png').split(',')[1]}
    },stage(role,near))
    assert.equal(gl,0);assert.deepEqual(errors,[])
    assert.equal(calls,role==='smith'?4:2)
    await writeFile(out+'/'+role+(near?'-near':'')+'.png',Buffer.from(image,'base64'))
    console.log(role,{near,calls,gl})
  }
}finally{await browser.close()}
