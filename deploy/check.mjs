// Compare the release on disk with the exact bytes returned by the live route.
// Run from a release root, before promotion and again through the public proxy.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {PROTOCOL} from '../shared/rules.js'
import {RELEASE,buildLabel} from '../shared/version.js'

const [base,expected]=process.argv.slice(2)
const files=readdirSync('public').sort()
const read=name=>readFileSync('public/'+name)
const version=JSON.parse(read('version.json'))
const {release,sha}=version
assert.equal(release,RELEASE)
assert.equal(release,JSON.parse(readFileSync('package.json')).version)
assert.match(sha,/^[a-f0-9]{40}$/)
if(expected)assert.equal(sha,expected)
const document=read('index.html').toString()
assert.ok(document.includes('data-release="'+release+'" data-sha="'+sha+'">'+buildLabel(version)+'</small>'),'incorrect build label')
assert.ok(read('game.js').includes(sha),'entry has different build ID')
for(const file of ['game.css','version.css','quartermaster.css','field-card.css','sanctum.css']){
  assert.ok(files.includes(file)&&document.includes('href="'+file+'"'),file)
}
for(const script of files.filter(f=>f.endsWith('.js'))){
  for(const part of read(script).toString().match(/part-[A-Z0-9]{8}\.js/g)||[])assert.ok(files.includes(part),part)
}
if(base!=='--local'){
  async function get(name){
    const response=await fetch(new URL(name,base),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)})
    assert.equal(response.status,200,name)
    return response
  }
  const health=await (await get('health')).json()
  assert.ok(health.ok&&health.game==='auric')
  assert.equal(health.version,PROTOCOL)
  assert.equal(health.sha,sha)
  assert.equal(health.release,release)
  for(const name of ['',...files]){
    const response=await get(name)
    if(['','index.html','version.json'].includes(name))assert.match(response.headers.get('cache-control'),/no-store/)
    if(name.startsWith('part-'))assert.match(response.headers.get('cache-control'),/immutable/)
    assert.ok(read(name||'index.html').equals(Buffer.from(await response.arrayBuffer())),'Different response for '+(name||base))
  }
}
console.log('Verified',base,buildLabel(version),'protocol',PROTOCOL,files.length,'assets')
