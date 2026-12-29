// Lazy-loaded with the armory. A trial is a room rule, never a saved kit.
import {hiveTuning} from '../shared/hive.js'
import {guns} from '../shared/weapons.js'
import {gunGlyph} from './loadout-sheet.js'
import {$,click,txt} from './dom.js'

const {primaryParams,alt}=guns[12]
const branches=[
  {id:'swarm',name:'原版',target:'归巢追击',tip:alt.info,
    path:'M5 10Q18 10 25 20M5 20H24M5 30Q18 30 25 20M21 15L26 20L21 25M32 15L37 18V23L32 26L27 23V18Z'},
  {id:'wire',name:'穿线',target:'分射两敌',tip:`给两名无遮挡的敌人寄针，拉出 ${hiveTuning.wire.duration} 秒雷线。每敌只受一次伤害。`,
    path:'M7 23L13 26V33L7 36L1 33V26ZM33 4L39 7V14L33 17L27 14V7ZM12 26L18 19L21 22L28 14M14 6L17 11M25 29L28 34'},
  {id:'drill',name:'钻芯',target:'集火一敌',tip:`同一敌人寄满 ${hiveTuning.drill.minPins} 针，用蜂巢主射在 ${hiveTuning.drill.duration} 秒内击破胸前针簇。`,
    path:'M10 13L20 7L30 13V26L20 32L10 26ZM20 2V13M20 26V38M2 20H13M27 20H38M16 20L20 16L24 20L20 24Z'}
]
const glyph=b=>'<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="'+b.path+'"/></svg>'

export function hiveTrial(menu,back){
  const g=menu.g
  if(g.state||g.busy||g.token)return
  const techniques=branches.map(b=>'<article class="hive-'+b.id+'">'+glyph(b)+'<div><b>'+b.name+'</b><small>'+b.target+'</small></div><p>'+b.tip+'</p></article>').join('')
  menu.open('hiveTrial','蜂巢试炼',
    '<div class="hiveBrief"><div class="hiveLead"><div>'+gunGlyph(12)+'</div><section><strong>一把蜂巢，三种副射</strong>'+
    '<p>全员从 1 号位的蜂巢起手。主射命中后寄针 '+primaryParams.duration+' 秒，按 V 或点副射键发动。</p></section></div>'+
    '<div class="hivePaths">'+techniques+'</div>'+
    '<p class="hiveRules">首营在圣匣各自选择改造，下个营地恢复原版。改造只用 '+alt.seekRange+' 米内自己的针，条件不足时归巢。</p>'+
    '<div class="hiveLaunch"><button id="hiveSolo" class="action warm" disabled>单人试炼</button><button id="hiveHost" class="action" disabled>创建试炼队伍</button></div>'+
    '<small id="hiveStatus" role="status"></small></div>','wide hiveScreen')
  menu.hiveReturn=back
  for(const [id,solo] of [['hiveSolo',true],['hiveHost',false]])click(id,()=>{
    if(menu.mode==='hiveTrial'&&g.online&&!g.busy&&!g.state&&!g.token)g.enter('create',solo,undefined,true)
  })
  hiveConnection(menu)
  $('close').focus({preventScroll:true})
}

export function hiveConnection(menu){
  const g=menu.g
  const waiting=g.busy||g.token||g.state
  $('hiveSolo').disabled=$('hiveHost').disabled=!!waiting||!g.online
  txt('hiveStatus',!g.online?'正在连接试炼房…':waiting?'正在准备试炼…':'可邀请 1 至 3 位好友加入。试炼不改动已保存的配装。')
}

// The offer revision changes on reroll. Only a new room, run, camp or seat
// resets the branch. Store no choice on the profile or player snapshot.
const drafts=new WeakMap()
function selection(menu){
  const {state:s,me:p}=menu.g
  if(s?.hiveTrial!==true||s.phase!=='forge'||s.act!==0||s.group!==2||s.cleared||!p)return
  const key=JSON.stringify([s.code,s.run,s.epoch,p.id])
  if(drafts.get(menu)?.key!==key)drafts.set(menu,{key,branch:branches[0]})
  return drafts.get(menu)
}
export function hiveChoice(menu){
  const draft=selection(menu)
  return draft?{hive:draft.branch.id}:{}
}

export function mountHive(menu){
  const draft=selection(menu),g=menu.g
  if(!draft||g.me.choice!==null)return
  const row=document.createElement('section')
  row.className='hiveFork'
  row.innerHTML='<div class="hiveLabel"><b>蜂巢改造</b><small>仅至下一营</small></div>'+
    '<div class="hiveOptions" role="group" aria-label="选择蜂巢改造">'+
    branches.map(b=>'<button type="button" class="hive-'+b.id+'" data-hive="'+b.id+'" aria-describedby="hiveHint">'+glyph(b)+b.name+'</button>').join('')+
    '</div><div class="hiveDetail" aria-live="polite"><span id="hiveHint"></span>'+
    (g.me.loadout?.includes(12)?'':'<strong>仅对蜂巢生效，重新装备后启用。</strong>')+'</div>'
  $('draftPage').querySelector('.forgeRefresh').after(row)
  const buttons=row.querySelectorAll('[data-hive]')
  function render(){
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.hive===draft.branch.id)))
    txt('hiveHint',draft.branch.tip)
  }
  buttons.forEach((button,i)=>button.onclick=()=>{
    if(menu.mode!=='forge'||menu.choosing||!g.online||g.me?.online===false||g.me?.choice!==null||selection(menu)!==draft)return
    draft.branch=branches[i]
    render()
  })
  render()
}
