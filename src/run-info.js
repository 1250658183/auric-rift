import {heroes} from '../shared/rules.js'
import {equippedGun} from '../shared/weapons.js'
import {omens,pursuitCoins,tiers} from '../shared/buildcraft.js'
import {favors} from '../shared/favors.js'
import {maps} from '../shared/maps.js'
import {buildLabel,createVersion} from '../shared/version.js'
import {districtPlace} from '../shared/district-guide.js'
import {clock,toast} from './dom.js'

const build=buildLabel(createVersion(typeof __AURIC_BUILD_SHA__==='string'?__AURIC_BUILD_SHA__:'development'))

// Same catalog-only descriptions in the backpack and the pause sheet.
export function runBenefits(state,player){
  const tier=state?.tier
  if(!player||!Number.isInteger(tier)||!tiers[tier])return []
  const rows=[]
  const favor=tier>=2&&Number.isInteger(player.favor)&&favors[player.favor]
  if(favor)rows.push({name:'星约 · '+favor.name,info:favor.info})
  const omen=tier>=2&&Object.hasOwn(omens,state.omen)&&omens[state.omen]
  let info=omen?omen.name+' · '+omen.info:tiers[Math.min(tier,2)].info+'。'
  if(tier>=3)info+='普通据点中途可能遭精英拦截，击败后每位在线队员得 '+pursuitCoins(tier)+' 铸币。'
  if(tier>=4)info+='脚下出现雷圈就移开。'
  if(tier>=5)info+='首领战间隙也可能错峰落雷。'
  rows.push({name:tiers[tier].name,info})
  return rows
}

// A compact, local description of the encounter. Only use public catalog
// names, numbers and the compiled version. Never serialize state or options.
export function runInfo(g,touch,quality){
  const s=g.state,p=g.me,map=maps[s.zone],post=g.view?.post
  const label=districtPlace(map,p)||(!s.travel?.length&&map.points[s.site]?.name)
  const time=s.phase==='won'?'胜利':s.phase==='lost'?'失利':s.phase==='forge'?'营地整备':s.travel?.length?'行进中':'战斗中'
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
  const benefits=runBenefits(g.state,g.me)
  const title=benefits.length>1?' · '+benefits[0].name:''
  const notes=benefits.map(row=>'<p style="text-align:left;margin:0 0 10px"><b style="color:var(--sand)">'+row.name+'</b>　'+row.info+'</p>').join('')
  box.innerHTML='<summary>本局信息'+title+'</summary>'+notes+'<textarea aria-label="本局信息" title="FPS 是每秒帧数，网络延迟以毫秒（ms）显示" readonly rows="4"></textarea><div><small>不含昵称和房间码</small><button type="button">复制本局信息</button></div>'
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
