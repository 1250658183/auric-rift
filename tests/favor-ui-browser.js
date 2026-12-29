// In-memory menu fixture. No game server, socket, GPU, or public assets.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {tiers} from '../shared/buildcraft.js'
import {favors} from '../shared/favors.js'

const css=await readFile('src/game.css','utf8')
const bundle=await build({stdin:{contents:`
  import {Menu} from './src/menu.js'
  import * as panels from './src/panels.js'
  const me={id:1,slot:0,name:'旅行者',hero:0,online:true,favorOptions:[2,0,3],favor:null,mods:[],runes:0}
  const state={tier:5,zone:0,act:0,wait:true,code:'STARS',run:1,epoch:7,host:1,players:[me]}
  const events=[],controls={locked:true,
    lock(){this.locked=true;events.push('lock')},release(){this.locked=false;events.push('release')}}
  const g={me,state,id:1,controls,online:true,host:true,opts:{tier:0},save(){},send(msg){events.push(msg)},
    start(n){events.push(n)},ready(id){events.push(['ready',id])}}
  const m=Object.assign(Object.create(Menu.prototype),{g,panels,mode:'loading'})
  Object.assign(window,{m,g,events})
  m.ready()
`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-gpu','--disable-background-networking','--disable-sync','--no-proxy-server']})
try{
  for(const [width,height] of [[1440,900],[1024,680],[844,390],[600,800],[568,320],[390,844],[320,568]]){
    const touch=width<=844,errors=[]
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'})
    await page.route('**/*',r=>r.abort())
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(3000)
    const click=s=>touch?page.tap(s):page.click(s)
    await page.setContent('<style>'+css+'</style><div id="curtain"><section id="panel"></section></div>')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const check=async mode=>{
      const bad=await page.evaluate(()=>[...document.querySelectorAll('#panel,button,.difficulty,small,.favor-list')]
        .filter(b=>b.scrollWidth>b.clientWidth+2).map(b=>[b.className,b.id,b.scrollWidth-b.clientWidth]))
      assert.deepEqual(bad,[],mode+' '+width+' '+JSON.stringify(bad))
      if(mode.startsWith('lobby')){
        const wrapped=await page.locator('.actions>*').evaluateAll(labels=>labels.filter(el=>{
          const r=document.createRange()
          r.selectNodeContents(el)
          return r.getClientRects().length>1
        }).map(el=>el.textContent))
        assert.deepEqual(wrapped,[],mode+' '+width+' wrapped actions '+wrapped.join(','))
      }
      if(process.env.FAVOR_PROOF)await page.screenshot({path:process.env.FAVOR_PROOF+'/'+mode+'-'+width+'.png',animations:'disabled'})
    }
    await check('favor')
    assert.equal(await page.locator('[data-favor]').count(),3)
    assert.match(await page.textContent('#favorSelected'),new RegExp(favors[2].name))
    assert.match(await page.textContent('.favor-time'),/第一项/)
    assert.equal(await page.evaluate(()=>document.querySelector('#ready').getBoundingClientRect().bottom<=document.querySelector('#panel').getBoundingClientRect().bottom),true)
    await click('[data-favor="0"]')
    await page.evaluate(()=>{g.me.favorOptions=[2,0,3];m.ready()})
    assert.equal(await page.getAttribute('[data-favor="0"]','aria-pressed'),'true')
    await click('#ready')
    await page.evaluate(()=>{m.ready();document.querySelector('#ready').click()})
    assert.deepEqual(await page.evaluate(()=>events),['release','lock',['ready',0]])
    await page.evaluate(()=>{g.me.favor=0;m.loading();m.ready()})
    assert.equal(await page.locator('[data-favor]').count(),0)
    await page.evaluate(()=>{g.me.favor=null;g.state.solo=true;g.me.favorOptions=[5,4,1];m.loading();m.ready()})
    assert.equal(await page.locator('.favor-time').count(),0)
    await check('solo')
    await click('#ready')
    assert.deepEqual(await page.evaluate(()=>events.at(-1)),['ready',5])
    for(const values of [{tier:0},{tier:1},{tier:2,act:1}]){
      await page.evaluate(v=>{Object.assign(g.state,v);m.loading();m.ready()},values)
      assert.equal(await page.locator('[data-favor]').count(),0)
    }
    await page.evaluate(()=>{m.open('settings','设置',m.difficulty(0),'settings');m.difficultyEvents()})
    for(const [id,tier] of tiers.entries()){
      await click('[data-tier="'+id+'"]')
      assert.equal(await page.textContent('.difficulty small'),tier.info)
      assert.equal(await page.evaluate(()=>g.opts.tier),id)
    }
    await check('difficulty')
    await page.evaluate(()=>{g.state.phase='lobby';g.state.tier=5;m.lobby()})
    await check('lobby')
    await click('[data-tier="4"]')
    assert.deepEqual(await page.evaluate(()=>events.at(-1)),{type:'difficulty',tier:4})
    await page.evaluate(()=>{g.host=false;g.state.host=2;m.lobby()})
    await check('lobby-guest')
    assert.equal(await page.locator('[data-tier]:disabled').count(),tiers.length)
    await page.evaluate(()=>{
      g.host=true
      Object.assign(g.me,{kills:74,damage:2282,breaks:2,saves:0,hits:44,shots:60,crits:5,casts:4})
      Object.assign(g.state,{host:1,time:720,phase:'won',tier:4})
      m.panels={...m.panels,epilogue:()=>'',runDetails(){}}
      m.result()
    })
    await click('#hard')
    assert.equal(await page.evaluate(()=>events.at(-1)),5)
    await page.evaluate(()=>{g.state.tier=5;m.mode='';m.result()})
    assert.equal(await page.locator('#hard').count(),0)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(width,height,'OK')
  }
}finally{await browser.close()}
