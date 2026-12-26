// Local browser diagnostics. Timing hooks are only inserted in this test build.
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const url='http://127.0.0.1:'+(+process.env.PORT||18430)+'/rift/'
const src=await readFile('src/main.js','utf8')
const entry=src.replace(/new Game\(\)\s*$/,'window.testGame=new Game()')
assert.notEqual(src,entry)
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd()+'/src'},bundle:true,format:'esm',minify:true,write:false,target:'es2022'})
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:['--enable-gpu','--no-proxy-server',
  ...(process.env.COLD?['--disable-gpu-shader-disk-cache']:[])]})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(url+'game.js',route=>route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text}))
  await page.addInitScript(quality=>{
    localStorage.setItem('auric-profile-1',JSON.stringify({quality,stats:true}))
    window.stalls=[]
    const sample=(name,start,duration,limit=16)=>{
      if(duration<limit||window.stalls.length>120)return
      const s=window.testGame?.state
      window.stalls.push({name,at:Math.round(start),ms:Math.round(duration),tick:s?.t,wait:s?.wait,actors:s?.mobs?.length})
    }
    window.timeMethod=(owner,key,limit=16)=>{
      const prev=owner[key]
      owner[key]=function(...args){
        const start=performance.now()
        const value=prev.apply(this,args)
        const image=key==='texSubImage2D'?args.at(-1)?.currentSrc?.split('/').at(-1):null
        sample(image||key,start,performance.now()-start,limit)
        return value
      }
    }
    for(const key of ['compileShader','linkProgram','getProgramParameter','getActiveUniform','useProgram','texImage2D','texSubImage2D','drawElements','drawArrays','drawElementsInstanced','bufferData','finish','flush','readPixels','getUniformLocation'])timeMethod(WebGL2RenderingContext.prototype,key,6)
    let last=0
    const monitor=now=>{
      if(last)sample('refresh',last,now-last,48)
      last=now;requestAnimationFrame(monitor)
    }
    requestAnimationFrame(monitor)
    if(PerformanceObserver.supportedEntryTypes.includes('longtask'))
      new PerformanceObserver(list=>list.getEntries().forEach(i=>sample('task',i.startTime,i.duration,42))).observe({type:'longtask'})
  },process.env.QUALITY||'ultra')
  await page.goto(url)
  await page.waitForFunction(()=>window.testGame?.online)
  await page.evaluate(()=>{
    const g=window.testGame,init=g.init.bind(g)
    timeMethod(g,'update')
    g.init=engine=>{
      const val=init(engine),v=g.view
      for(const [obj,key,limit] of [[v,'frame',15],[v,'reset',15],[v.post,'draw',10],[v.arms,'update',5],[v.fx,'draw',5],[v.ui,'draw',5],[v.renderer,'render',9]])timeMethod(obj,key,limit)
      return val
    }
  })
  await page.click('#solo')
  await page.waitForFunction(()=>!!window.testGame.active())
  await page.mouse.move(960,540);await page.mouse.down()
  await page.waitForTimeout(2500)
  await page.mouse.up();await page.keyboard.press('2')
  await page.waitForTimeout(560);await page.mouse.down()
  await page.waitForTimeout(1200)
  await page.mouse.up();await page.keyboard.press('3')
  await page.waitForTimeout(1500)
  const list=await page.evaluate(()=>window.stalls)
  console.table(list.sort((a,b)=>a.at-b.at).filter(a=>a.ms>=36||!a.wait&&a.tick>0))
  const live=list.filter(a=>a.name==='refresh'&&a.tick>0)
  console.log('Long frames in combat',live.length,live.map(a=>a.ms))
  assert.deepEqual(errors,[])
  await page.evaluate(()=>testGame.leave())
}finally{await browser.close()}
