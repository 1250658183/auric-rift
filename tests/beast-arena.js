// Visual regression probe for actual first-person lighting, exposure, telegraphs
// and silhouettes. In-memory build, intercepted browser requests, no game room.
// VIEWS=pack,halo QUALITY=ultra node tests/beast-arena.js
// FOLLOW=1 VIDEO=1 node tests/beast-arena.js
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {beasts,moves,angle,dist,EYE,guns} from '../shared/rules.js'
import {weak} from '../shared/target.js'
import {ground} from '../shared/maps.js'

const output=process.env.OUT||'/tmp/auric-beasts'
mkdirSync(output,{recursive:true})
const scenes={
  pack:[0,-.08,[
    ['guard',.36,4.15],['hound',-1.92,3.36],['wing',3.3,5.86,'wind',.76],
    ['guard',-5.67,8.37],['hound',-1.47,7.63],['wing',.73,12]
  ]],
  leap:[0,.041,[['hound',.04,2.76,'strike',.354],['guard',3,6.83,'wind',.71],
    ['wing',-2.12,4.78,'strike',.48]]],
  court:[1,-.06,[['wing',-1.28,3.38,'strike',.48],['guard',.77,3.15,'wind',.83],
    ['hound',-3.38,6.25,'wind',.31]]],
  forge:[2,0,[['guard',-.647,3.07,'move',.4,'slash',true],['hound',1.76,3.77],
    ['wing',3.14,6.31],['guard',-4.11,7.19]]],
  halo:[3,.194,[['titan',.151,7.72,'wind',.863,'rain'],['guard',-3.11,4.66],['wing',3.84,5.47]]],
  quake:[3,.114,[['titan',0,6.68,'strike',.60,'slam']]],
  fan:[3,.199,[['titan',0,5.87,'strike',.46,'sweep']]],
  swarm:[3,.08,[['titan',.09,11.22,'wind',.631,'sweep'],['hound',-1.53,5.15],['guard',2.1,6.31],
    ['wing',3.37,4.17,'strike',.81],['hound',-4.14,6.96],['hound',4.12,7.04],['guard',-5.1,11.72],
    ['wing',-3.65,4.5],['guard',5.95,8.15],['guard',-6,7.2]]]
}
function snapshot([zone,pitch,units]){
  const room=new Run('RIG',true,597)
  room.join('演示',0);room.start()
  room.zone=room.act=zone
  const [p]=room.players
  p.pitch=pitch;p.z=room.map.d-6;p.y=ground(room.map,p.x,p.z);p.inv=0
  for(const [kind,x,d,phase='move',progress=.65,move,elite=false] of units){
    room.spawn(kind,elite,{x,z:p.z-d})
    const m=room.enemies.at(-1)
    const yaw=angle(m,p),speed=phase==='move'?beasts[kind].speed:0
    const action=move||{hound:'pounce',guard:'slash',wing:'shot',ray:'lance',titan:'slam'}[kind]
    Object.assign(m,{phase,progress,action,yaw,vx:speed*Math.sin(yaw),vz:-speed*Math.cos(yaw),
      side:1,lunge:d-1,victim:p.id,duration:moves[action][phase]||1})
  }
  return room.snapshot()
}

// Let the opening guard approach, dash and swing. Isolate this one actor
// by emptying the remaining wave. Kill it with a real rail shot on recovery.
function pursuit(){
  const room=new Run('RIG',true,2026)
  const p=room.join('演示',2),states=[]
  room.start();room.step(new Map());room.queue=[]
  const e=room.enemies[0]
  assert.equal(e.kind,'guard')
  for(let i=0;room.enemies.length&&i<500;i++){
    const aim=weak(e)
    const fire=e.phase==='recover'&&e.progress>.12
    const yaw=angle(p,aim),pitch=Math.atan2(aim.y-EYE-p.y,dist(p,aim))
    room.step(new Map([[p.id,{f:0,r:0,yaw,pitch,fire,n:i}]]))
    if(room.t%3===0){
      states.push(structuredClone(room.snapshot()))
      room.events=[]
    }
  }
  assert.equal(p.crits,Math.ceil(beasts.guard.hp/Math.round(guns[2].dmg*guns[2].crit)));assert.equal(p.kills,1)
  return states
}

async function follow(page){
  const {stats,contact,video}=await page.evaluate(async ({states,record})=>{
    const view=window.view
    view.reset(0)
    const [game,hud]=document.querySelectorAll('canvas')
    const board=document.createElement('canvas'),w=480,h=270
    board.width=4*w;board.height=4*h
    const tiles=board.getContext('2d')
    const samples={spawn:[.42],move:[.39,.78],wind:[.18,.62,.93],strike:[.08,.19,.36,.52,.68,.91],
      recover:[.04],dead:[.18,.51,.82]}
    const composite=document.createElement('canvas')
    composite.width=innerWidth;composite.height=innerHeight
    const output=composite.getContext('2d')
    const chunks=[],counts={}
    let capture,n=0,last=null,clock=0,recorded=0,speed=0
    const originalAt=view.stream.at.bind(view.stream),originalPush=view.stream.push.bind(view.stream)
    view.stream.at=(_,oldest)=>originalAt(clock*1000/60,oldest)
    view.stream.push=t=>originalPush(t,clock*1000/60)
    for(const state of states){
      view.push(state)
      const [player]=state.players
      for(const e of state.events)view.event(e,player.id)
      for(let i=0;i<3;i++){
        if(record)await new Promise(requestAnimationFrame)
        // Reproduce a 60 Hz client with 20 Hz snapshots independently of
        // the headless Chromium scheduler and the machine running the test.
        view.frame(state,player,1/60,clock/60)
        clock++
        const pose=view.last.mobs[0]
        if(!pose)continue
        const actor=view.actors.get(pose.id),skeleton=actor.root.children[0].skeleton
        if(!last)last=skeleton.bones.map(b=>b.quaternion.clone())
        for(let j=0;j<last.length;j++){
          const q=skeleton.bones[j].quaternion
          if(pose.phase!=='dead')speed=Math.max(speed,q.angleTo(last[j]))
          last[j].copy(q)
        }
        counts[pose.phase]=(counts[pose.phase]||0)+1
        const cues=samples[pose.phase]
        const tile=cues?.length&&pose.progress>=cues[0]
        if(record||tile){
          output.drawImage(game,0,0,innerWidth,innerHeight)
          output.drawImage(hud,0,0,innerWidth,innerHeight)
          if(record&&!capture){
            capture=new MediaRecorder(composite.captureStream(60),{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:8000000})
            capture.ondataavailable=e=>chunks.push(e.data)
            capture.start()
          }
          if(record)recorded++
        }
        if(tile){
          cues.shift()
          const x=n%4*w,y=Math.floor(n/4)*h
          tiles.drawImage(composite,x,y,w,h)
          tiles.fillStyle='#0b1928cc';tiles.fillRect(x+8,y+8,121,22)
          tiles.fillStyle='#faf2dc';tiles.font='13px monospace'
          tiles.fillText(pose.phase+' '+pose.progress.toFixed(2),x+16,y+23)
          n++
        }
      }
    }
    let video
    if(capture){
      await new Promise(resolve=>{capture.onstop=resolve;capture.stop()})
      for(const track of capture.stream.getTracks())track.stop()
      const blob=new Blob(chunks,{type:'video/webm'})
      video=await new Promise(resolve=>{
        const f=new FileReader()
        f.onload=()=>resolve(f.result.split(',')[1])
        f.readAsDataURL(blob)
      })
    }
    return {stats:{frames:clock,recorded,counts,tiles:n,peak:+speed.toFixed(4),gl:view.renderer.getContext().getError()},
      contact:board.toDataURL('image/jpeg',.95).split(',')[1],video}
  },{states:pursuit(),record:process.env.VIDEO==='1'})
  writeFileSync(join(output,'guard-pursuit.jpg'),Buffer.from(contact,'base64'))
  if(video)writeFileSync(join(output,'guard-pursuit.webm'),Buffer.from(video,'base64'))
  console.log('Pursuit',stats)
  assert.equal(stats.gl,0)
  assert.equal(stats.tiles,16)
}

const code=await build({stdin:{resolveDir:process.cwd(),contents:
  "import {Renderer,warm} from './src/renderer.js';window.create=Renderer;window.ready=warm()"},
  bundle:true,write:false,target:'es2022'})
const browser=await chromium.launch({args:['--no-proxy-server',...(process.env.SOFTWARE_GL?
  ['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--enable-gpu'])]})
try{
  const page=await browser.newPage({viewport:{width:Number(process.env.W)||1440,height:Number(process.env.H)||810}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname.slice(1)
    if(file==='')return route.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><style>canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas></canvas><canvas></canvas><script src="test.js"></script>'})
    if(file==='test.js')return route.fulfill({contentType:'text/javascript',body:code.outputFiles[0].text})
    if(/^(metal|stone|sky)\.webp$/.test(file))return route.fulfill({contentType:'image/webp',body:readFileSync('media/'+file)})
    return route.fulfill({status:204})
  })
  await page.goto('http://127.0.0.1:18433/',{waitUntil:'domcontentloaded',timeout:12000})
  await page.evaluate(async quality=>{
    await window.ready
    const [canvas,hud]=document.querySelectorAll('canvas')
    window.view=new window.create(canvas,hud,{quality,fov:72,shake:0})
    window.view.renderer.info.autoReset=false
  },process.env.QUALITY||'ultra')
  if(process.env.FOLLOW){await follow(page);assert.deepEqual(errors,[])}
  const names=process.env.VIEWS?.split(',')||(process.env.FOLLOW?[]:Object.keys(scenes))
  for(const name of names){
    const stats=await page.evaluate(({state,frames})=>{
      const v=window.view,r=v.renderer,gl=r.getContext()
      const pixel=new Uint8Array(4),times=[]
      v.reset(state.zone)
      const rigs=state.mobs.map(m=>({...m}))
      for(let j=frames-1;j>=0;j--){
        for(let i=0;i<rigs.length;i++){
          const m=rigs[i]
          Object.assign(state.mobs[i],{x:m.x-j*m.vx/60,z:m.z-j*m.vz/60,progress:Math.max(0,m.progress-j/60/m.duration)})
        }
        r.info.reset()
        const start=performance.now()
        v.frame(state,state.players[0],1/60,2.35-j/60)
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        times.push(performance.now()-start)
      }
      const {calls,triangles}=r.info.render
      return {actors:v.actors.size,calls,triangles,gl:gl.getError(),ms:+times.sort((a,b)=>a-b)[Math.floor(times.length/2)].toFixed(2)}
    },{state:snapshot(scenes[name]),frames:Number(process.env.FRAMES)||6})
    console.log(name,stats)
    assert.equal(stats.gl,0)
    assert.equal(stats.actors,scenes[name][2].length)
    assert.deepEqual(errors,[])
    await page.screenshot({path:join(output,'arena-'+name+'.jpg'),quality:95})
  }
}finally{await browser.close()}
