// Run from the project root. Left: legacy cast. Right: live detail.
// Both panels use identical poses, materials, lighting, projection and seed.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {readFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='proof/detail-rigs'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,
  args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
try{
  const panels=[]
  for(const legacy of [true,false]){
    const code=await build({define:{__ART_STUDY__:String(legacy)},stdin:{contents:`
      import * as T from 'three'
      import {createArms} from './src/arms.js'
      import {createMonster} from './src/monsters.js'
      import {guns} from './shared/weapons.js'
      import {finishTextures} from './src/textures.js'
      window.rigs={T,createArms,createMonster,guns,finishTextures}
    `,resolveDir:process.cwd()},bundle:true,write:false})
    const page=await browser.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname.slice(1)
      if(!file)return route.fulfill({body:'<body style="margin:0"></body>',contentType:'text/html'})
      if(/^metal(-start)?\.webp$/.test(file))return route.fulfill({body:readFileSync('media/'+file),contentType:'image/webp'})
      return route.abort()
    })
    await page.goto('http://127.0.0.1/')
    await page.addScriptTag({content:code.outputFiles[0].text})
    panels.push(await page.evaluate(async()=>{
      const {T,createArms,createMonster,guns,finishTextures}=window.rigs
      const w=960,h=540,renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      renderer.setSize(w,h*4)
      const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,w/h,.01,8)
      const key=new T.DirectionalLight(0xffedcf,2.25),rim=new T.DirectionalLight(0xb0eaff,1.2)
      key.position.set(-3,4,1);rim.position.set(2,1,-3)
      const arms=createArms(),bird=createMonster('wing',undefined,'kestrel'),guard=createMonster('guard',undefined,'banner')
      scene.add(arms.root,bird.root,guard.root,key,rim,new T.HemisphereLight(0xf2fbff,0xffbe88,1.6))
      bird.root.position.set(-.94,-.54,-3.47);guard.root.position.set(-.96,-1.38,-3.24)
      await finishTextures()
      renderer.setScissorTest(true)
      const sheets=[]
      for(const ads of [0,1]){
        for(const [i,catalog] of [0,1,2,12].entries()){
          const gun=guns[catalog],capacity=gun.mag,ammo=ads?Math.floor(capacity*.5):capacity
          arms.reset()
          arms.update({catalog,gun:gun.model,ads,ammo,capacity,hero:0,aspect:w/h,fire:0,color:gun.color,motion:0},1/60,0)
          const kestrel=i%2===0,enemy=kestrel?bird:guard,role=kestrel?'kestrel':'banner'
          bird.root.visible=kestrel;guard.root.visible=!kestrel
          enemy.root.rotation.y=Math.PI+(i<2?-.35:.32)
          enemy.update({role,x:0,y:0,z:0,vx:0,vz:0,yaw:0,hp:1,phase:i>=2?'wind':'move',
            action:role,progress:.8},1/60,1.8)
          renderer.setViewport(0,(3-i)*h,w,h)
          renderer.setScissor(0,(3-i)*h,w,h)
          renderer.setClearColor(kestrel?0x29394b:0x334459)
          renderer.render(scene,cam)
        }
        sheets.push(renderer.domElement.toDataURL('image/png'))
      }
      renderer.dispose()
      return sheets
    }))
    await page.close()
  }
  const page=await browser.newPage({viewport:{width:1920,height:2160}})
  for(const [i,name] of ['hip-full','ads-half'].entries()){
    await page.evaluate(async panels=>{
      const images=panels.map(src=>Object.assign(new Image(),{src}))
      await Promise.all(images.map(o=>o.decode()))
      document.body.style.margin=0
      document.body.replaceChildren(...images)
    },panels.map(p=>p[i]))
    await page.screenshot({path:out+'/'+name+'.jpg',quality:96})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
