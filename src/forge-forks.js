// Ordinary expeditions draft one change per camp. The server owns applied
// branches. Browsing a different slot must never transfer a pending change.
import {branches,branch} from '../shared/forks.js'
import {guns} from '../shared/weapons.js'
import {gunGlyph} from './loadout-sheet.js'
import {$} from './dom.js'

const stock={id:'stock',name:'原版',color:'#ffda91'}
const drafts=new WeakMap()
const equipped=(p,gun)=>branch(gun,p.forks?.[gun])||stock

// The offer revision may change on reroll and the kit revision on a swap.
// Neither means a new camp. In particular a mid-zone camp can share its
// epoch with the following guardian camp, so include group and clearance.
function draftFor(menu){
  const {state:s,me:p}=menu.g
  if(!s||s.phase!=='forge'||s.hiveTrial||p?.choice!==null||p.loadout?.length!==3)return
  const key=JSON.stringify([s.code,s.run,s.epoch,s.act,s.group,s.cleared,p.id])
  if(drafts.get(menu)?.key!==key)drafts.set(menu,{key,gun:guns[p.loadout[p.gun]]?p.loadout[p.gun]:p.loadout[0]})
  const d=drafts.get(menu)
  if(!p.loadout.includes(d.gun))d.gun=guns[p.loadout[p.gun]]?p.loadout[p.gun]:p.loadout[0]
  if(d.next){
    const {gun,id}=d.next
    if(!p.loadout.includes(gun)){
      d.note='已换下'+guns[gun].name+'，已取消这次改造'
      d.next=null
    }else if(equipped(p,gun).id===id)d.next=null
  }
  return d
}

export function forkChoice(menu){
  const d=draftFor(menu),p=menu.g.me
  if(!d?.next||!Number.isSafeInteger(p.kit))return {}
  const {gun,id}=d.next
  return {fork:{gun,id,kit:p.kit}}
}

const mark='<svg viewBox="0 0 36 36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M18 26V20L8 11M18 20L28 11M4 8L8 4L12 8L8 12ZM24 8L28 4L32 8L28 12ZM14 28L18 24L22 28L18 32Z"/></svg>'

export function mountForks(menu){
  const d=draftFor(menu)
  if(!d)return
  const g=menu.g,p=g.me
  const root=document.createElement('fieldset')
  root.id='forgeForks'
  root.setAttribute('aria-label','武器改造')
  root.innerHTML=
    '<button type="button" id="forkToggle" aria-controls="forkBody">'+mark+
      '<b>武器改造</b><span id="forkSummary" aria-live="polite"></span><strong></strong></button>'+
    '<div id="forkBody" hidden>'+
      '<div class="forkGuns" role="group" aria-label="选择要改造的武器">'+p.loadout.filter(id=>guns[id]).map((gun,i)=>
        '<button type="button" data-fork-gun="'+gun+'">'+gunGlyph(gun)+'<span>'+(i+1)+' · '+guns[gun].name+'</span><small></small></button>'
      ).join('')+'</div>'+
      '<div class="forkPaths" role="group" aria-label="选择改造方向">'+
        '<button type="button"><b></b><em></em><span></span><small></small></button>'.repeat(2)+'</div>'+
      '<div class="forkFoot"><span>每个营地可免费改造 1 把枪，确认后生效。本局再捡到同款枪，仍保留改造。</span>'+
        '<button type="button" id="forkStock">恢复原版</button><button type="button" id="forkKeep">本次不改</button></div>'+
    '</div>'
  $('draftPage').before(root)
  const toggle=$('forkToggle'),body=$('forkBody'),summary=$('forkSummary')
  const keep=$('forkKeep'),restore=$('forkStock')
  const tabs=root.querySelectorAll('[data-fork-gun]'),paths=root.querySelectorAll('.forkPaths button')
  function render(){
    const next=d.next
    const chosen=next&&(branch(next.gun,next.id)||stock)
    root.toggleAttribute('data-pending',!!next)
    root.style.setProperty('--pending',chosen?.color??'var(--blue)')
    toggle.setAttribute('aria-expanded',String(!!d.open))
    toggle.querySelector('strong').textContent=d.open?'收起':next?'重选':'选方案'
    body.hidden=!d.open
    summary.textContent=next?
      guns[next.gun].name+' · '+equipped(p,next.gun).name+' → '+chosen.name+'　待确认':
      d.note||'每个营地免费改 1 把 · 本局保留'
    tabs.forEach((tab,i)=>{
      const gun=p.loadout[i],current=equipped(p,gun),pending=next?.gun===gun
      tab.setAttribute('aria-pressed',String(d.gun===gun))
      tab.toggleAttribute('data-pending',pending)
      tab.querySelector('small').textContent=pending?'→ '+chosen.name:current.name
    })
    const current=equipped(p,d.gun)
    const choices=branches(d.gun)
    paths.forEach((button,i)=>{
      const b=choices[i]
      button.hidden=!b
      if(!b)return
      const applied=b.id===current.id,picked=next?.gun===d.gun&&next.id===b.id
      button.dataset.fork=b.id
      button.style.setProperty('--path',b.color)
      button.querySelector('b').textContent=b.name
      button.querySelector('em').textContent=applied?'使用中':picked?'已选':i?'Ⅱ':'Ⅰ'
      button.querySelector('span').textContent=b.short
      button.querySelector('small').textContent=b.tip
      button.setAttribute('aria-pressed',String(picked))
      button.disabled=applied
    })
    restore.disabled=current===stock
    restore.textContent=guns[d.gun].name+'恢复原版'
    restore.setAttribute('aria-pressed',String(next?.gun===d.gun&&next.id==='stock'))
    keep.setAttribute('aria-pressed',String(!next))
  }

  root.onclick=event=>{
    const b=event.target.closest('button')
    if(!b||b.disabled||root.disabled||!root.isConnected||menu.mode!=='forge'||menu.choosing||
      !g.online||g.me?.online===false||draftFor(menu)!==d)return
    if(b===toggle)d.open=!d.open
    else if(b.hasAttribute('data-fork-gun'))d.gun=Number(b.dataset.forkGun)
    else{
      d.note=''
      d.next=b===keep?null:{gun:d.gun,id:b===restore?'stock':b.dataset.fork}
    }
    render()
  }
  render()
}
