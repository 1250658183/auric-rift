// Inspect real image uploads in an isolated client, including a slow full
// texture transfer. Leave the shipped entry, shaders and game loop unchanged.
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
const out=process.env.OUT||'proof/textures'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',args:['--enable-gpu','--no-proxy-server']})
let release
const gate=new Promise(r=>{release=r})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  // page.screenshot waits for document.fonts.ready, which can depend on
  // window.load. Three of the image requests are suspended on purpose.
  const cdp=await page.context().newCDPSession(page)
  async function capture(name){
    if(process.env.NO_STILLS)return
    const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:90,
      captureBeyondViewport:true,clip:{x:0,y:0,width:1920,height:1080,scale:1}})
    writeFileSync(out+'/'+name+'.jpg',Buffer.from(data,'base64'))
  }
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(/GL_INVALID|INVALID_OPERATION|WebGL:.*error/.test(m.text()))errors.push(m.text().slice(0,256))})
  await page.addInitScript(()=>{
    localStorage.setItem('auric-profile-1',JSON.stringify({quality:'ultra',stats:true}))
    const log=window.uploads=[],gaps=window.gaps=[],bitmaps=window.bitmaps=[]
    const files=new WeakMap(),asBlob=Response.prototype.blob,make=window.createImageBitmap
    Response.prototype.blob=async function(){
      const b=await asBlob.call(this)
      files.set(b,this.url)
      return b
    }
    if(make)window.createImageBitmap=async(input,...args)=>{
      const image=await make(input,...args)
      if(files.has(input))files.set(image,files.get(input))
      if(files.has(input)&&files.get(input).endsWith('.webp'))bitmaps.push({image,input})
      return image
    }
    for(const key of ['texImage2D','texSubImage2D']){
      const proto=WebGL2RenderingContext.prototype
      const original=proto[key]
      proto[key]=function(...args){
        const start=performance.now(),result=original.apply(this,args)
        const source=args.find(a=>a instanceof HTMLImageElement&&a.src||files.has(a))
        if(source){
          const file=(source.src||files.get(source)).split('/').at(-1)
          if(/^(sky|metal|stone)(-start)?\.webp$/.test(file))
            log.push({file,t:+start.toFixed(1),ms:+(performance.now()-start).toFixed(1),w:source.naturalWidth||source.width,h:source.naturalHeight||source.height})
        }
        return result
      }
    }
    let last=0
    const sample=t=>{
      if(last&&window.measuring)gaps.push([+t.toFixed(1),+(t-last).toFixed(1)])
      last=t;requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  const cache=new Map()
  await page.route(/\/(sky|stone|metal)\.webp$/,async route=>{
    const path=route.request().url().split('/').at(-1)
    cache.set(path,(cache.get(path)||0)+1)
    await gate
    await route.continue()
  })
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.click('#solo')
  await page.waitForFunction(()=>!document.querySelector('#play').hidden&&document.querySelector('#curtain').hidden)
  await page.waitForFunction(()=>new Set(uploads.map(r=>r.file)).size===3)
  const small=await page.evaluate(()=>uploads)
  assert.ok(small.every(i=>i.file.includes('-start')))
  await capture('first')
  await page.evaluate(()=>window.measuring=true)
  release()
  await page.waitForFunction(()=>new Set(uploads.map(r=>r.file)).size===6)
  await page.waitForTimeout(320)
  const {log,gaps}=await page.evaluate(()=>({log:uploads,gaps}))
  const last=gaps.map(a=>a[1]).sort((a,b)=>a-b)
  await capture('full')
  const matches=await page.evaluate(async()=>{
    const result=[]
    for(const {image,input} of bitmaps){
      const img=new Image()
      img.src=URL.createObjectURL(input)
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=image.width;canvas.height=image.height
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(img,0,0)
      const a=ctx.getImageData(0,0,canvas.width,canvas.height).data
      ctx.drawImage(image,0,0)
      const b=ctx.getImageData(0,0,canvas.width,canvas.height).data
      let worst=0
      for(let y=0;y<image.height;y+=13)for(let x=0;x<image.width;x+=19)
        for(let j=0;j<3;j++)worst=Math.max(worst,Math.abs(a[(y*image.width+x)*4+j]-b[((image.height-1-y)*image.width+x)*4+j]))
      result.push(worst);URL.revokeObjectURL(img.src)
    }
    return result
  })
  const stats={log,count:gaps.length,p99:last[Math.floor(last.length*.99)],max:last.at(-1),matches,errors}
  console.log(JSON.stringify(stats))
  writeFileSync(out+'/stream.json',JSON.stringify({...stats,gaps},null,2)+'\n')
  for(const key of ['sky','stone','metal']){
    const a=log.find(i=>i.file===key+'-start.webp'),b=log.find(i=>i.file===key+'.webp')
    assert.ok(b.t>a.t&&b.w>a.w&&b.h>a.h)
    assert.equal(cache.get(key+'.webp'),1)
  }
  assert.equal(matches.length,3)
  assert.ok(matches.every(n=>n<=2))
  assert.deepEqual(errors,[])
}finally{
  release();await browser.close()
}
