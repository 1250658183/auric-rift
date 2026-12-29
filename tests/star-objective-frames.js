// Exercise the real Controls → Run.control → snapshot → HUD chain offline.
// Positions are staged so the test never needs to drive a campaign or a mouse.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {Run} from '../server/run.js'
import {stepExpedition,expeditionState} from '../server/expedition.js'
import {angle} from '../shared/rules.js'
import {ground} from '../shared/maps.js'

const source=`
import {Renderer,warm} from './src/renderer.js'
import {finishTextures} from './src/textures.js'
import {hud} from './src/hud.js'
import {Controls,touch} from './src/controls.js'
import {decorate} from './src/icons.js'
import {dispatch} from './src/chronicle.js'
const el=id=>document.getElementById(id)
el('home').hidden=true
el('play').hidden=false
decorate()
const opts={quality:touch?'low':'high',shake:0,fov:68,archive:[],endings:[],letters:0}
const view=new Renderer(el('scene'),el('overlay'),opts)
const g={opts,view,ping:20,active:()=>true,interactLoot:()=>false,save(){},menu:{}}
const controls=g.controls=new Controls(g)
controls.failed=true
window.ready=warm().then(finishTextures).then(()=>view.reset(3))
window.press=()=>controls.command(1)
window.frame=({s,id,map})=>{
  const p=s.players.find(p=>p.id===id)
  Object.assign(g,{state:s,me:p,gun:p.gun,yaw:p.yaw,pitch:p.pitch})
  g.opts.map=map
  for(const e of s.events)view.event(e,p.id)
  view.frame(s,p,1/60,s.time)
  hud(g,p)
  dispatch(g,s,s,p)
  const btn=document.querySelector('[data-key="use"]')
  const goal=el('starGoal').getBoundingClientRect()
  const box=el('team').getBoundingClientRect()
  return {button:btn.hidden?'':btn.dataset.star,goal:el('starGoal').hidden?'':el('starGoal').innerText,
    hint:el('hint').innerText,overlap:goal.bottom>box.top&&goal.left<box.right,overflow:goal.right>innerWidth-8,
    basic:view.post.basic,gl:view.renderer.getContext().getError(),mode:touch?'touch':'key'}
}`
const bundle=await build({bundle:true,stdin:{contents:source,resolveDir:process.cwd()},write:false})
const html=readFileSync('src/index.html','utf8').replace(/<link rel="(modulepreload|preload)"[^>]*>/g,'').replace(/<script[^>]*src="game.js"><\/script>/,'')
const out='proof/star-objective'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  // --touch-only reruns the phone proof without overwriting desktop captures.
  for(const touch of process.argv.includes('--touch-only')?[true]:[false,true]){
    const viewport=touch?{width:844,height:390}:{width:1280,height:720}
    const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1)
      if(url.origin!=='http://127.0.0.1')return route.abort()
      if(!file)return route.fulfill({body:html,contentType:'text/html'})
      if(/^[\w-]+\.css$/.test(file))return route.fulfill({path:'src/'+file,contentType:'text/css'})
      if(/^(metal|stone|sky|squad|title)(-start)?\.webp$/.test(file))return route.fulfill({path:'media/'+file,contentType:'image/webp'})
      return route.fulfill({status:204})
    })
    await page.goto('http://127.0.0.1/')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    await page.evaluate(()=>window.ready)
    const r=new Run('STAR',false,4101)
    const p=r.join('云舟',0),q=r.join('夜雨',1)
    r.start();r.act=3;r.begin();r.time=120
    Object.assign(r,{site:3,group:3,travel:[],visited:7,enemies:[],danger:[],queue:[],events:[],total:2,fallen:0})
    const marker=()=>expeditionState(r)[0]
    function stand(who,x,z){
      Object.assign(who,{x,y:ground(r.map,x,z),z,yaw:0,pitch:-.2,air:false,flight:0})
    }
    function approach(){
      const m=marker()
      stand(p,m.x,m.z+1.96)
    }
    async function capture(name,button='',who=p){
      const info=await page.evaluate(args=>window.frame(args),{s:r.snapshot(),id:who.id,map:name==='map'})
      assert.equal(info.basic,touch,'expected '+(touch?'low':'high')+' renderer path')
      r.events=[]
      await page.screenshot({path:out+'/'+(touch?'phone-':'desktop-')+name+'.png'})
      console.log(info.mode,name,info.goal.replaceAll('\n',' '))
      assert.deepEqual(errors,[])
      assert.equal(info.gl,0)
      assert.equal(info.mode,touch?'touch':'key')
      if(name==='done')assert.equal(info.goal,'')
      if(touch)assert.equal(info.button,button)
      else if(button)assert.match(info.hint,/^E /)
      assert.ok(!info.overlap&&!info.overflow,name+' objective layout')
    }
    async function press(){
      if(touch)await page.locator('[data-key=use]').tap({timeout:3000})
      else await page.keyboard.press('KeyE')
      const c=await page.evaluate(()=>window.press())
      assert.equal(c.interact,true)
      r.control(p,c)
    }
    const mob=r.spawn('guard',false,{x:11,z:1})
    Object.assign(mob,{phase:'move',yaw:Math.PI})
    approach();stand(q,15,8)
    await capture('latch','接通')
    await press();r.time+=1
    assert.equal(marker().state,'armed')
    await capture('armed')
    r.enemies=[];r.fallen=r.total;r.time+=1;stepExpedition(r)
    assert.equal(marker().id,'star-echo')
    p.yaw=angle(p,marker());p.pitch=-.09
    await capture('relay')
    await capture('map')
    await capture('ally','',q)
    approach();r.time+=2
    await capture('echo','接回')
    await press()
    assert.equal(marker().id,'star-cache')
    approach();r.time+=8.7
    await capture('cache','开匣')
    await press()
    assert.equal(marker(),undefined)
    assert.ok(r.journal.includes('altar:lore'))
    await capture('done')
    await page.close()
  }
}finally{await browser.close()}
