import {chromium} from 'playwright-core'
const browser=await chromium.launchPersistentContext('',{channel:'chrome',headless:!process.env.WINDOW,viewport:null,args:['--no-proxy-server','--window-size=940,600']})
try{
  const page=browser.pages()[0]
  page.setDefaultTimeout(3000)
  const base=process.env.GAME_URL||'http://127.0.0.1:18430/rift/'
  await page.route(base+'lock-test',r=>r.fulfill({body:'<body><canvas style="background:#357;color:white"></canvas><button>Capture</button></body>',contentType:'text/html'}))
  await page.goto(base+'lock-test')
  await page.bringToFront()
  page.on('console',s=>console.log(s.text()))
  await page.evaluate(()=>{
    let n=0
    document.addEventListener('pointerlockchange',()=>console.log('lock change',!!document.pointerLockElement))
    document.querySelector('button').onclick=async()=>{
      const element=[document.documentElement,document.body,document.querySelector('canvas')][n++]
      console.log(element.nodeName,document.hasFocus(),document.visibilityState,navigator.userActivation.isActive,document.pointerLockElement?.nodeName)
      try{await element.requestPointerLock();console.log('yes');document.exitPointerLock()}catch(e){console.log(e.message)}
    }
  })
  for(let i=0;i<3;i++){await page.waitForTimeout(1350);await page.click('button')}
  await page.waitForTimeout(160)
}finally{await browser.close()}
