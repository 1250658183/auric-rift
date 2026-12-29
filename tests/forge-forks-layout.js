// Render every branch in the real camp CSS without a WebGL context, a server,
// external assets or a disk build. See forge-forks-browser.js for WS checks.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {guns} from '../shared/weapons.js'
import {branches} from '../shared/forks.js'

const styles=await Promise.all(['game','quartermaster','sanctum'].map(id=>readFile('src/'+id+'.css','utf8')))
const {outputFiles}=await build({entryPoints:['src/forge-forks.js'],globalName:'workshop',write:false,format:'iife',bundle:true})
const catalog=guns.map(g=>({gun:g.id,options:branches(g.id)}))
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-gpu','--disable-background-networking','--disable-sync']})
try{
  const page=await browser.newPage({reducedMotion:'reduce'})
  await page.route('**/*',r=>r.abort())
  await page.setContent('<style>'+styles.join('\n')+'</style><div id="curtain" data-mode="forge">'+
    '<section id="panel" class="wide"><h2>启封圣匣</h2><div id="draftPage"></div></section></div>')
  await page.addScriptTag({content:outputFiles[0].text})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  for(const [width,height] of [[1440,900],[844,390],[667,375],[390,844],[320,640]]){
    await page.setViewportSize({width,height})
    const tested=await page.evaluate(catalog=>{
      const check=(ok,why)=>{if(!ok)throw Error(innerWidth+'px · '+why)}
      const $=selector=>document.querySelector(selector)
      const s={code:'BENCH',run:1,epoch:1,phase:'forge',act:0,group:2,cleared:false}
      const p={id:1,online:true,choice:null,gun:0,kit:1,offerRev:1}
      const menu={g:{online:true,me:p,state:s},mode:'forge',choosing:false}
      const mount=()=>{$('#forgeForks')?.remove();workshop.mountForks(menu)}
      const packet=()=>workshop.forkChoice(menu).fork
      let count=0
      for(const {gun,options} of catalog){
        check(options.length===2,gun+' missing branch')
        p.loadout=[gun,(gun+1)%catalog.length,(gun+2)%catalog.length]
        for(const [i,b] of options.entries()){
          s.run++;p.forks={[gun]:options[1-i].id}
          mount()
          check(!packet(),b.id+' inherited a change')
          $('#forkToggle').click()
          const button=$('[data-fork="'+b.id+'"]')
          check(button.innerText.includes(b.name)&&button.textContent.includes(b.tip),b.id+' copy')
          check($('[data-fork="'+options[1-i].id+'"]').disabled,b.id+' allows duplicate')
          menu.choosing=true;button.click()
          check(!packet(),b.id+' changed pending choice')
          menu.choosing=false;menu.g.online=false;button.click()
          check(!packet(),b.id+' changed while offline')
          menu.g.online=true;button.click()
          check(packet().id===b.id&&packet().gun===gun,b.id+' packet')
          for(const el of document.querySelectorAll('#panel,#forgeForks,#forgeForks button,#forkSummary,.forkFoot')){
            const r=el.getBoundingClientRect()
            check(el.scrollWidth<=el.clientWidth+2&&r.left>=0&&r.right<=innerWidth+1,b.id+' overflow '+(el.id||el.className))
            if(el.matches('button'))check(r.height>=44,b.id+' hit area')
          }
          p.kit++;p.offerRev++;mount()
          check(packet().kit===p.kit&&packet().id===b.id,b.id+' refresh')
          $('#forkStock').click()
          check(packet().id==='stock',b.id+' restore')
          s.group=4;s.cleared=true;mount()
          check(!packet(),b.id+' leaked into guardian camp')
          s.group=2;s.cleared=false
          count++
        }
      }
      s.hiveTrial=true;mount()
      check(!$('#forgeForks')&&!packet(),'ordinary workbench in trial')
      return count
    },catalog)
    assert.equal(tested,guns.length*2)
    console.log(width+'×'+height,tested,'branches OK')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
