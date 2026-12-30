import {sanitizeTree} from '../shared/constellation-tree.js'
import {createServer} from 'node:http'
import {readFileSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {randomInt,randomBytes,createHash} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {performance} from 'node:perf_hooks'
import {Run} from './run.js'
import {PROTOCOL,DT,clamp,beasts,cancelTrigger} from '../shared/rules.js'
import {isSlot,validateLoadout} from '../shared/loot.js'
import {marketAction,claimOffer,smith,lootState,lootRevision} from './loot.js'
import {maps} from '../shared/maps.js'
import {guardians} from '../shared/guardians.js'
import {tierOf} from '../shared/buildcraft.js'
import {sanitizeTuning} from '../shared/disciplines.js'
import {warmNavigation} from './nav.js'
import {enqueue,consume,round} from './inputs.js'
import {compression,send,broadcast} from './transport.js'
import {Transfers} from './assets.js'
import {RELEASE,isCommitSha} from '../shared/version.js'

const types={js:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',json:'application/json',svg:'image/svg+xml',webp:'image/webp',wav:'audio/wav',mp3:'audio/mpeg',woff2:'font/woff2',m4a:'audio/mp4'}
const assets=new Map()
for(const file of readdirSync('public')){
  const mime=types[file.split('.').pop()]
  if(!mime||!/^[a-zA-Z0-9._-]+$/.test(file))continue
  const body=readFileSync('public/'+file)
  const etag='"'+createHash('sha256').update(body).digest('hex').slice(0,20)+'"'
  assets.set('/'+file,{mime,body,etag,zip:mime.startsWith('text')||mime.includes('svg')?gzipSync(body,{level:8}):null})
}
const {release,sha}=JSON.parse(assets.get('/version.json').body)
if(release!==RELEASE||(!isCommitSha(sha)&&(process.env.NODE_ENV==='production'||sha!=='development'))){
  throw Error('Build metadata missing or incompatible. Rebuild the site before starting this service.')
}
const rooms=new Map(),seats=new Map()
const base=process.env.PREFIX||'/'
const transfers=new Transfers(Number(process.env.ASSET_KIB))
const http=createServer((req,res)=>{
  const end=(s,body)=>res.writeHead(s).end(body)
  const path=req.url.split('?')[0]
  if(base!=='/'&&path===base.slice(0,-1)){res.setHeader('Location',base);return end(308)}
  if(!path.startsWith(base)||!['GET','HEAD'].includes(req.method))return end(404)
  const key=path.slice(base.length-1)
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  if(key==='/health'){
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    return end(200,JSON.stringify({game:'auric',version:PROTOCOL,release,sha,ok:true}))
  }
  const a=assets.get(key==='/'?'/index.html':key)
  if(!a)return end(404)
  const immutable=/^\/part-[A-Z0-9]{8}\.js$/.test(key)
  const live=key==='/'||key==='/index.html'||key==='/version.json'
  res.setHeader('Cache-Control',live?'no-cache, no-store':immutable?'public,max-age=31536000,immutable':a.mime.startsWith('text')?'no-cache':'public,max-age=3600')
  res.setHeader('Vary','Accept-Encoding')
  res.setHeader('ETag','W/'+a.etag)
  if(req.headers['if-none-match']==='W/'+a.etag)return end(304)
  res.setHeader('Content-Type',a.mime)
  const gz=a.zip&&/\bgzip\b/.test(req.headers['accept-encoding']||'')
  if(gz)res.setHeader('Content-Encoding','gzip')
  const payload=gz?a.zip:a.body
  res.setHeader('Content-Length',payload.length)
  transfers.serve(req,res,key,payload)
})

const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:compression})
http.on('upgrade',(req,socket,head)=>{
  const o=req.headers.origin,h=req.headers.host
  if(req.url!==base+'stream'||!h||wss.clients.size>=112||o&&o!=='http://'+h&&o!=='https://'+h)return socket.destroy()
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
})
const fail=(ws,message)=>send(ws,{type:'problem',message})
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const hero=h=>[0,1,2].includes(h)?h:0
const number=(n,bound=1)=>Number.isFinite(n)?clamp(n,-bound,bound):0
function newRoom(solo){
  let code
  do{code=Array.from({length:6},()=>chars[randomInt(chars.length)]).join('')}while(rooms.has(code))
  const r=new Run(code,solo)
  r.seats=new Set();rooms.set(code,r)
  return r
}
function elect(r){
  if(!r.online.some(p=>p.id===r.host))r.host=r.online[0]?.id??0
  r.dirty=true
}
function erase(s){
  const {r,p,token}=s
  if(s.ws)s.ws.s=null
  seats.delete(token);r.seats.delete(s)
  r.players=r.players.filter(q=>q!==p)
  elect(r)
  if(!r.players.length)rooms.delete(r.code)
}
function flushCommands(s){
  s.pending=[];s.ahead=0;cancelTrigger(s.p)
}
function attach(ws,s){
  if(s.ws&&s.ws!==ws){s.ws.s=null;s.ws.close(4000)}
  s.ws=ws;ws.s=s;s.p.online=true;s.expire=Infinity
  // Readiness acknowledges this page's first rendered frame. A refresh
  // can replace a ready connection while the other seats are still loading.
  if(s.r.wait)s.p.ready=false
  flushCommands(s);s.last=0;s.p.ack=0;s.inventory=null
  elect(s.r)
  send(ws,{type:'welcome',code:s.r.code,id:s.p.id,token:s.token,solo:s.r.solo})
}
function sendInventory(s,epoch){
  const {p,r,ws}=s
  if(r.phase==='lobby'||ws?.readyState!==1||ws.bufferedAmount>=128000)return
  const dynamic=[p.ammoRescue,p.backgroundReload].some(a=>a?.some(n=>n>0))
  const rev=lootRevision(p),key=`${r.run}:${epoch}:${p.kit}:${rev}:${dynamic?r.campTime??r.t:'idle'}`
  if(key===s.inventory)return
  send(ws,{type:'inventory',run:r.run,epoch,t:r.t,rev,...lootState(p),
    ammoRescue:p.ammoRescue?.slice(),backgroundReload:p.backgroundReload?.slice(),backgroundSpan:p.backgroundSpan?.slice()})
  s.inventory=key
}
function enter(ws,m){
  if(m.version!==PROTOCOL)return fail(ws,'游戏已更新，请刷新页面')
  if(m.type==='resume'){
    const s=seats.get(m.token)
    if(!s||s.expire<Date.now()||s.r.code!==m.code)return fail(ws,'原席位已释放，请重新加入')
    return attach(ws,s)
  }
  let r
  if(m.type==='create'){
    if(rooms.size>=24)return fail(ws,'远征队伍已满，请稍后重试')
    r=newRoom(m.solo===true)
    if(m.hiveTrial===true)r.hiveTrial=true
  }else if(m.type==='join'){
    r=rooms.get(m.code)
    if(!r||r.solo)return fail(ws,'未找到队伍，请确认房间码或让房主重新发链接')
  }else return
  const name=typeof m.name==='string'?m.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,12):''
  const p=r.join(name||'游侠',hero(m.hero),m.loadout,m.tuning,m.tree)
  if(!p)return fail(ws,'四个席位已满，请换一支队伍')
  const token=randomBytes(24).toString('hex')
  const s={p,r,token}
  r.seats.add(s);seats.set(token,s)
  if(m.type==='create'){r.tier=tierOf(m.tier);r.hard=r.tier>0}
  attach(ws,s)
}
function receive(ws,m){
  if(!m||typeof m.type!=='string')return
  if(m.type==='ping')return send(ws,{type:'pong',t:number(m.t,1e12),version:PROTOCOL})
  const s=ws.s
  if(m.type==='leave'){if(s)erase(s);return send(ws,{type:'bye'})}
  if(!s)return enter(ws,m)
  const {p,r}=s
  const leader=p.id===r.host
  if(['lobby','won','lost'].includes(r.phase)){
    if(m.type==='difficulty'&&leader&&r.phase==='lobby'){r.tier=tierOf(m.tier);r.hard=r.tier>0;r.dirty=true}
    if(m.type==='hero'){p.hero=hero(m.hero);r.dirty=true}
    if(m.type==='loadout'&&!r.hiveTrial)p.startingKit=validateLoadout(m.loadout)
    if(m.type==='tree')p.startingTree=sanitizeTree(m.tree)
    if(m.type==='tuning')p.startingTuning=sanitizeTuning(m.id)
    if(m.type==='start'&&leader){
      r.start(m.tier===undefined?r.tier:tierOf(m.tier))
      readyRoom(r)
    }
    return
  }
  if(m.type==='campReady'){
    // Mid-zone and post-boss camps share an epoch, but never a draft.
    if(m.run===r.run&&m.epoch===r.epoch&&m.rev===p.offerRev)r.setCampReady(p,m.ready)
    return
  }
  if(m.type==='choice'||m.type==='reroll'){
    // Draft revisions are seat-local and independent of weapon kit changes.
    if(m.run!==r.run||m.epoch!==r.epoch||m.rev!==p.offerRev||r.phase!=='forge'||
      !p.online||!Number.isFinite(p.hp)||p.hp<=0||r.paused||r.wait||p.choice!==null||!r.visitedCamp(p))return
    if(m.type==='reroll')r.reroll(p,m.paid===true)
    else r.choose(p,m.n,m.route,m.etch,m.skip===true,m.hive,m.fork,m.stay)
    return
  }
  if(m.type==='ready'&&r.wait&&m.epoch===r.epoch){
    if(!r.chooseFavor(p,m.favor))return
    if(r.tier>=2&&r.act===0&&!r.online.some(q=>q.ready))r.waitStart=performance.now()
    p.ready=true;r.dirty=true;return
  }
  if(m.type==='pause'&&r.solo&&r.phase==='play'&&!r.wait){r.paused=m.pause===true;flushCommands(s);r.dirty=true;return}
  if(m.type==='mark'&&m.epoch===r.epoch){
    r.mark(p,number(m.yaw,1e5),number(m.pitch,1.48),m.at)
    return
  }
  if(m.epoch!==r.epoch||m.kit!==p.kit||r.wait)return
  if(m.type==='relic'){
    if(m.run!==r.run||r.paused||!p.hp)return
    const accepted=m.action==='share'?r.shareRelic(p,m.boon,m.rank):r.claimRelic(p,m.id,m.boon,m.confirm)
    if(accepted)r.dirty=true
    return
  }
  if(m.type==='claim'||m.type==='smith'||m.type==='market'){
    if(m.type==='smith'&&m.action==='recast')return
    // Inventory swaps, ground drops and sharing also work outside camp.
    if((m.type==='smith'||m.type==='market'&&['buy','refresh','recast','accept','keep'].includes(m.action))&&
      !r.visitedCamp(p))return
    if((m.run!==undefined&&m.run!==r.run)||r.paused||!p.online||!Number.isFinite(p.hp)||p.hp<=0)return
    const kit=p.kit,accepted=m.type==='market'?marketAction(r,p,m):m.type==='claim'?claimOffer(r,p,m.id,m.slot):smith(r,p,m.action,m.slot,m.other,m.mode)
    if(accepted){if(p.kit!==kit)flushCommands(s);r.dirty=true}
    return
  }
  if((r.phase!=='play'&&r.phase!=='forge')||r.paused||m.type!=='commands'||!Array.isArray(m.cmd))return
  // A late batch sent before departure must not fire in the next fight.
  if(m.phase!==undefined&&m.phase!==r.phase)return
  for(const c of m.cmd.slice(0,7)){
    if(!c||!Number.isSafeInteger(c.n)||c.n<=s.last)continue
    const q={n:c.n,f:number(c.f),r:number(c.r),yaw:number(c.yaw,1e5),pitch:number(c.pitch,1.48),gun:isSlot(c.gun)?c.gun:undefined}
    s.last=c.n
    for(const k of ['fire','held','skill','jump','dash','reload','use','interact','ads','alt','release','tactic','ultimate'])q[k]=c[k]===true
    if(q.jump&&(c.pad===0||c.pad===1||c.pad===2))q.pad=c.pad
    if((q.fire||q.alt||q.release)&&Number.isFinite(c.at))q.at=c.at
    enqueue(s.pending,q)
  }
}
function readyRoom(r){
  r.wait=true;r.epoch=(r.epoch||0)+1;r.waitStart=performance.now()
  for(const s of r.seats){flushCommands(s);s.p.ready=false}
  r.dirty=true
}
wss.on('connection',ws=>{
  ws.count=0;ws.last=Date.now();ws.missedPongs=0
  ws.on('error',()=>ws.terminate())
  ws.on('pong',()=>ws.missedPongs=0)
  ws.on('message',(data,binary)=>{
    if(Date.now()-ws.last>=1000){ws.count=0;ws.last=Date.now()}
    if(binary||++ws.count>135)return ws.close(1008)
    let m
    try{m=JSON.parse(data.toString())}catch{return ws.close(1007)}
    receive(ws,m)
  })
  ws.on('close',()=>{
    const s=ws.s
    if(!s)return
    s.ws=null;s.p.online=false;s.expire=Date.now()+60000;flushCommands(s)
    // Clear even when all seats are offline and simulation is suspended.
    if((s.r.hiveTrial||s.p.hive)&&s.r.weaponEffects)s.r.weaponEffects=s.r.weaponEffects.filter(f=>f.p!==s.p||f.gun!==12)
    elect(s.r)
  })
})
setInterval(()=>{
  for(const ws of wss.clients){
    if(ws.missedPongs>=2){ws.terminate();continue}
    ws.missedPongs++;ws.ping()
  }
},10000).unref()
let tick=0
function advance(){
  tick++
  let active=0
  for(const r of rooms.values()){
    for(const s of r.seats)if(!s.ws&&s.expire<Date.now())erase(s)
    const online=r.online
    if(!online.length)continue
    const phase=r.phase
    if(r.wait){
      if(online.every(p=>p.ready)||!r.solo&&online.some(p=>p.ready)&&performance.now()-r.waitStart>=18000){
        r.wait=false;r.dirty=true
        for(const p of r.players){
          r.chooseFavor(p)
          if(!p.ready)p.inv=6
        }
      }
    }else if(phase==='play'||phase==='forge'){
      const cmds=new Map()
      for(const s of r.seats)if(s.ws&&s.pending.length)cmds.set(s.p.id,consume(s))
      r.step(cmds)
      if(phase!==r.phase){
        if(r.phase==='play'&&r.group===1)readyRoom(r)
        for(const s of r.seats)flushCommands(s)
        r.dirty=true
      }
    }
    const period=r.phase==='play'&&!r.paused&&!r.wait?3:r.phase==='forge'?4:30
    if(period===3)active+=online.length
    if(!r.dirty&&tick%period)continue
    const state=r.snapshot()
    if(r.phase==='play'&&!r.wait&&!r.paused)r.remember()
    state.wait=!!r.wait;state.epoch=r.epoch||0
    const frame=JSON.stringify(state,round)
    for(const s of r.seats)sendInventory(s,state.epoch)
    broadcast(r.seats,frame)
    r.dirty=false;r.events=[]
  }
  transfers.players=active
}
for(const map of maps)warmNavigation(map,[beasts.hound.r,beasts.guard.r,beasts.wing.r,beasts.ray.r,guardians[map.index].r])
let due=performance.now()
function pump(){
  const now=performance.now()
  for(let n=0;n<5&&due<=now;n++){advance();due+=DT*1000}
  if(due<now)due=now+DT*1000
  setTimeout(pump,Math.max(1,due-performance.now()))
}
pump()
http.listen(Number(process.env.PORT||18430),process.env.HOST||'127.0.0.1',()=>console.log('Auric Rift',http.address(),base))
