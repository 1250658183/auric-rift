import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Cinema} from '../src/cinema.js'
import {cinemaGrades,cinemaGrade,gradeWeight,gradeColor,contourAmount,gradeShader} from '../src/cinema-grade.js'

const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`)
function renderer(hdr=true,toneMapping=T.NoToneMapping){
  return {
    toneMapping,toneMappingExposure:.8,outputColorSpace:T.SRGBColorSpace,shadowMap:{enabled:true},ratio:1,calls:[],
    getContext:()=>({getExtension:()=>hdr,getInternalformatParameter:()=>[4]}),
    getPixelRatio(){return this.ratio},setPixelRatio(v){this.ratio=v},setSize(){},
    setRenderTarget(v){this.target=v},clear(){},
    render(scene,camera){this.calls.push({scene,camera,target:this.target,exposure:this.toneMappingExposure})}
  }
}
function setup(mode='high',hdr=true,toneMapping){
  const r=renderer(hdr,toneMapping),cinema=new Cinema(r),prior=globalThis.devicePixelRatio
  globalThis.devicePixelRatio=1.5
  try{cinema.size(320,180,mode)}finally{
    if(prior===undefined)delete globalThis.devicePixelRatio
    else globalThis.devicePixelRatio=prior
  }
  const camera=new T.PerspectiveCamera(72,16/9,.05,280)
  camera.updateMatrixWorld()
  return {r,cinema,camera,world:new T.Scene(),env:{sunDir:new T.Vector3(-.5,1,-.3).normalize()}}
}

test('four regional grades have distinct, correctly directed diffuse identities',()=>{
  assert.deepEqual(cinemaGrades.map(g=>g.name),['砂金','潮青','炉红','星夜'])
  for(const grey of [.04,.18,.32,.60]){
    const colors=cinemaGrades.map((_,zone)=>gradeColor([grey,grey,grey],zone).map(v=>v/grey))
    for(let a=0;a<4;a++)for(let b=a+1;b<4;b++)assert.ok(distance(colors[a],colors[b])>.04,`${grey}: ${a}/${b}`)
    const [sand,tide,forge,night]=colors
    assert.ok(sand[0]>sand[1]&&sand[1]>sand[2])
    assert.ok(Math.min(tide[1],tide[2])>tide[0]+.06&&Math.abs(tide[1]-tide[2])<.08)
    assert.ok(forge[0]/forge[1]>sand[0]/sand[1]+.04)
    assert.ok(night[2]>night[1]&&night[1]>night[0])
  }
})
test('profiles are immutable, finite and restrained; invalid zones fall back safely',()=>{
  assert.ok(Object.isFrozen(cinemaGrades))
  for(const g of cinemaGrades){
    assert.ok(Object.isFrozen(g)&&Object.isFrozen(g.shade)&&Object.isFrozen(g.light)&&Object.isFrozen(g.beam))
    for(const v of [...g.shade,...g.light])assert.ok(Number.isFinite(v)&&v>=.88&&v<=1.12)
    for(const v of g.beam)assert.ok(Number.isFinite(v)&&v>=0&&v<=1)
    assert.ok(g.scatter>=.08&&g.scatter<=.2)
    assert.ok(g.contour>0&&g.contour<=.08)
    assert.ok(g.exposure>=.95&&g.exposure<=1.02)
  }
  for(const zone of [undefined,null,NaN,Infinity,-1,4,1.5,'1']){
    assert.equal(cinemaGrade(zone),cinemaGrades[0])
    assert.deepEqual(gradeColor([.2,.2,.2],zone),gradeColor([.2,.2,.2],0))
  }
})
test('linear HDR grading stays finite, bounded and unclipped over an RGB lattice',()=>{
  const levels=[0,.02,.12,.35,.65,.9,1,2,8]
  for(const r of levels)for(const g of levels)for(const b of levels){
    const c=[r,g,b],weight=gradeWeight(c)
    assert.ok(Number.isFinite(weight)&&weight>=0&&weight<=1)
    for(let zone=0;zone<4;zone++){
      const out=gradeColor(c,zone)
      for(let i=0;i<3;i++){
        assert.ok(Number.isFinite(out[i])&&out[i]>=0)
        assert.ok(out[i]>=c[i]*.88-1e-12&&out[i]<=c[i]*1.12+1e-12)
      }
      if(Math.max(...c)>=.98)assert.deepEqual(out,c)
    }
  }
  assert.deepEqual(gradeColor([0,0,0],3),[0,0,0])
  assert.equal(gradeWeight([.3,.3,.3]),1)
})
test('danger red, gold, aqua and violet weakpoints retain their linear RGB and contour readability',()=>{
  const cues=[0xff4426,0xff1539,0xff2652,0xffb646,0x5dfff5,0xb962ff,0xb5fff0,0xfff3bd]
  for(const hex of cues){
    const c=new T.Color(hex).toArray()
    assert.equal(gradeWeight(c),0,hex.toString(16))
    for(let zone=0;zone<4;zone++){
      assert.deepEqual(gradeColor(c,zone),c)
      assert.equal(contourAmount(10,[10,30,10,10],zone,gradeWeight(c)),0)
    }
  }
  for(const c of [[.42,.04,.02],[.03,.45,.4],[.48,.22,.02],[.25,.04,.4]]){
    assert.equal(gradeWeight(c),0)
    for(let zone=0;zone<4;zone++)assert.deepEqual(gradeColor(c,zone),c)
  }
})
test('depth contours only darken foreground discontinuities slightly and fade with distance',()=>{
  for(let zone=0;zone<4;zone++){
    assert.equal(contourAmount(10,[10,10,10,10],zone),0)
    assert.equal(contourAmount(10,[9.5,10.5,9.7,10.3],zone),0)
    assert.equal(contourAmount(10,[5,10,10,10],zone),0)
    assert.equal(contourAmount(10,[10,10.02,10,10],zone),0)
    assert.equal(contourAmount(65,[65,280,65,65],zone),0)
    assert.equal(contourAmount(280,[280,280,280,280],zone),0)
    const near=contourAmount(10,[10,30,10,10],zone),far=contourAmount(40,[40,80,40,40],zone)
    assert.ok(near>0&&near<=.08&&far>0&&far<near)
    close(contourAmount(10,[10,30,10,10],zone,1,.85),near*.85)
    for(const z of [.05,1,10,20,40,64,65,280])for(const d of [0,.01,1,20,280]){
      const ink=contourAmount(z,[z,z+d,z,z],zone)
      assert.ok(Number.isFinite(ink)&&ink>=0&&ink<=cinemaGrades[zone].contour)
      assert.ok(1-ink>=.92)
    }
  }
})
for(const hdr of [true,false])test(`${hdr?'HDR':'byte fallback'} uses existing quarter-size passes and one final composite`,()=>{
  const {r,cinema,camera,world,env}=setup('ultra',hdr)
  assert.equal(cinema.frame.texture.type,hdr?T.HalfFloatType:T.UnsignedByteType)
  assert.equal(cinema.sm.width,Math.ceil(cinema.frame.width/4))
  assert.equal(cinema.sm.height,Math.ceil(cinema.frame.height/4))
  assert.equal(cinema.tmp.width,cinema.sm.width)
  assert.equal(cinema.frame.samples,4)
  camera.near=.1;camera.far=400;camera.updateProjectionMatrix()
  for(let zone=0;zone<4;zone++){
    r.calls=[];cinema.draw(world,camera,env,zone)
    assert.deepEqual(r.calls.map(c=>c.target),[cinema.frame,cinema.sm,cinema.tmp,cinema.sm,null])
    assert.deepEqual(cinema.u.gradeShade.value.toArray(),cinemaGrades[zone].shade)
    assert.deepEqual(cinema.u.gradeLight.value.toArray(),cinemaGrades[zone].light)
    assert.deepEqual(cinema.u.beamTint.value.toArray(),cinemaGrades[zone].beam)
    assert.equal(cinema.u.scatter.value,cinemaGrades[zone].scatter)
    assert.equal(cinema.u.contour.value,cinemaGrades[zone].contour)
    assert.deepEqual(cinema.u.cameraClip.value.toArray(),[.1,400])
    assert.equal(r.toneMappingExposure,.8)
    assert.equal(r.outputColorSpace,T.SRGBColorSpace)
    assert.equal(r.toneMapping,T.NoToneMapping)
  }
  cinema.scale=.68;cinema.apply();cinema.draw(world,camera,env,3)
  close(cinema.u.texel.value.x,1/cinema.frame.width)
  close(cinema.u.texel.value.y,1/cinema.frame.height)
  assert.equal(cinema.sm.width,Math.ceil(cinema.frame.width/4))
  assert.equal(cinema.u.contour.value,cinemaGrades[3].contour)
})
test('composite embeds the tested grade, uses one-texel contours and retains original color output',()=>{
  const {cinema}=setup(),shader=cinema.final.fragmentShader
  assert.ok(shader.includes(gradeShader))
  assert.match(shader,/gradeWeight\(c\)/)
  assert.match(shader,/roll\(gradeColor\(c,gradeMask\)\*1\.04\)/)
  assert.match(shader,/depthContour\(z,depths\)\*contour\*shadow\*gradeMask/)
  assert.match(shader,/zAt\(st-vec2\(texel\.x,0\.\)\)/)
  assert.match(shader,/clamp\(p,texel\*\.5,vec2\(1\.\)-texel\*\.5\)/)
  assert.match(shader,/cameraClip\.x\*cameraClip\.y/)
  assert.equal((shader.match(/#include <colorspace_fragment>/g)||[]).length,1)
  assert.doesNotMatch(shader,/#include <tonemapping_fragment>|sampler3D|lutTex/)
  assert.match(shader,/cavity\(/)
  assert.match(shader,/texel\*dir\*\.61/)
})
for(const mode of ['low','auto'])test(`${mode} basic path has no postprocessing and restores exposure before hands`,()=>{
  const {r,cinema,camera,world,env}=setup(mode,true,T.ACESFilmicToneMapping)
  if(mode==='auto'){cinema.basic=true;cinema.apply()}
  r.outputColorSpace=T.LinearSRGBColorSpace
  assert.equal(cinema.frame.width,1);assert.equal(cinema.sm.width,1);assert.equal(cinema.tmp.width,1)
  cinema.pass=()=>assert.fail('basic mode must not run a postprocessing pass')
  for(let zone=0;zone<4;zone++){
    r.calls=[];cinema.draw(world,camera,env,zone)
    assert.equal(r.calls.length,1);assert.equal(r.calls[0].target,null)
    assert.equal(r.calls[0].scene,world)
    close(r.calls[0].exposure,.8*cinemaGrades[zone].exposure)
    assert.equal(r.toneMappingExposure,.8)
    assert.equal(r.toneMapping,T.ACESFilmicToneMapping)
    assert.equal(r.outputColorSpace,T.LinearSRGBColorSpace)
    r.render(new T.Scene(),new T.PerspectiveCamera())
    assert.equal(r.calls[1].exposure,.8)
  }
})
test('untonemapped low keeps the native world palette and original renderer settings',()=>{
  const {r,cinema,camera,world,env}=setup('low')
  for(let zone=0;zone<4;zone++){
    cinema.draw(world,camera,env,zone)
    assert.equal(r.calls.at(-1).exposure,.8)
    assert.equal(r.toneMapping,T.NoToneMapping)
    assert.equal(r.outputColorSpace,T.SRGBColorSpace)
  }
})
test('low restores exposure even when rendering fails',()=>{
  const {r,cinema,camera,world,env}=setup('low',true,T.ACESFilmicToneMapping)
  r.render=()=>{throw new Error('lost context')}
  assert.throws(()=>cinema.draw(world,camera,env,3),/lost context/)
  assert.equal(r.toneMappingExposure,.8)
  assert.equal(r.toneMapping,T.ACESFilmicToneMapping)
  assert.equal(r.outputColorSpace,T.SRGBColorSpace)
})
test('returning from automatic basic mode refreshes region uniforms without leaking exposure',()=>{
  const {r,cinema,camera,world,env}=setup('auto',true,T.ACESFilmicToneMapping)
  cinema.draw(world,camera,env,0)
  cinema.basic=true;cinema.apply();r.calls=[];cinema.draw(world,camera,env,2)
  assert.equal(r.calls.length,1)
  cinema.basic=false;cinema.scale=.68;cinema.apply();r.calls=[];cinema.draw(world,camera,env,1)
  assert.equal(r.calls.length,5)
  assert.deepEqual(cinema.u.gradeShade.value.toArray(),cinemaGrades[1].shade)
  assert.equal(r.toneMappingExposure,.8)
})

test('WebGL composite produces distinct regions while preserving red and weakpoint pixels',{
  skip:!process.env.CINEMA_GPU_TEST,timeout:30000
},async()=>{
  const {build}=await import('esbuild'),{chromium}=await import('playwright-core')
  const bundle=await build({stdin:{contents:"export * as T from 'three';export {Cinema} from './src/cinema.js'",resolveDir:new URL('..',import.meta.url).pathname},bundle:true,format:'iife',globalName:'CinemaHarness',write:false})
  const browser=await chromium.launch({headless:process.platform!=='darwin',...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:process.platform==='darwin'?['--use-gl=angle','--use-angle=metal','--enable-gpu','--disable-software-rasterizer']:['--enable-gpu']})
  const errors=[]
  try{
    const page=await browser.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.setContent('<canvas></canvas>')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const pixels=await page.evaluate(()=>{
      const {T,Cinema}=CinemaHarness
      const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),preserveDrawingBuffer:true})
      const context=r.getContext(),debug=context.getExtension('WEBGL_debug_renderer_info')
      const renderer=String(context.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:context.RENDERER))
      const cinema=new Cinema(r),world=new T.Scene(),camera=new T.PerspectiveCamera(72,1,.05,280)
      camera.position.z=3;camera.updateMatrixWorld()
      const mat=new T.MeshBasicMaterial(),mesh=new T.Mesh(new T.PlaneGeometry(20,20),mat)
      world.add(mesh)
      const env={sunDir:new T.Vector3(0,1,-.1).normalize()},rows=[]
      cinema.size(64,64,'high')
      for(const scale of [1,.68]){
        cinema.scale=scale;cinema.apply()
        for(const color of [[.3,.3,.3],[.42,.04,.02],[.03,.45,.4],[.48,.22,.02],[.25,.04,.4]]){
          mat.color.setRGB(...color)
          const regions=[]
          for(let zone=0;zone<4;zone++){
            cinema.draw(world,camera,env,zone)
            const gl=r.getContext(),pixel=new Uint8Array(4)
            gl.readPixels(gl.drawingBufferWidth/2,gl.drawingBufferHeight/2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
            regions.push(Array.from(pixel).slice(0,3))
          }
          rows.push(regions)
        }
      }
      const texture=sample=>{
        const data=new Float32Array(64*64*4)
        for(let y=0;y<64;y++)for(let x=0;x<64;x++)data.set(sample(x),(y*64+x)*4)
        const tex=new T.DataTexture(data,64,64,T.RGBAFormat,T.FloatType)
        tex.needsUpdate=true
        return tex
      }
      const depth=texture(x=>{
        const z=x<32?10:20,d=(280-.05*280/z)/(280-.05)
        return [d,d,d,1]
      }),glow=texture(()=>[0,0,0,0]),contours=[]
      cinema.u.texel.value.set(1/64,1/64)
      cinema.u.depthTex.value=depth;cinema.u.glowTex.value=glow
      for(const color of [[.3,.3,.3],[.42,.04,.02]]){
        const scene=texture(()=>[...color,1]),pair=[]
        cinema.u.sceneTex.value=scene
        for(const ink of [0,.075]){
          cinema.u.contour.value=ink;cinema.pass(cinema.final,null)
          const gl=r.getContext(),row=new Uint8Array(64*4)
          gl.readPixels(0,32,64,1,gl.RGBA,gl.UNSIGNED_BYTE,row)
          pair.push(Array.from(row))
        }
        contours.push(pair);scene.dispose()
      }
      depth.dispose();glow.dispose();r.dispose()
      return {rows,contours,renderer}
    })
    if(process.platform==='darwin'){
      assert.match(pixels.renderer,/ANGLE.*Metal/i)
      assert.doesNotMatch(pixels.renderer,/SwiftShader|llvmpipe|software/i)
    }
    assert.deepEqual(errors,[])
    for(const index of [0,5]){
      const regions=pixels.rows[index]
      for(let a=0;a<4;a++)for(let b=a+1;b<4;b++)assert.ok(distance(regions[a],regions[b])>2,JSON.stringify(regions))
      for(let cue=1;cue<5;cue++)for(let zone=1;zone<4;zone++)assert.deepEqual(pixels.rows[index+cue][zone],pixels.rows[index+cue][0])
    }
    const [plain,outlined]=pixels.contours[0],changed=[]
    for(let x=0;x<64;x++){
      const delta=plain.slice(x*4,x*4+3).map((v,i)=>v-outlined[x*4+i])
      assert.ok(delta.every(v=>v>=0&&v<=12),'contour must remain subtle')
      if(delta.some(v=>v>0))changed.push(x)
    }
    assert.deepEqual(changed,[31],'only the one-texel foreground rim is outlined')
    assert.deepEqual(pixels.contours[1][0],pixels.contours[1][1],'red depth edges are not darkened')
  }finally{await browser.close()}
})
