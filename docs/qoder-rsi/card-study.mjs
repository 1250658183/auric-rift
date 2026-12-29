// Compare production FieldCard outputs for one weapon. The third column is
// a static concept, not a feature. No production source or server is changed.
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const source=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {FieldCard} from './src/field-card.js'
import {maps} from './shared/maps.js'
import {EYE,boons} from './shared/rules.js'
import {groundPosition} from './shared/ground-loot.js'

const p={...maps[0].spawns[0],online:true,id:1,hp:100,mods:boons.map(()=>0),loadout:[0,1,2],
  kit:3,gun:0,gear:[0,1,2].map(gun=>({gun,rarity:0,level:0,affix:0})),choice:null}
const ground=groundPosition(maps[0],{...p,y:p.y+.5,z:p.z-2})
const cam=new T.PerspectiveCamera(70,innerWidth/innerHeight,.05,280)
const pin=new T.Vector3(ground.x,ground.y+.32,ground.z)
cam.position.set(p.x,p.y+EYE,p.z);cam.lookAt(pin);cam.updateMatrixWorld()
const state={code:'cards',run:1,epoch:2,time:5,zone:0,phase:'play',players:[p],drops:[]}
for(const i of [0,1]){
  const item={id:1+i,gun:12,level:1,ground,expires:80,rarity:i,affix:i?3:0}
  const inventory={run:1,epoch:2,kit:p.kit,offers:[item]}
  new FieldCard().present({me:p,online:true,menu:{},state,inventory,view:{cam}},0,[{item,pin}])
}
`},write:false,bundle:true,target:'es2022'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--disable-sync']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:645},deviceScaleFactor:1.25})
  await page.route('**/*',route=>route.abort())
  await page.setContent('<main id="play"></main>')
  for(const file of ['game','quartermaster','field-card']){
    await page.addStyleTag({content:await readFile('src/'+file+'.css','utf8')})
  }
  await page.addScriptTag({content:source.outputFiles[0].text})
  const locator=page.locator('.field-card')
  assert.equal(await locator.count(),2)
  const details=await page.locator('.field-detail').allTextContents()
  assert.match(details[0],/寄针/)
  assert.match(details[1],/轻机/)
  assert.doesNotMatch(details[1],/寄针/)
  await page.addStyleTag({content:`
    body{background:radial-gradient(ellipse at 80% 20%,#193344,#0c1b26 55%,#0a1520)}
    #study{padding:36px 44px;letter-spacing:.04em}
    header{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:#91b4c5}
    header b{color:#f3ce88;letter-spacing:.18em}
    h1{font:700 31px/1.3 var(--serif);margin:13px 0 24px}
    section{display:flex;gap:25px;border-top:1px solid #5f839766;padding-top:17px}
    article{width:338px}
    h2{margin:0 14px 13px;font-size:16px;color:#abc2d0}
    article:last-child h2,article:last-child small{color:#83e1c7}
    #study .field-card{transform:none!important;position:static;margin:0 14px;filter:none}
    #study .field-guide,#study .field-range{display:none}
    .verb{line-height:1.9;margin:7px 0 0;color:#f8f4dc}
    .verb b{color:#77edcb;margin-right:8px}
    small{margin:14px 14px 0;display:block;font-size:13px;line-height:1.6;color:#a9bdca}
  `})
  await page.evaluate(()=>{
    const cards=[...document.querySelectorAll('.field-card')]
    const concept=cards[1].cloneNode(true)
    concept.querySelector('.field-detail').insertAdjacentHTML('beforebegin',
      '<div class="verb"><b>主射</b>寄针持续 4 秒，每个目标最多 6 针。<br><b>V 归巢</b>召回最多 6 针，攻击准星附近目标。</div>')
    const root=document.getElementById('play')
    root.id='study'
    root.innerHTML='<header><b>鎏沙裂境　/　拾取体验研究</b><span>0.18.0-rc.1　·　40b5fc7</span></header>'+
      '<h1>捡到蜂巢，下一枪该怎么打？</h1><section></section>'
    const titles=['01　普通掉落 · 当前版本','02　精良掉落 · 当前版本','03　精良掉落 · 设计提案']
    const notes=['能学会寄针上限，还需要自己发现召回。','看得见换弹收益，寄针说明却消失了。','保留词缀，先说清主射和副射如何衔接。']
    for(const [i,card] of [...cards,concept].entries()){
      const panel=document.createElement('article')
      panel.innerHTML='<h2>'+titles[i]+'</h2>'
      panel.append(card)
      panel.insertAdjacentHTML('beforeend','<small>'+notes[i]+'</small>')
      root.querySelector('section').append(panel)
    }
  })
  await mkdir('proof',{recursive:true})
  assert.ok(await page.evaluate(()=>document.querySelector('#study').getBoundingClientRect().height<=innerHeight))
  await page.locator('#study').screenshot({path:'proof/card-study.jpg',quality:94})
  console.log(details)
}finally{await browser.close()}
