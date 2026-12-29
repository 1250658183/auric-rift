// Compare the published build including the lazy module with the reviewed
// local files. Ignore any still-served chunks from the previous release.
import {readFileSync} from 'node:fs'
import {scripts} from '../deploy/chunks.mjs'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
const initial=scripts('public',false)
const all=scripts()
const files=[...all,'game.css','version.css','quartermaster.css','field-card.css','sanctum.css','index.html','mark.svg','version.json']
const landing=readFileSync('public/index.html','utf8')
const preloads=[...landing.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m=>m[1])
assert.ok(initial.length<all.length,'renderer and secondary screens must load separately')
assert.deepEqual(initial.sort(),[...preloads].sort())
const total=preloads.reduce((size,f)=>size+gzipSync(readFileSync('public/'+f)).length,0)
console.log('Initial compressed JavaScript:',total,'bytes')
assert.ok(total<64000)
for(const file of files){
  const path=new URL(file,base)
  const r=await fetch(path,{signal:AbortSignal.timeout(20000)})
  assert.equal(r.status,200,file)
  const data=Buffer.from(await r.arrayBuffer())
  assert.ok(readFileSync('public/'+file).equals(data),file)
  if(file.endsWith('.js'))assert.match(r.headers.get('content-type'),/javascript/)
  const cache=r.headers.get('cache-control')
  if(file.startsWith('part-'))assert.match(cache,/immutable/)
  else if(file!=='mark.svg')assert.match(cache,/no-cache/)
  const etag=r.headers.get('etag')
  assert.ok(etag)
  const unchanged=await fetch(path,{method:'HEAD',headers:{'If-None-Match':etag},signal:AbortSignal.timeout(8000)})
  assert.equal(unchanged.status,304,file)
  console.log(file,createHash('sha256').update(data).digest('hex'))
}
console.log('Page, styles, modules and revalidation match')
