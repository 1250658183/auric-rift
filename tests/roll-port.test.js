// Exercise the shell branches with private paths and no access to service,
// deployment or network tools. Only plain local text utilities are on PATH.
import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,mkdirSync,readFileSync,realpathSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const read=path=>readFileSync(path,'utf8')
const deploy=name=>read(new URL('../deploy/'+name,import.meta.url))
const unit=p=>p===18430?'auric-rift':'auric-rift-'+p
const third={AURIC_STANDBY_PORT:'18433'}
const mocks=`
trace(){ echo "$*" >> "$LOG"; }
readlink(){ echo "$OLD"; }
install(){ trace install "$3"; cat "$2" > "$3"; }
ln(){ candidate=$2; }
mv(){
  if [ "$1" = -Tf ]; then trace pick "$candidate"; else cat "$1" > "$2"; fi
}
ss(){
  case "$*" in
    *":$SS_ERROR )"*) return 1 ;;
    *-Hlnt*":$LISTEN )"*|*established*":$LIVE )"*) echo socket ;;
  esac
}
systemctl(){
  if [ "$1" != show ]; then trace "$@"; return 0; fi
  path=$UNITS/$2.service
  case "$4" in
    LoadState) if [ -f "$path" ]; then echo loaded; else echo not-found; fi ;;
    ActiveState) echo "$ACTIVE" ;;
    FragmentPath) echo "$path" ;;
    DropInPaths) echo "$EXTRAS" ;;
    WorkingDirectory) sed -n 's/^WorkingDirectory=//p' "$path" ;;
    *) return 1 ;;
  esac
}
seq(){ echo 1; }
sleep(){ :; }
nginx(){ trace nginx; }
sha256sum(){ cat; }
curl(){
  case "$*" in *version.json) echo old ;; *) echo '{"ok":true}' ;; esac
}
node(){
  if [ "$1" = deploy/check.mjs ]; then trace check "$2"; test "$2" != "$FAIL"; fi
}
`

function fixture(t,previous=18431){
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'auric-roll-')))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const old=dir+'/releases/old',next=dir+'/releases/next',bin=dir+'/bin',units=dir+'/units'
  for(const path of [old+'/deploy',old+'/public',next+'/deploy',bin,units])mkdirSync(path,{recursive:true})
  for(const name of ['dirname','cat','cmp','sed','grep']){
    const path=['/usr/bin/','/bin/'].map(s=>s+name).find(existsSync)
    symlinkSync(path,bin+'/'+name)
  }
  const path=p=>units+'/'+unit(p)+'.service'
  const service=deploy('auric-rift.service').replaceAll('/opt/auric-rift',dir)
  const render=(p,wd=old)=>service.replace(dir+'/current',wd).replace('PORT=18430','PORT='+p)
  writeFileSync(next+'/deploy/auric-rift.service',service)
  writeFileSync(path(previous),previous===18430?service:render(previous))
  writeFileSync(next+'/deploy/route.conf',deploy('route.conf'))
  writeFileSync(old+'/deploy/route.conf',deploy('route.conf').replace(':18430;',':'+previous+';'))
  writeFileSync(old+'/public/version.json','old\n')
  symlinkSync(old,dir+'/current')
  writeFileSync(dir+'/nginx.conf','include '+dir+'/current/deploy/route.conf;\n')
  const script=deploy('roll.sh').replaceAll('/opt/auric-rift',dir).replaceAll('/opt/starfall-survivors',dir)
    .replaceAll('/etc/systemd/system',units).replaceAll('/usr/bin/nginx','nginx')
  assert.doesNotMatch(script,/\/(?:opt|usr|etc)\//)
  function run(action,env={},status=0){
    const log=dir+'/actions'
    writeFileSync(log,'')
    const result=spawnSync('/bin/sh',['-c',mocks+script,'deploy/roll.sh',action],{
      cwd:next,encoding:'utf8',timeout:5000,
      env:{PATH:bin,LOG:log,OLD:old,UNITS:units,PORT:'18433',SS_ERROR:'',LIVE:'',LISTEN:'',ACTIVE:'inactive',EXTRAS:'',FAIL:'',...env}
    })
    assert.equal(result.status,status,[result.error,result.stderr,result.stdout,read(log)].join('\n'))
    return read(log)
  }
  return {run,path,render,old,next}
}

for(const [previous,standby,env] of [[18430,18431],[18431,18432],[18432,18431],[18433,18431],[18433,18432,{AURIC_STANDBY_PORT:'18432'}]]){
  test('promotes '+previous+' → '+standby+' independently of PORT',t=>{
    const {run,path,render,next}=fixture(t,previous)
    writeFileSync(path(standby),render(standby))
    assert.ok(run('prepare',env).includes('start '+unit(standby)))
    assert.equal(read(path(standby)),render(standby,next))
    const actions=run('promote',env)
    assert.ok(actions.includes('enable '+unit(standby)))
    assert.ok(actions.includes('stop '+unit(previous)+'\n'))
  })
}

test('explicit third slot leaves busy second slot untouched and requires matching promotion',t=>{
  const {run,next}=fixture(t)
  assert.doesNotMatch(run('prepare',{LISTEN:'18432'},43),/install|stop|start/)
  assert.doesNotMatch(run('prepare',{...third,LISTEN:'18432'}),/18432/)
  assert.equal(run('prepare',{},42),'')
  assert.doesNotMatch(run('promote',{},1),/enable|stop|pick/)
  const actions=run('promote',{...third,LIVE:'18431'})
  assert.ok(actions.includes('pick '+next))
  assert.match(actions,/enable auric-rift-18433/)
  assert.doesNotMatch(actions,/18432|stop/)
})

test('rejects current, reserved, malformed, occupied and unverifiable slots before writing',t=>{
  const {run,path,render}=fixture(t)
  for(const value of ['18430','18431','18434','18433x',''])assert.equal(run('prepare',{AURIC_STANDBY_PORT:value},42),'')
  for(const key of ['LISTEN','LIVE','SS_ERROR'])assert.doesNotMatch(run('prepare',{...third,[key]:'18433'},43),/install|start|stop/)
  writeFileSync(path(18433),render(18433))
  for(const extra of [{ACTIVE:'active'},{EXTRAS:'override.conf'}])run('prepare',{...third,...extra},43)
  const foreign=render(18433).replace('server/main.js','other.js')
  writeFileSync(path(18433),foreign)
  assert.doesNotMatch(run('prepare',third,43),/install|start|stop/)
  assert.equal(read(path(18433)),foreign)
})

test('direct check failure stops only a verified idle candidate',t=>{
  const {run}=fixture(t)
  run('prepare',third)
  const fail={...third,FAIL:'http://127.0.0.1:18433/rift/'}
  assert.doesNotMatch(run('promote',{...fail,LIVE:'18433'},44),/stop|enable|pick/)
  assert.match(run('promote',fail,44),/stop auric-rift-18433/)
})

test('failed promotion restores the old route and preserves connected or unverifiable services',t=>{
  const {run,old,next,path}=fixture(t)
  run('prepare',third)
  for(const extra of [{LIVE:'18433'},{SS_ERROR:'18433'},{}]){
    const actions=run('promote',{...third,...extra,FAIL:'http://127.0.0.1/rift/'},45)
    assert.deepEqual(actions.split('\n').filter(x=>x.startsWith('pick ')),['pick '+next,'pick '+old])
    assert.equal(actions.includes('stop auric-rift-18433'),!extra.LIVE&&!extra.SS_ERROR)
    assert.doesNotMatch(actions,/stop auric-rift-18431/)
  }
  writeFileSync(path(18431),'unrelated')
  assert.doesNotMatch(run('promote',third),/disable|stop/)
  writeFileSync(path(18433),'unrelated')
  assert.doesNotMatch(run('promote',third,43),/enable|pick|stop/)
})
