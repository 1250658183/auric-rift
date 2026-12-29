// Enter an existing room through the browser while its host is in midair.
// Uses the normal invitation flow, movement, and choice commands throughout.
import {WebSocket} from 'ws'
import {chromium} from 'playwright-core'
import {setTimeout as wait} from 'node:timers/promises'
import {once} from 'node:events'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {PROTOCOL,dist,free,padAt} from '../shared/rules.js'
import {maps,ground} from '../shared/maps.js'
import {pilot,preferred} from './pilot.js'
import {atCamp,campPilot} from './camp-pilot.js'

const base=new URL(process.env.GAME_URL||'http://127.0.0.1:18430/rift/')
const out=process.env.OUT||'proof/join-air'
mkdirSync(out,{recursive:true})
const url=new URL('stream',base);url.protocol=base.protocol==='https:'?'wss:':'ws:'
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--enable-gpu','--no-proxy-server','--disable-background-networking','--disable-sync','--disable-background-timer-throttling']})
const host=new WebSocket(url,{origin:base.origin})
const send=q=>{if(host.readyState===1)host.send(JSON.stringify(q))}
const errors=[]
let code,id,s,me,driver,sequence=0,guest,first,latest,blessing,departed=false
async function until(ok,ms=9000){
  const end=performance.now()+ms
  while(performance.now()<end){
    assert.deepEqual(errors,[])
    if(ok())return
    await wait(25)
  }
  throw Error('Timed out '+ok+' during '+[s?.phase,s?.time,s?.group].join('/'))
}
try{
  host.on('message',raw=>{
    const m=JSON.parse(raw)
    if(m.type==='welcome'){code=m.code;id=m.id}
    if(m.type==='problem')errors.push(m.message)
    if(m.type!=='state')return
    s=m;me=s.players.find(q=>q.id===id)
    if(s.wait&&!me.ready)send({type:'ready',epoch:s.epoch})
    if(s.phase==='forge'&&atCamp(s,me)){
      const draft={run:s.run,epoch:s.epoch,rev:me.offerRev}
      if(me.choice===null&&blessing===undefined){
        blessing=preferred(me)
        send({type:'choice',...draft,n:blessing,stay:true})
      }else if(me.choice===blessing&&!me.campReady&&!departed){
        send({type:'campReady',...draft,ready:true})
        departed=true
      }
    }
  })
  await once(host,'open')
  send({type:'create',version:PROTOCOL,name:'领航',hero:0})
  await until(()=>!!code)
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const m=JSON.parse(payload)
    if(m.type==='welcome')guest=m.id
    if(m.type==='problem')errors.push(m.message)
    if(m.type==='state'&&guest){first??=m;latest=m}
  }))
  const link=new URL(base)
  link.searchParams.set('room',code)
  await page.goto(link.href)
  await page.getByText('服务器在线').waitFor({state:'attached'})
  assert.equal(await page.inputValue('#code'),code)
  await page.fill('#name','随风')
  send({type:'start'})
  driver=setInterval(()=>{
    if(!me?.hp||s.wait)return
    if(s.phase==='forge'){
      if(!atCamp(s,me))send({type:'commands',epoch:s.epoch,kit:me.kit,
        cmd:[campPilot(s,me,++sequence),campPilot(s,me,++sequence)]})
      return
    }
    if(s.phase!=='play')return
    const cmd=[]
    for(let j=0;j<2;j++){
      const c=pilot(s,me,++sequence,true)
      if(c.jump)c.pad=padAt(me,maps[s.zone])?.site??0
      cmd.push(c)
    }
    send({type:'commands',epoch:s.epoch,kit:me.kit,cmd})
  },1000/30)
  await until(()=>me.flight&&me.y>16,95000)
  assert.ok(departed&&me.mods[blessing]===1,'flight must follow a claimed blessing and explicit departure')
  console.log('Host in flight',me.flight,'height',me.y,'site',s.site)
  await page.click('#confirm')
  await until(()=>!!first)
  const leader=first.players.find(q=>q.id===id),p=first.players.find(q=>q.id===guest)
  assert.ok(leader.flight&&!p.flight&&p.hp&&p.inv>0)
  const m=maps[first.zone],pad=m.pads[leader.flight-1],distance=dist(p,pad)
  assert.ok(distance>1.98&&distance<3.7,'join at destination')
  assert.ok(free(p.x,p.z,.4,m,p.y)&&Math.abs(p.y-ground(m,p.x,p.z))<.02)
  assert.deepEqual(p.mods,leader.mods)
  assert.equal(p.rank,leader.rank)
  await page.locator('#play').waitFor()
  await page.keyboard.down('Tab')
  await page.locator('#play.chart').waitFor()
  await page.screenshot({path:out+'/arrive.jpg',quality:92})
  await page.keyboard.up('Tab')
  await page.locator('#play.chart').waitFor({state:'detached'})
  await page.mouse.click(626,360)
  await page.mouse.down()
  await until(()=>latest.players.some(q=>q.id===guest&&q.shots>0))
  await page.mouse.up()
  await until(()=>s.players.some(q=>q.id===guest&&q.shots>0)&&!me.flight)
  await page.screenshot({path:out+'/joined.jpg',quality:92})
  assert.deepEqual(errors,[])
  console.log('Guest beside destination',+distance.toFixed(2),'m. Same blessing and rank. Cross-client shooting confirmed.')
}finally{
  clearInterval(driver)
  send({type:'leave'});host.close()
  await browser.close()
}
