// Start a built game server separately. Local checks replace only version.json.
// PUBLIC_CHECK=1 GAME_URL=… observes real responses and never installs routes.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {RELEASE} from '../shared/version.js'

const live=process.env.PUBLIC_CHECK==='1'
if(live)assert.ok(process.env.GAME_URL,'PUBLIC_CHECK=1 requires GAME_URL')
const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18691/rift/')
if(!live)assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname),'Mock checks require a loopback URL')
const versionUrl=new URL('version.json',base)
const isMetadata=url=>url.origin===versionUrl.origin&&url.pathname===versionUrl.pathname
const out='proof/version',mode=live?'public':'local'
const evidence=[]
await mkdir(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||
  (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined),
  args:['--disable-background-networking','--disable-sync','--no-first-run']})

async function inspect(page,expected,state,name){
  await page.locator('button#version-action[data-state="'+state+'"]').waitFor()
  await page.locator('#select').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const result=await page.evaluate(()=>{
    const label=document.querySelector('#build-version'),action=document.querySelector('#version-action')
    const boxes={}
    for(const selector of ['#build-version','#version-action','#home footer','#select']){
      const node=document.querySelector(selector)
      const {left,right,top,bottom,width,height}=node.getBoundingClientRect()
      boxes[selector]={left,right,top,bottom,width,height,overflow:Math.max(0,node.scrollWidth-node.clientWidth)}
    }
    return {label:label.innerText.trim(),button:action.innerText.trim(),release:label.dataset.release,
      sha:label.dataset.sha,boxes,w:innerWidth,h:innerHeight,documentWidth:document.documentElement.scrollWidth}
  })
  const file=mode+'-'+name+'.png'
  await page.screenshot({path:out+'/'+file,animations:'disabled'})
  evidence.push({file,state,...result})
  assert.equal(result.release,expected.release,file)
  assert.equal(result.sha,expected.sha,file)
  assert.ok(result.label.includes('v'+expected.release),file+' missing application version')
  const short=expected.sha.slice(0,7)
  assert.match(result.label,new RegExp('(?:^|[^0-9a-f])'+short+'(?![0-9a-f])','i'),file+' missing 7-character SHA')
  if(state==='current')assert.equal(result.button,'已是最新',file)
  else assert.ok(result.button&&result.button!=='已是最新',file)
  assert.ok(result.documentWidth<=result.w+1,file+' page overflow')
  const hero=result.boxes['#select']
  for(const [selector,r] of Object.entries(result.boxes)){
    const hint=file+' '+selector+' '+JSON.stringify(r)
    assert.ok(r.width>0&&r.height>0&&r.left>=-1&&r.right<=result.w+1&&r.top>=-1&&r.bottom<=result.h+1,hint)
    assert.ok(r.overflow<=2,hint+' clipped')
    if(selector!=='#select')assert.ok(r.top>=hero.bottom-1||r.bottom<=hero.top+1||
      r.right<=hero.left+1||r.left>=hero.right-1,hint+' overlaps #select')
  }
  console.log(file,state,result.label,result.button)
}

async function scenario(width,height){
  const mobile=width<=844,name=width+'x'+height
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
  const page=await ctx.newPage()
  page.setDefaultTimeout(live?30000:10000)
  const messages=[]
  let navigations=0
  page.on('pageerror',e=>messages.push(e.message))
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++})
  const action=page.locator('button#version-action')
  try{
    const [metadata,landing]=await Promise.all([
      page.waitForResponse(r=>isMetadata(new URL(r.url()))),
      page.goto(base.href,{waitUntil:'domcontentloaded'})
    ])
    assert.equal(landing.status(),200)
    assert.equal(metadata.status(),200)
    const {release,sha}=await metadata.json()
    assert.equal(release,RELEASE)
    if(process.env.EXPECTED_SHA)assert.equal(sha,process.env.EXPECTED_SHA)
    assert.match(sha,/^[0-9a-f]{7,40}$/)
    const running={release,sha}
    await page.locator('#status.online').waitFor()
    await inspect(page,running,'current',name+'-current')
    if(!live&&(width===1440||width===320)){
      // Compare the originating build with a replacement server. A changed
      // suffix alone must trigger an update even when the short SHA matches.
      const differentSha=sha.slice(0,-1)+(sha.endsWith('f')?'0':'f')
      let response,requests=0
      await page.route(isMetadata,route=>{
        requests++
        if(!response)return route.continue()
        return route.fulfill({contentType:'application/json',headers:{'Cache-Control':'no-store'},...response})
      })
      const exercise=async (suffix,mock,state)=>{
        response=mock
        const count=requests
        await page.reload({waitUntil:'domcontentloaded'})
        const before=navigations
        await inspect(page,running,state,name+'-'+suffix)
        assert.ok(requests>count,'version.json was not requested')
        assert.equal(navigations,before,'unexpected automatic reload')
        const checked=requests
        response=null
        if(state==='update'){
          await Promise.all([page.waitForEvent('framenavigated',frame=>frame===page.mainFrame()),action.click()])
          await page.waitForLoadState('domcontentloaded')
        }else await action.click()
        await page.locator('button#version-action[data-state="current"]').waitFor()
        assert.ok(requests>checked,'action did not recheck metadata')
        assert.equal(navigations,before+Number(state==='update'),'only update should reload the document')
        assert.equal(await action.innerText(),'已是最新')
        assert.equal(await page.locator('#build-version').getAttribute('data-sha'),sha)
      }
      await exercise('changed-sha',{body:JSON.stringify({release,sha:differentSha})},'update')
      await exercise('changed-release',{body:JSON.stringify({release:'0.15.0-p0',sha})},'update')
      await exercise('unavailable',{status:503,body:'{}'},'error')
      await exercise('malformed',{body:'{bad'},'error')
      await exercise('invalid-sha',{body:JSON.stringify({release,sha:'not-a-commit'})},'error')
    }
    if(width===1440||width===390){
      await page.goto(new URL('?room=ABC234',base).href,{waitUntil:'domcontentloaded'})
      await page.locator('#join-version-action[data-state="current"]').waitFor()
      assert.equal(await page.locator('#join-version-label').innerText(),'v'+release+' · '+sha.slice(0,7))
      assert.equal(await page.locator('#code').inputValue(),'ABC234')
      await page.screenshot({path:out+'/'+mode+'-'+name+'-invite.png',animations:'disabled'})
    }
    assert.deepEqual(messages,[],name+' uncaught errors')
  }catch(error){
    await page.screenshot({path:out+'/'+mode+'-'+name+'-failed.png'}).catch(()=>{})
    throw error
  }finally{await ctx.close()}
}
try{
  for(const [w,h] of [[1440,900],[390,844],[844,390],[320,568]])await scenario(w,h)
}finally{
  await browser.close()
  await writeFile(out+'/'+mode+'-results.json',JSON.stringify(evidence,null,2)+'\n')
}
