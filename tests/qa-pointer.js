// Isolated native Pointer Lock probe. Only launches fresh, temporary headless profiles.
// Run from auric via node tests/qa-pointer.js with a local server on port 18430.
import {chromium} from 'playwright-core'

const url='http://127.0.0.1:18430/rift/qa-pointer'
const args=['--disable-background-networking','--disable-sync','--no-proxy-server']
const channels=['chrome','chromium',undefined]

for(const channel of channels){
  for(const persistent of [false,true]){
    const options={headless:true,channel,args}
    const browser=persistent?null:await chromium.launch(options)
    let context
    try{
      context=browser?await browser.newContext():await chromium.launchPersistentContext('',options)
      const page=context.pages()[0]||await context.newPage()
      const cdp=await context.newCDPSession(page)
      const version=(await cdp.send('Browser.getVersion')).product
      console.log({channel:channel||'headless-shell',version,persistent})
      page.setDefaultTimeout(2500)
      await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<body><button>Capture</button><canvas width="350" height="200"></canvas></body>'}))
      await page.goto(url)
      await page.evaluate(()=>{
        window.qa={attempt:0,lock:false,moved:0}
        document.addEventListener('pointerlockchange',()=>qa.lock=!!document.pointerLockElement)
        document.addEventListener('mousemove',e=>{if(qa.lock)qa.moved+=Math.abs(e.movementX)})
        document.querySelector('button').onclick=async e=>{
          const t=window.qa={attempt:qa.attempt+1,lock:false,moved:0,focus:document.hasFocus(),activation:navigator.userActivation.isActive}
          try{
            await document.documentElement.requestPointerLock()
            t.result='ok'
          }catch(error){t.result=error.name+' '+error.message}
        }
      })
      for(const enabled of [true,false]){
        await cdp.send('Emulation.setFocusEmulationEnabled',{enabled})
        await page.click('button')
        await page.waitForFunction(()=>!!qa.result).catch(()=>{})
        await page.mouse.move(290,125,{steps:3})
        const res=await page.evaluate(()=>({...qa,domLock:!!document.pointerLockElement}))
        console.log('emulation',enabled,res)
        if(res.domLock)await page.evaluate(()=>document.exitPointerLock())
        await page.waitForTimeout(1150)
      }
    }finally{
      await context?.close()
      await browser?.close()
    }
  }
}
