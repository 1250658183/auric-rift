// Offline proof using the game modules directly, no entry bundle or server.
// Place two riders at the last site, then let the actual guard lock a mark.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {orderRelay,interruptRelay,resolveRelay} from '../server/relay.js'
import {reply} from '../server/fields.js'
import {ground} from '../shared/terrain.js'
import {angle} from '../shared/rules.js'

const html=readFileSync('src/index.html','utf8')
  .replace(/<link rel="(modulepreload|preload)"[^>]*>/g,'').replace(/<script[^>]*src="game.js"><\/script>/,'')
  .replace('<head>','<head><script type="importmap">{"imports":{"three":"/three.module.js"}}</script>')
const out='proof/relay-ui'
mkdirSync(out,{recursive:true})

function prepare(zone){
  const r=new Run('RELAY',false,4904)
  const p=r.join('云舟',0),q=r.join('夜雨',1)
  r.start();r.act=zone;r.begin()
  Object.assign(r,{time:130,group:4,visited:15,enemies:[],danger:[],queue:[]});r.wave(4)
  const {x,z}=r.map.points[4]
  const at=(u,v)=>({x:x+u,z:z+v,y:ground(r.map,x+u,z+v)})
  Object.assign(p,at(0,8),{inv:0,vx:0,vz:0,yaw:0,pitch:-.21})
  Object.assign(q,at(-8,4),{inv:0,yaw:angle(at(-8,4),at(0,3)),pitch:-.27})
  const b=r.enemies[0],e=r.spawn('guard',false,at(4,-1))
  Object.assign(b,at(-3,-4),{phase:'move',ward:1,hp:Math.ceil(.6*b.max),yaw:Math.PI,victim:q.id})
  if(zone===1)b.y+=3.35
  Object.assign(e,{phase:'move',link:true,relayAt:0})
  r.bossStage=2;r.events=[]
  r.event('enrage',{phase:2})
  assert.ok(orderRelay(r,e))
  assert.equal(r.danger[0].to,p.id)
  r.danger[0].life=zone===2?.43:.85
  return {r,p,q,e}
}

const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  // --touch-only reruns the phone proof without overwriting desktop captures.
  for(const touch of process.argv.includes('--touch-only')?[true]:[true,false]){
    const device=touch?'phone':'desktop'
    const viewport=touch?{width:844,height:390}:{width:1280,height:720}
    const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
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
      const opts={quality:touch?'low':'high',shake:0,fov:68,archive:[],endings:[],letters:0}
      const view=new Renderer(el('scene'),el('overlay'),opts)
      const g={opts,view,ping:20,active:()=>true,save(){},menu:{}}
      g.controls=new Controls(g);g.controls.failed=true
      await warm();await finishTextures()
      const ctx=el('overlay').getContext('2d'),print=ctx.fillText.bind(ctx)
      const labels=[]
      ctx.fillText=(...a)=>{labels.push(a[0]);print(...a)}
      window.frame=({s,id})=>{
        if(view.zone!==s.zone)view.reset(s.zone)
        const p=s.players.find(p=>p.id===id)
        Object.assign(g,{state:s,me:p,gun:p.gun,yaw:p.yaw,pitch:p.pitch})
        labels.length=0
        for(const ev of s.events)if(ev.type==='relay')view.ui.event(ev,id)
        hud(g,p);dispatch(g,s,s,p);view.frame(s,p,1/60,s.time)
        const box=key=>el(key).getBoundingClientRect()
        const a=box('alert')
        const underControl=touch&&a.width>0&&Array.from(document.querySelectorAll('#pad button')).some(button=>{
          const b=button.getBoundingClientRect()
          return a.top<b.bottom&&b.top<a.bottom&&a.left<b.right&&b.left<a.right
        })
        return {touch,hint:el('hint').textContent,alert:el('alert').textContent,boss:el('boss').innerText,chip:el('relayClock').textContent,
          labels,underControl,overlap:box('boss').bottom>box('dispatch').top&&!el('dispatch').hidden,
          basic:view.post.basic,gl:view.renderer.getContext().getError(),marks:view.formation.floors.filter(m=>m.visible).length}
      }
    })
    for(let zone=0;zone<4;zone++){
      const {r,p,q,e}=prepare(zone)
      async function capture(name,who=p){
        const info=await page.evaluate(args=>window.frame(args),{s:r.snapshot(),id:who.id})
        assert.equal(info.basic,touch,'expected '+(touch?'low':'high')+' renderer path')
        await page.screenshot({path:out+'/'+device+'-'+name+'.png'})
        console.log(device,name,info.alert,info.chip)
        assert.deepEqual(errors,[])
        assert.equal(info.touch,touch)
        assert.equal(info.gl,0)
        assert.equal(info.overlap,false)
        assert.equal(info.underControl,false)
        assert.equal(info.marks,r.danger.filter(h=>h.type==='relay').length)
        assert.ok(!/护心|减伤|锁血/.test(info.boss))
        return info
      }
      const main=await capture(['dash','inner','jump','turn'][zone])
      assert.ok(main.labels.includes('射弱点 · 断追击'))
      assert.match(main.alert,[/横闪/,/^$/,/起跳/,/变向/][zone])
      if(zone===1){
        assert.match(main.boss,/留在内圈/)
        p.x-=3.4
        assert.match((await capture('ring')).alert,/进内圈或退远/)
      }
      if(zone===0){
        const ally=await capture('assist',q)
        assert.match(ally.chip,/队友/)
        assert.equal(ally.alert,'')
        assert.ok(interruptRelay(r,e,q.id))
        r.danger=r.danger.filter(h=>resolveRelay(r,h,r.alive))
        const clear=await capture('cancel')
        assert.equal(clear.alert,'夜雨 替你打断追击')
        assert.equal((await capture('protected',q)).alert,'替 云舟 打断追击')
        assert.ok(!clear.labels.some(t=>t.includes('断追击')))
        const b=r.enemies[0]
        reply(r,b,p);r.time+=1.56;reply(r,b,p)
        assert.match((await capture('move')).alert,/换位/)
        // The lead rider has crossed the outpost gate. Retain the pickup
        // distance even after the main objective changes into a battle.
        const s=r.snapshot()
        Object.assign(s,{site:1,group:2,mobs:[],events:[],hazards:[],hunt:{leader:e.id,site:1},
          drops:[{id:501,kind:'core',mob:e.id,life:13.8,x:p.x+8,y:p.y,z:p.z}]})
        const info=await page.evaluate(args=>window.frame(args),{s,id:p.id})
        assert.equal(info.basic,touch,'expected '+(touch?'low':'high')+' renderer path')
        assert.match(info.hint,/猎钟核心 · 8 米　14 秒/)
      }
    }
    await page.close()
  }
}finally{await browser.close()}
