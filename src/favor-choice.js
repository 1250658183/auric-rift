// Only loaded with the secondary panels. Choices belong to this seat and run,
// never to the saved profile. Only the ready message commits a selection.
import {favors} from '../shared/favors.js'
import {tiers} from '../shared/buildcraft.js'
import {icon} from './icons.js'
import {$,txt} from './dom.js'

const glyphs=['focus','shield','reload','aim','swap','chain']
const circles='<svg class="orbit" viewBox="-50 -50 100 100" fill="none" stroke="currentColor" aria-hidden="true">'+
  '<circle r="41" stroke-dasharray="1 4"/><circle r="34" opacity=".5"/>'+
  '<path d="M0 -47 37 0 0 47 -37 0Z M-47 0H-26M26 0H47 M0 -32V-24M0 24V32"/>'+
  '<path d="M-5 -39 0 -47 5 -39 0 -33ZM-5 39 0 47 5 39 0 33Z" fill="currentColor"/></svg>'

function card(id){
  const f=favors[id]
  return '<button type="button" data-favor="'+id+'"><i>'+circles+icon(glyphs[id])+'</i>'+
    '<strong>'+f.name+'</strong><b>'+f.short+'</b><span>'+f.info+'</span><em>'+icon('done')+'</em></button>'
}

const screen=new WeakMap()
function offer(g){
  const {state:s,me:p}=g,ids=p?.favorOptions
  if(!s?.wait||s.act!==0||!tiers[s.tier]||s.tier<2||p?.favor!=null||p?.ready||!Array.isArray(ids)||
    ids.length!==3||new Set(ids).size!==3||!ids.every(id=>Number.isInteger(id)&&favors[id]))return
  return JSON.stringify([s.code,s.run,s.epoch,p.id,ids])
}

export function favorReady(menu){
  const {g}=menu,{state:s,me:p}=g,key=offer(g)
  if(!key)return false
  const prior=screen.get(menu)
  if(menu.mode==='ready'&&prior?.key===key&&prior.confirm===$('ready')){
    // A pending browser lock request may finish after the panel first opened.
    if(!prior.confirm.disabled&&g.controls.locked)g.controls.release()
    return true
  }
  const ids=p.favorOptions
  menu.open('ready','开局星约',
    '<p class="favor-sub">免费选一项，本局生效</p>'+
    '<div class="favor-list" role="group" aria-label="选择开局星约">'+ids.map(card).join('')+'</div>'+
    '<div class="favor-foot"><div><strong id="favorSelected" aria-live="polite"></strong>'+
    '<p id="readyCount">'+menu.panels.maps[s.zone].name+' · '+tiers[s.tier].name+'</p></div>'+
    '<button class="action warm" id="ready" aria-describedby="favorSelected">进入战斗</button></div>'+
    (s.solo?'':'<p id="favorTime" class="favor-time">有队友准备后，若超时仍未确认，将自动选择第一项「'+favors[ids[0]].name+'」。</p>'),
    'favor-panel',false)
  const confirm=$('ready'),cards=[...$('panel').querySelectorAll('[data-favor]')]
  screen.set(menu,{key,confirm})
  let selected
  function select(id){
    selected=id
    for(const b of cards)b.setAttribute('aria-pressed',String(+b.dataset.favor===id))
    txt('favorSelected','已选 · '+favors[id].name)
  }
  select(ids[0])
  for(const b of cards)b.onclick=()=>{if(!confirm.disabled)select(+b.dataset.favor)}
  confirm.onclick=()=>{
    if(confirm.disabled||menu.mode!=='ready'||confirm!==$('ready')||offer(g)!==key||g.online===false)return
    confirm.disabled=true
    for(const b of cards)b.disabled=true
    if(!s.solo)txt('favorTime','已确认「'+favors[selected].name+'」，其余队员准备好后进入战斗。')
    g.controls.lock()
    g.ready(selected)
  }
  return true
}
