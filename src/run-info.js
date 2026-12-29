import {heroes} from '../shared/rules.js'
import {equippedGun} from '../shared/weapons.js'
import {tiers} from '../shared/buildcraft.js'
import {maps} from '../shared/maps.js'
import {buildLabel,createVersion} from '../shared/version.js'
import {districtPlace} from '../shared/district-guide.js'
import {clock,toast} from './dom.js'

const build=buildLabel(createVersion(typeof __AURIC_BUILD_SHA__==='string'?__AURIC_BUILD_SHA__:'development'))

// A compact, local description of the encounter. Only use public catalog
// names, numbers and the compiled version. Never serialize state or options.
export function runInfo(g,touch,quality){
  const s=g.state,p=g.me,map=maps[s.zone],post=g.view?.post
  const label=districtPlace(map,p)||(!s.travel?.length&&map.points[s.site]?.name)
  const time=s.phase==='won'?'胜利':s.phase==='lost'?'失利':s.travel?.length?'行进中':'战斗中'
  const party=s.solo?'单人':s.players.filter(q=>q.online).length+' 人在线'
  const gpu=Number.isFinite(post?.fps)&&s.phase==='play'?' · 约 '+Math.round(post.fps)+' FPS':''
  const link=g.online&&g.ping>0?' · '+Math.round(g.ping)+' ms':g.online?'':' · 重连中'
  return [build+' · '+party+' · '+tiers[s.tier].name,
    map.name+(label?' / '+label:'')+' · '+clock(s.time)+' · '+time,
    heroes[p.hero].name+' · '+equippedGun(p).name,
    (touch?'触控':'键鼠')+' · '+quality+gpu+link].join('\n')
}

export function mountInfo(g,touch,quality){
  const box=document.createElement('details')
  box.className='runInfo'
  box.innerHTML='<summary>本局信息</summary><textarea aria-label="本局信息" title="FPS 是每秒帧数，网络延迟以毫秒（ms）显示" readonly rows="4"></textarea><div><small>不含昵称和房间码</small><button type="button">复制本局信息</button></div>'
  const field=box.querySelector('textarea')
  field.value=runInfo(g,touch,quality)
  box.ontoggle=()=>{if(box.open)box.scrollIntoView({block:'nearest'})}
  box.querySelector('button').onclick=async()=>{
    try{await navigator.clipboard.writeText(field.value)}
    catch{
      if(!field.isConnected)return
      field.focus();field.select();field.setSelectionRange(0,field.value.length)
      let copied=false
      try{copied=document.execCommand('copy')}catch{}
      if(!copied)return toast('已选中本局信息，请手动复制',4000)
    }
    toast('本局信息已复制')
  }
  const panel=document.getElementById('panel')
  panel.insertBefore(box,panel.querySelector('#quit'))
}
