// Loaded with the other camp panels. Refresh and confirmation stay outside
// the scroll area, including while reading a long awakening on a phone.
import {$,click} from './dom.js'
import {icon} from './icons.js'
import {skipCoins} from '../shared/buildcraft.js'
import {boons} from '../shared/rules.js'

const crest='<svg class="awCrest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">'+
  '<path d="M32 2 55 30 32 62 9 30Z M32 9 48 30 32 54 16 30Z"/>'+
  '<path d="M4 21 9 18M60 21 55 18M3 39 10 44M61 39 54 44M0 30H18M46 30H64"/>'+
  '<path fill="currentColor" stroke="none" d="M32 14 36 26 45 30 36 34 32 47 28 34 19 30 28 26Z"/></svg>'

export function openAwakening(menu,cards,route){
  const {g}=menu,s=g.state
  const dual=cards&&g.me.options.filter(i=>boons[i]?.kind==='awakening').length===2
  const note=dual?'<small id="awFirst" style="display:block;margin-bottom:4px;text-align:center;color:var(--aw-gold)">首次可比较两种觉醒，刷新后只会出现一种。</small>':''
  const bar='<header id="awBar">'+crest+'<span id="awKeys"></span><span id="timer"></span>'+
    '<span id="rerollHint"></span><button id="reroll" aria-describedby="rerollHint'+(dual?' awFirst':'')+'"></button>'+
    '<button id="revise">← 重选祝福</button></header>'
  const deck=cards?'<div class="gifts" role="group" aria-label="选择一张祝福，领取后不能重选" style="--cards:'+g.me.options.length+'">'+cards+'</div>':
    '<div class="forgeEmpty">'+icon('done')+'<b>没有可选的祝福</b><p>本次无需选卡。回到营地后仍可买枪或升级。</p></div>'
  const read=cards?'<details id="awDetail"><summary><i id="awIcon"></i><strong id="awName"></strong>'+
    '<span id="awLink"></span><span class="awMore">详情</span></summary><div id="awEffect"></div></details>':''
  const body='<div id="awBody"><section id="draftPage"><div class="forgeRefresh">'+note+deck+'</div>'+read+
    '</section><section id="routePage" hidden>'+route+'</section></div>'
  const foot='<footer id="awFoot">'+(cards?'<button id="skipDraft" aria-label="放弃本次祝福，换取 '+skipCoins+' 铸币">放弃祝福 <b>+'+skipCoins+' 铸币</b></button>':'')+
    '<div id="awReview" aria-live="polite"><strong id="awSelection"></strong><span id="awAfter"></span></div>'+
    '<button id="pick" class="action warm" aria-describedby="awAfter"><span id="awAction"></span>'+icon('next')+'</button></footer>'
  menu.open('forge','启封圣匣',bar+body+foot,'wide awakening')
  $('awBar').querySelector('.awCrest').after($('dialogTitle'))
  $('awBar').append($('close'))
  if(s.hiveTrial)menu.panels.mountHive(menu)
  else menu.panels.mountForks(menu)
  if(cards){
    const detail=$('awDetail')
    // Let Enter toggle the disclosure instead of confirming the reward.
    detail.querySelector('summary').onkeydown=e=>{if(e.key==='Enter')e.stopPropagation()}
    detail.open=matchMedia('(min-height:720px) and (min-width:780px)').matches
    detail.ontoggle=()=>{
      if(detail.open&&detail.isConnected&&!menu.nextStep)detail.scrollIntoView({block:'nearest'})
    }
  }
  const bind=(key,choose)=>{
    for(const el of $('awBody').querySelectorAll('[data-'+key+']')){
      el.onclick=()=>{
        if(menu.choosing||!g.online||g.me?.online===false||g.me?.choice!==null)return
        choose(+el.dataset[key])
        // Enter should still confirm after selecting with the mouse.
        if(document.activeElement===el)$('pick').focus({preventScroll:true})
      }
    }
  }
  bind('rune',i=>menu.engrave(i))
  bind('choice',i=>menu.highlight(i))
  bind('route',i=>{
    menu.route=i
    for(const el of document.querySelectorAll('[data-route]')){
      const chosen=+el.dataset.route===i
      el.classList.toggle('chosen',chosen)
      el.setAttribute('aria-pressed',String(chosen))
    }
  })
  $('pick').onkeydown=e=>{if(e.repeat)e.preventDefault()}
  click('reroll',()=>menu.reroll());click('pick',()=>menu.pick())
  click('skipDraft',()=>menu.pick(true));click('revise',()=>menu.page(false))
}
