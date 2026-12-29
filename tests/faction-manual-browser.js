// Exercise the actual lazy Menu entry without starting the renderer, opening
// a socket or contacting an HTTP service. The full controller is not required.
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {factions} from '../shared/factions.js'
import {enemyRoles,enemyAffixes} from '../shared/enemy-roles.js'
import {guardians} from '../shared/guardians.js'
import {guns} from '../shared/weapons.js'
import {maps} from '../shared/maps.js'

const styles=await Promise.all(['game','quartermaster'].map(name=>readFile('src/'+name+'.css','utf8')))
const {outputFiles}=await build({entryPoints:['src/menu.js'],write:false,bundle:true,
  globalName:'bookTest',format:'iife',platform:'browser'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||process.env.CHROME||
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync']})
try{
  await mkdir('proof',{recursive:true})
  for(const [width,height] of [[1440,900],[844,390],[390,844],[320,610],[568,320],[1024,680]]){
    const touch=width<=844
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'})
    const errors=[]
    page.setDefaultTimeout(3800)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>r.abort())
    await page.setContent('<style>'+styles.join('\n')+'</style><div hidden id="curtain"><section id="panel"></section></div>')
    await page.addScriptTag({content:outputFiles[0].text})
    await page.evaluate(async()=>{
      window.menu=Object.create(bookTest.Menu.prototype)
      menu.g={opts:{letters:[]},controls:{release(){}},state:{zone:2}}
      await menu.panel('codex')
    })
    const press=selector=>touch?page.tap(selector):page.click(selector)
    const check=async label=>{
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('#panel,.fm-map,.fm-body,.fm-spread,#panel button,#panel details, #panel p')]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className+': '+n.textContent.slice(0,8)+' '+(n.scrollWidth-n.clientWidth)))
      assert.deepEqual(overflow,[],width+' '+label+' '+overflow)
    }
    assert.equal(await page.getAttribute('[data-zone][aria-pressed=true]','data-zone'),'2')
    assert.equal(await page.locator('[data-zone]').count(),4)
    const marks=new Set()
    for(const [i,f] of factions.entries()){
      await press('[data-zone="'+i+'"]')
      const label=await page.textContent('[data-zone][aria-pressed=true]')
      assert.ok(label.includes(f.name)&&label.includes(maps[i].name))
      assert.equal(await page.textContent('.fm-combo p'),f.tip)
      assert.ok((await page.textContent('.fm-combo')).includes(f.combo))
      assert.ok((await page.textContent('.fm-combo small')).includes(enemyRoles[f.roles[1]].name))
      assert.equal(await page.locator('.fm-map button').count(),4)
      assert.equal(await page.locator('.fm-support button').count(),2)
      assert.equal(await page.getAttribute('[data-unit][aria-pressed=true]','data-unit'),f.roles[1])
      if((width===1440||width===390||width===844)&&i===(width===390?1:width===844?3:0)){
        await page.screenshot({path:'proof/factions-'+width+'.png',animations:'disabled'})
      }
      for(const [idx,id] of [...f.roles,...f.support].entries()){
        await press('[data-unit="'+id+'"]')
        assert.equal(await page.getAttribute('[data-unit][aria-pressed=true]','data-unit'),id)
        assert.equal(await page.textContent('.fm-profile h3'),enemyRoles[id].name)
        const text=await page.textContent('.fm-profile')
        assert.ok(text.includes(enemyRoles[id].summary))
        assert.ok(text.includes(idx===1?'合击发起者':idx<4?'区域主力':'随行守卫'))
        if(idx<4){
          assert.ok(text.includes('站位'))
          assert.ok(await page.locator('.fm-attack path,.fm-attack circle').count()>0)
          assert.equal(await page.isVisible('.fm-key'),(await page.locator('.fm-later').count())>0)
          marks.add(await page.getAttribute('.fm-profile .fm-seal path','d'))
        }
        await check(id)
      }
    }
    assert.equal(marks.size,16)
    await page.locator('[data-zone="3"]').press('ArrowRight')
    assert.equal(await page.getAttribute('[data-zone]:focus','data-zone'),'0')
    await page.locator('.fm-map [aria-pressed=true]').press('Home')
    assert.equal(await page.getAttribute('.fm-map [aria-pressed=true]','data-unit'),factions[0].roles[0])
    for(const [i,items] of [guns,Object.values(enemyRoles),Object.values(enemyAffixes),guardians].entries()){
      await press('[data-chapter="'+(i+1)+'"]')
      const all=await page.textContent('.fm-cards')
      for(const item of items)assert.ok(all.includes(item.name))
      await check(i+1)
    }
    await press('.fm details:last-child summary')
    assert.match(await page.textContent('.fm details[open]'),/追日镜/)
    await press('[data-chapter="0"]')
    assert.equal(await page.getAttribute('[data-unit][aria-pressed=true]','data-unit'),factions[0].roles[0])
    await press('#codexGuide')
    await press('.fieldGuide summary')
    await check('guide')
    assert.equal(await page.locator('.fieldGuide details').count(),6)
    await press('#got')
    assert.equal(await page.getAttribute('#curtain','data-mode'),'codex')
    await page.evaluate(()=>{menu.g.state=null;menu.archive()})
    const leaves=await page.locator('.archiveLeaf summary').allTextContents()
    for(const map of maps)assert.ok(leaves.some(text=>text.includes(map.name)))
    await press('#close')
    assert.equal(await page.isHidden('#curtain'),true)
    assert.deepEqual(errors,[])
    console.log('OK',width,height)
    await page.close()
  }
}finally{await browser.close()}
