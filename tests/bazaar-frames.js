// Deterministic offline render checks using the shipped world, hands and HUD.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {ground} from '../shared/terrain.js'
import {guns,angle} from '../shared/rules.js'

const html=readFileSync('src/index.html','utf8')
  .replace(/<link rel="(modulepreload|preload)"[^>]*>/g,'').replace(/<script[^>]*src="game.js"><\/script>/,'')
  .replace('<head>','<head><script type="importmap">{"imports":{"three":"/three.module.js"}}</script>')
const out='proof/west/frames'
mkdirSync(out,{recursive:true})

function frame(zone,x,z,tx,tz,pitch,weapon,pose){
  const r=new Run('BAZAAR',true,pose==='low'?0:pose==='slope'?1:43),p=r.join('云舟',0)
  r.start(0);r.act=zone;r.begin()
  Object.assign(r,{time:36,group:1,visited:1,enemies:[],danger:[],queue:[],travel:[]})
  Object.assign(p,{x,z,y:ground(r.map,x,z),yaw:angle({x,z},{x:tx,z:tz}),pitch,vx:0,vz:0,inv:0,gun:0})
  p.loadout[0]=weapon
  p.ammo[0]=pose==='last'?1:pose?Math.floor(guns[weapon].mag/2):guns[weapon].mag
  if(pose==='ads')p.ads=true
  if(pose==='reload'){p.reloadSpan=guns[weapon].reload;p.reload=p.reloadSpan*.51}
  r.wave(1);r.events=[]
  if(pose==='low'||pose==='slope'){
    // Real wind-up, using only a stationary input after approaching the gate.
    for(let tick=0;tick<180&&!r.danger.some(h=>h.partner);tick++)r.step(new Map())
    assert.equal(r.tempo.market,pose)
    assert.ok(r.danger.some(h=>h.partner))
    for(let tick=0;tick<22;tick++)r.step(new Map())
    p.yaw=angle(p,{x:tx,z:tz});p.pitch=pitch
  }
  return {s:r.snapshot(),id:p.id}
}

const views=[
  ['gate',0,-20.2,101.8,-20,74,.225,12],
  ['plaza',0,-23,92,-23,73,.125,12],
  ['street',0,-21,85,-28,68,.08,1],
  ['front',0,-33,84,-33,68,.08,12],
  ['shelter',0,-33,74,-31,63,.02,12],
  ['side',0,-35,68,-17,68,0,1],
  ['slope',0,-10,77,-30,70,.09,12],
  ['reverse',0,-21,68,-20.5,91,.06,1],
  ['ads',0,-21,80,-21,68,-.08,12,'ads'],
  ['crossfire',0,-21,90,-18,71,.045,12,'slope'],
  ['charge',0,-21,90,-24,75,-.065,1,'low'],
  ['water',1,29,84,27,54,-.06,12],
  ['fire',2,-27,80,-29,50,-.06,12],
  ['reload',1,29,84,27,54,-.06,1,'reload'],
  ['last',2,-27,80,-29,50,-.06,1,'last']
]
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync',...(process.platform==='darwin'?['--enable-gpu','--use-angle=metal','--disable-software-rasterizer']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'])]})
try{
  for(const touch of process.argv.includes('--desktop')?[false]:[false,true]){
    const device=touch?'phone':'desktop'
    const viewport=touch?{width:844,height:390}:{width:1600,height:900}
    const samples={}
    for(const [name,...args] of views){
      if(touch&&!['gate','shelter','side','ads','crossfire','charge'].includes(name))continue
      const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
      await page.addInitScript(()=>{
        let seed=871
        Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
      })
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
      await page.route('**/*',route=>{
        const url=new URL(route.request().url()),file=url.pathname.slice(1)
        if(url.origin!=='http://127.0.0.1')return route.abort()
        if(!file)return route.fulfill({body:html,contentType:'text/html'})
        if(/^(src|shared)\/(?:[\w-]+\/)*[\w-]+\.js$/.test(file))return route.fulfill({path:file,contentType:'text/javascript'})
        if(/^three\.(core|module)\.js$/.test(file))return route.fulfill({path:'node_modules/three/build/'+file,contentType:'text/javascript'})
        if(/^[\w-]+\.css$/.test(file))return route.fulfill({path:'src/'+file,contentType:'text/css'})
        if(/^(metal|stone|sky|squad|title)(-start)?\.webp$/.test(file))return route.fulfill({path:'media/'+file,contentType:'image/webp'})
        return route.fulfill({status:204})
      })
      await page.goto('http://127.0.0.1/')
      await page.evaluate(async()=>{
        const {Renderer,warm}=await import('/src/renderer.js')
        const {finishTextures}=await import('/src/textures.js')
        const {hud}=await import('/src/hud.js')
        const {Controls,touch}=await import('/src/controls.js')
        const {decorate}=await import('/src/icons.js')
        const {dispatch}=await import('/src/chronicle.js')
        const el=id=>document.getElementById(id)
        el('home').hidden=true;el('play').hidden=false;decorate()
        const opts={quality:touch?'low':'ultra',shake:0,fov:68,archive:[],endings:[],letters:0}
        const view=new Renderer(el('scene'),el('overlay'),opts)
        const g={opts,view,ping:20,active:()=>true,save(){},menu:{}}
        g.controls=new Controls(g);g.controls.failed=true
        await warm();await finishTextures()
        window.frame=({s,id})=>{
          if(view.zone!==s.zone)view.reset(s.zone)
          const p=s.players.find(p=>p.id===id)
          Object.assign(g,{state:s,me:p,gun:p.gun,yaw:p.yaw,pitch:p.pitch})
          hud(g,p);dispatch(g,s,s,p)
          for(let i=0;i<12;i++)view.frame(s,p,1/24,s.time+i/24)
          // Sample the game buffer before compositing the HUD. A white,
          // black or uniform frame must fail even if the DOM remains healthy.
          const probe=document.createElement('canvas')
          probe.width=probe.height=36
          const ctx=probe.getContext('2d')
          ctx.drawImage(el('scene'),0,0,36,36)
          const pixels=ctx.getImageData(0,0,36,36).data
          let min=765,max=0
          for(let i=0;i<pixels.length;i+=4){
            const value=pixels[i]+pixels[i+1]+pixels[i+2]
            min=Math.min(min,value);max=Math.max(max,value)
          }
          const light=view.weaponLight
          return {contrast:max-min,touch,basic:view.post.basic,location:el('location').textContent,objective:el('objective').textContent,
            shade:light?.shade,shelter:light?.shelter,key:light?.key.color.getHexString(),gl:view.renderer.getContext().getError()}
        }
      })
      const info=samples[name]=await page.evaluate(args=>window.frame(args),frame(...args))
      await page.screenshot({path:out+'/'+device+'-'+name+'.jpg',quality:86})
      console.log(device,name,info.location,info.objective,info.key,info.shade?.toFixed(2))
      assert.deepEqual(errors,[])
      assert.equal(info.touch,touch)
      assert.equal(info.basic,touch)
      assert.ok(info.contrast>150,name+' blank world')
      assert.equal(info.gl,0)
      await page.close()
    }
    assert.ok(samples.shelter.shelter>.9&&samples.gate.shelter<.1)
    assert.match(samples.charge.objective,/低路诱冲/)
    assert.match(samples.shelter.location,/彩陶铺/)
    assert.match(samples.shelter.objective,/侧坡斜射/)
    if(!touch)assert.notEqual(samples.water.key,samples.fire.key)
  }
}finally{await browser.close()}
