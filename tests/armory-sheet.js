// Local-only first-person contact sheet. No room, downloads or visible browser.
// CHROME=/path/to/chrome node tests/armory-sheet.js
// Set CHRONICLES=1 to preview the six expansion weapons in proof/arms.
// Set FFMPEG to a local ffmpeg with libvpx for a deterministic silent pose reel.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const extra=process.env.CHRONICLES==='1'
const dir=extra?'proof/arms':'proof/weapon-art'
mkdirSync(dir,{recursive:true})
const code=await build({stdin:{
  contents:`import * as T from 'three'
    import {createArms} from './src/armory/first-person.js'
    import {Effects} from './src/fx.js'
    import {guns} from './shared/weapons.js'
    import {finishTextures} from './src/textures.js'
    window.rig={T,createArms,guns,finishTextures,Effects}`,
  resolveDir:process.cwd()},bundle:true,format:'iife',write:false})
const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
  args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:1215}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(!file)return route.fulfill({contentType:'text/html',body:'<style>body{margin:0}canvas{width:100%}</style><canvas></canvas><script src="app.js"></script>'})
    if(file==='app.js')return route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text})
    if(/^metal(-start)?\.webp$/.test(file))return route.fulfill({contentType:'image/webp',body:readFileSync('media/'+file)})
    return route.fulfill({status:204})
  })
  await page.goto('http://127.0.0.1/',{waitUntil:'domcontentloaded'})
  await page.evaluate(async extra=>{
    const group=extra?[12,13,14,15,16,17]:[1,3,5,6,9,11]
    const {T,createArms,guns,finishTextures}=window.rig
    const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,preserveDrawingBuffer:true})
    const w=720,h=405
    renderer.setSize(2*w,3*h,false)
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,w/h,.01,8)
    const key=new T.DirectionalLight(0xffedcf,2.25),rim=new T.DirectionalLight(0xb0eaff,1.2)
    key.position.set(-3,4,1);rim.position.set(2,1,-3)
    const hands=createArms()
    scene.add(hands.root,key,rim,new T.HemisphereLight(0xf2fbff,0xffbe88,1.6))
    await finishTextures()
    renderer.setScissorTest(true)
    const fx=new window.rig.Effects(new T.Scene(),scene)
    window.show=(ads,reload,tick,alt=false)=>{
      for(const [i,catalog] of group.entries()){
        const gun=guns[catalog]
        const pose={catalog,alt,hero:0,gun:gun.model,aspect:w/h,fire:0,ads,reload,wind:(catalog===3||catalog===14)&&!tick?.82:0,ammo:gun.mag,capacity:gun.mag,color:gun.color}
        fx.clear();hands.reset()
        hands.update(pose,1/60,0)
        pose.fire=alt&&catalog===17?2:1
        if(tick)fx.fire(catalog)
        for(let j=0;j<tick;j++){
          hands.update(pose,1/60,j/60)
          fx.muzzle(1/60,hands.muzzle,ads)
        }
        const x=i%2*w,y=(2-Math.floor(i/2))*h
        renderer.setClearColor(i%2===0?0x344051:0x394858)
        renderer.setViewport(x,y,w,h)
        renderer.setScissor(x,y,w,h)
        renderer.render(scene,cam)
      }
    }
    window.prepareReel=()=>{
      const w=960,h=540
      renderer.setScissorTest(false)
      renderer.setSize(w,h,false)
      renderer.setViewport(0,0,w,h)
      renderer.setClearColor(0x192433)
      const layer=document.createElement('canvas')
      layer.width=w;layer.height=h
      const ctx=layer.getContext('2d')
      const clamp=t=>Math.max(0,Math.min(1,t))
      let pose
      window.frame=frame=>{
        const index=Math.floor(frame/108),tick=frame%108,catalog=group[index],g=guns[catalog]
        if(!tick){
          fx.clear();hands.reset()
          pose={gun:g.model,catalog,hero:index%3,fire:0,aspect:w/h,recoil:g.recoil,capacity:g.mag,ammo:catalog===11?4:g.mag,color:g.color}
        }
        const shots=catalog===3||catalog===14?[45]:catalog===17?[10,13,16,19,22,25,28,31,34,37,40,43]:catalog===12?[10,14,18,22,26,30,34,38,42]:catalog===6?[11,21,31,41]:catalog===11?[12,27]:[11,42]
        if(shots.includes(tick)){
          fx.fire(catalog);pose.fire++;pose.ammo--
        }
        pose.ads=clamp((tick-24)/9)*clamp((56-tick)/8)
        pose.wind=(catalog===3||catalog===14)&&tick<45?clamp((tick-26)/14):0
        const progress=clamp((tick-58)/(24*g.reload))
        if(catalog===1){
          const shells=Math.max(0,tick-58)/(24*g.reload*1.2/g.mag)
          pose.reload=shells<2?shells%1:0
          if(tick>58)pose.ammo=g.mag-2+Math.min(2,Math.floor(shells))
        }else{
          pose.reload=progress===1?0:progress
          if(progress===1)pose.ammo=g.mag
        }
        const time=tick/24
        hands.update(pose,1/24,time)
        fx.muzzle(1/24,hands.muzzle,pose.ads)
        renderer.render(scene,cam)
        ctx.drawImage(renderer.domElement,0,0)
        ctx.fillStyle=g.color
        ctx.fillRect(40,44,24,3)
        ctx.font='bold 13px monospace'
        ctx.fillText('AURIC RIFT   /   ARMORY    0'+(index+1)+'  –  06',76,50)
        ctx.fillStyle='#f5f5f2'
        ctx.font='bold 33px sans-serif'
        ctx.fillText(g.name,40,102)
        ctx.font='18px sans-serif'
        ctx.fillStyle=g.color
        ctx.fillText(g.type,40,137)
        ctx.fillStyle='#b4c1cf'
        ctx.font='14px sans-serif'
        ctx.fillText('第一人称模型演示   /   固定输入',40,498)
        ctx.fillStyle=g.color
        ctx.fillRect(0,h-4,w*tick/107,4)
        return layer.toDataURL('image/jpeg',.94).split(',')[1]
      }
    }
  },extra)
  for(const [name,pose] of [['ready',[0,0,0]],['ads',[1,0,0]],['fire',[0,0,5]],['special',[0,0,8,true]],['reload',[0,.38,0]]]){
    await page.evaluate(p=>window.show(...p),pose)
    await page.screenshot({path:dir+'/'+name+'.jpg',quality:95})
  }
  if(process.env.FFMPEG){
    await page.evaluate(()=>window.prepareReel())
    const encoder=spawn(process.env.FFMPEG,['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','pipe:0',
      '-pix_fmt','yuv420p','-c:v','libvpx','-deadline','realtime','-cpu-used','5','-b:v','2200k','-threads','3',dir+'/armory.webm'],
      {stdio:['pipe','ignore','inherit']})
    const exit=once(encoder,'close')
    try{
      for(let j=0;j<648;j++){
        const jpeg=await page.evaluate(i=>window.frame(i),j)
        if(!encoder.stdin.write(Buffer.from(jpeg,'base64')))await once(encoder.stdin,'drain')
      }
    }finally{encoder.stdin.end()}
    assert.equal((await exit)[0],0)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
