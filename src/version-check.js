import {createVersion,versionState,buildLabel} from '../shared/version.js'

const client=createVersion(typeof __AURIC_BUILD_SHA__==='string'?__AURIC_BUILD_SHA__:'development')
const labels={checking:'正在核对',current:'已是最新',update:'版本已更新 · 刷新',error:'核对失败 · 重试',local:'开发构建'}

export function watchVersion(game){
  const tag=document.getElementById('build-version')
  const button=document.getElementById('version-action')
  if(!tag||!button)return
  const page={release:tag.dataset.release,sha:tag.dataset.sha}
  const idle=()=>!game.token&&!game.busy&&!document.hidden
  let pending=false,state
  function paint(next,active){
    state=next
    const tip=next==='current'?'点击再次检查游戏版本':
      next==='update'?(active?'服务器版本 '+buildLabel(active):'页面与游戏版本不一致')+'，点击刷新':
      next==='error'?'无法检查游戏版本，点击重试':labels[next]
    for(const el of [button,document.getElementById('join-version-action')]){
      if(!el)continue
      el.dataset.state=next
      el.textContent=labels[next]
      el.title=tip
      el.disabled=next==='checking'||next==='local'
      el.onclick=()=>{
        if(!idle())return
        if(state==='update')location.reload()
        else check()
      }
    }
  }
  async function check(){
    if(pending||!idle())return
    // A cached entry script from another build must never appear up to date.
    if(page.sha!==client.sha||page.release!==client.release)return paint('update')
    if(client.sha==='development')return paint('local')
    pending=true
    if(!state||state==='error')paint('checking')
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),5000)
    try{
      const response=await fetch('version.json',{cache:'no-store',signal:controller.signal})
      if(!response.ok)throw Error('version unavailable')
      const active=await response.json()
      paint(versionState(page,client,active),active)
    }catch{paint('error')}
    finally{clearTimeout(timer);pending=false}
  }
  game.refreshVersion=check
  game.showJoinVersion=()=>{
    document.getElementById('join-version-label').textContent=tag.textContent
    paint(state||'checking')
  }
  document.addEventListener('visibilitychange',check)
  window.addEventListener('online',check)
  window.addEventListener('pageshow',e=>{if(e.persisted)check()})
  setInterval(check,60000)
  check()
}
