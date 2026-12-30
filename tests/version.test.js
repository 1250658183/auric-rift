import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,readdir,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {RELEASE,isCommitSha,createVersion,versionState} from '../shared/version.js'
import {resolveBuildVersion,renderVersionHtml,buildSite} from '../build.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))
const fullSha='0123456789abcdef0123456789abcdef01234567'
const template=await readFile(join(root,'src/index.html'),'utf8')
const noGit=()=>assert.fail('Injected commits must not consult Git')

function gitResult(status,head=fullSha+'\n'){
  const calls=[]
  const git=args=>{
    calls.push(args)
    if(args[0]==='status')return status
    assert.deepEqual(args,['rev-parse','--verify','HEAD'])
    return head
  }
  return {git,calls}
}

function checkLabel(html,version){
  const tags=[...html.matchAll(/<small id="build-version"[^>]*>([^<]*)<\/small>/g)]
  assert.equal(tags.length,1)
  assert.equal(tags[0][1],`v${version.release} · ${version.sha==='development'?'本地开发':version.sha.slice(0,7)}`)
  assert.ok(tags[0][0].includes(`data-release="${version.release}"`))
  assert.ok(tags[0][0].includes(`data-sha="${version.sha}"`))
  assert.ok(html.indexOf('<footer>')<tags[0].index&&tags[0].index<html.indexOf('</footer>'))
  assert.match(html,/<link rel="stylesheet" href="version\.css">/)
}

test('release is separate from protocol and source has a visible development fallback',()=>{
  assert.equal(RELEASE,'0.29.0')
  checkLabel(template,createVersion())
})

test('7–40 hexadecimal characters are accepted, preserving the full SHA in lowercase',()=>{
  for(const sha of ['2caa086','ABCDEF1','a'.repeat(8),fullSha,fullSha.toUpperCase()]){
    assert.equal(isCommitSha(sha),true)
    const version=resolveBuildVersion({commit:sha,git:noGit})
    assert.deepEqual(version,{release:RELEASE,sha:sha.toLowerCase()})
  }
})

test('invalid injected SHAs fail closed, including whitespace, newlines and injection payloads',()=>{
  for(const sha of ['',null,7,{},'a'.repeat(6),'a'.repeat(41),'abcdefg','0xabcdef1',
    ' abcdef1','abcdef1 ','abcdef1\n','abcdef1\r\n','abcdef1;id','$(git rev-parse HEAD)',
    'development','<script>alert(1)</script>','abcdef1" onload="x']){
    assert.equal(isCommitSha(sha),false)
    assert.throws(()=>resolveBuildVersion({commit:sha,git:noGit}),/AURIC_COMMIT/)
  }
  assert.throws(()=>createVersion('<script>'),TypeError)
})

test('without injection only a clean tree can use a real Git HEAD',()=>{
  const {git,calls}=gitResult('')
  assert.deepEqual(resolveBuildVersion({git}),createVersion(fullSha))
  assert.deepEqual(calls,[['status','--porcelain','--untracked-files=normal'],['rev-parse','--verify','HEAD']])
})

test('unstaged, staged, untracked and conflicted local sources are development, never parent HEAD',()=>{
  for(const status of [' M src/main.js\n','M  src/main.js\n','?? shared/version.js\n','UU src/index.html\n']){
    const {git,calls}=gitResult(status)
    assert.deepEqual(resolveBuildVersion({git}),createVersion())
    assert.deepEqual(calls,[['status','--porcelain','--untracked-files=normal']])
  }
})

test('missing Git, unborn HEAD and malformed Git output fall back to development',()=>{
  assert.deepEqual(resolveBuildVersion({git:()=>{throw new Error('not a repository')}}),createVersion())
  assert.deepEqual(resolveBuildVersion({git:args=>{
    if(args[0]==='status')return ''
    throw new Error('unknown HEAD')
  }}),createVersion())
  for(const head of ['', 'parent-head\n','a'.repeat(41)+'\n']){
    assert.deepEqual(resolveBuildVersion({git:gitResult('',head).git}),createVersion())
  }
})

test('generated HTML contains the same release and SHA as its metadata without runtime JavaScript',()=>{
  for(const sha of ['development','2caa086',fullSha]){
    const version=createVersion(sha)
    const html=renderVersionHtml(template,version)
    checkLabel(html,version)
    assert.match(html,/<script type="module" src="game\.js"><\/script>/)
    assert.equal((html.match(/<script\b/g)||[]).length,1)
  }
  for(const version of [{release:'<img src=x>',sha:fullSha},{release:RELEASE,sha:'<script>'},
    {release:RELEASE,sha:'abcdef1\n'},null]){
    assert.throws(()=>renderVersionHtml(template,version),/Invalid version metadata/)
  }
  assert.throws(()=>renderVersionHtml('<footer></footer>',createVersion()),/exactly one/)
  assert.throws(()=>renderVersionHtml(template+template,createVersion()),/exactly one/)
})

test('invalid build injection writes no artifacts',async()=>{
  const outdir=await mkdtemp('/tmp/auric-version-invalid-')
  try{
    await assert.rejects(buildSite({outdir,commit:'not-a-sha',git:noGit}),/AURIC_COMMIT/)
    assert.deepEqual(await readdir(outdir),[])
  }finally{await rm(outdir,{recursive:true,force:true})}
})

for(const injected of [false,true])test(`build emits matching page/JSON and keeps assets (${injected?'injected SHA':'local development'})`,async()=>{
  const outdir=await mkdtemp('/tmp/auric-version-build-')
  try{
    await writeFile(join(outdir,'part-AAAAAAAA.js'),'stale generated chunk')
    const {git,calls}=gitResult(' M src/index.html\n')
    const options=injected?{commit:fullSha,git:noGit}:{git}
    const version=await buildSite({outdir,...options})
    const metadata=JSON.parse(await readFile(join(outdir,'version.json'),'utf8'))
    assert.deepEqual(metadata,createVersion(injected?fullSha:'development'))
    assert.deepEqual(metadata,version)
    checkLabel(await readFile(join(outdir,'index.html'),'utf8'),metadata)
    assert.ok((await readFile(join(outdir,'game.js'),'utf8')).includes(metadata.sha))
    if(!injected)assert.equal(calls.length,1)
    for(const file of ['game.css','quartermaster.css','field-card.css','version.css','mark.svg']){
      assert.deepEqual(await readFile(join(outdir,file)),await readFile(join(root,'src',file)))
    }
    const campCss=await Promise.all(['sanctum','boon-card','awakening','engraving'].map(
      name=>readFile(join(root,'src',name+'.css'),'utf8')))
    assert.equal(await readFile(join(outdir,'sanctum.css'),'utf8'),campCss.join('\n'))
    for(const name of await readdir(join(root,'media')))if(!name.startsWith('.')){
      assert.deepEqual(await readFile(join(outdir,name)),await readFile(join(root,'media',name)))
    }
    const files=await readdir(outdir)
    assert.ok(files.includes('game.js'))
    assert.ok(!files.includes('part-AAAAAAAA.js'))
    const html=await readFile(join(outdir,'index.html'),'utf8')
    const preloads=[...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m=>m[1])
    assert.ok(preloads.includes('game.js'))
    assert.ok(preloads.some(file=>/^part-[A-Z0-9]{8}\.js$/.test(file)))
    for(const file of preloads)assert.ok(files.includes(file))
  }finally{await rm(outdir,{recursive:true,force:true})}
})

test('page, game entry and current deployment must agree on the full identity',()=>{
  const a=createVersion(fullSha),b=createVersion(fullSha.slice(0,-1)+'0')
  assert.equal(versionState(a,a,{...a}),'current')
  assert.equal(versionState(a,b,a),'update')
  assert.equal(versionState(a,b,b),'update')
  assert.equal(versionState(a,a,b),'update')
  assert.equal(versionState(a,a,{...a,release:'0.15.0-p0'}),'update')
  for(const bad of [null,{},false,{...a,sha:'development'},{...a,sha:null},{...a,release:'<b>foo</b>'}]){
    assert.equal(versionState(a,a,bad),'error')
  }
  assert.equal(versionState(createVersion(),createVersion(),a),'local')
})

test('the package and lockfile use the displayed release',async()=>{
  for(const name of ['package.json','package-lock.json']){
    const pkg=JSON.parse(await readFile(join(root,name),'utf8'))
    assert.equal(pkg.version,RELEASE)
    if(pkg.packages)assert.equal(pkg.packages[''].version,RELEASE)
  }
})
