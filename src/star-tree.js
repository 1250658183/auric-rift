import {encodeTree,sanitizeTree,treeBudget,treeLevels,treePaths,treeSteps} from '../shared/constellation-tree.js'
import {metaProgress,disciplines} from '../shared/disciplines.js'
import {heroes} from '../shared/rules.js'
import {icon} from './icons.js'

function el(tag,cls='',value){
  const node=document.createElement(tag)
  node.className=cls
  if(value!==undefined)node.textContent=value
  return node
}
function block(cls,...nodes){
  const box=el('div',cls)
  box.append(...nodes)
  return box
}
function button(label,cls='qm-button'){
  const b=el('button',cls,label)
  b.type='button'
  return b
}
function symbol(name){
  const glyph=el('i','qm-orb')
  glyph.innerHTML=icon(name)
  return glyph
}
const sum=levels=>levels.reduce((a,b)=>a+b,0)
const pressed=(n,on)=>n.setAttribute('aria-pressed',String(on))

function legacy(menu,profile){
  const {g}=menu,hero=g.me?.hero??g.opts.hero??0,kit=disciplines[hero]
  const details=el('details','qm-legacy')
  const toggle=el('summary'),clear=button('重置为标准调校'),options=block('qm-tabbar')
  const description=el('p','qm-quiet'),stats=block('qm-disciplines')
  function choose(id){
    if(menu.mode!=='tuning'||!profile.presets[id]?.unlocked)return
    g.opts.tuning=id
    g.save()
    if(g.state)g.send({type:'tuning',id})
    refresh()
  }
  const choices=profile.presets.map(item=>{
    const b=button(item.name+(item.unlocked?'':' · 完成 '+item.runs+' 局解锁'))
    b.title=item.info
    b.disabled=!item.unlocked
    b.onclick=()=>choose(item.id)
    options.append(b)
    return b
  })
  function refresh(){
    const selected=profile.presets[g.opts.tuning]??profile.presets[0]
    toggle.textContent=`行者技能与调校　${heroes[hero].name} · ${selected.name}`
    description.textContent=selected.info+'　调校不消耗星点。'
    choices.forEach((b,i)=>pressed(b,i===selected.id))
  }
  for(const [type,skill] of [['冲刺',kit.dash],['战术技',kit.tactic],['终极技',kit.ultimate]])stats.append(block('qm-card',
    el('b','qm-heading',type+' · '+skill.name),el('p','qm-quiet',skill.info)))
  clear.onclick=()=>choose(0)
  refresh()
  details.append(toggle,block('qm-legacy-body',block('qm-bar',options,clear),description,stats))
  return details
}

export function starTree(menu){
  const {g}=menu,opts=g.opts,profile=metaProgress(opts.records.runs),budget=treeBudget(profile.runs)
  let page=[0,1,2].includes(opts.treePage)?opts.treePage:0
  const loadouts=[0,1,2].map(i=>sanitizeTree(opts.trees?.[i],budget))
  loadouts[page]=sanitizeTree(opts.tree??loadouts[page],budget)
  let levels=treeLevels(loadouts[page]),highlight=[0,0]
  const pages=block('qm-tabbar'),counter=el('strong','qm-point-count')
  const clear=button('重置本方案'),track=el('div','qm-tracks')
  const title=el('b','qm-name'),rank=el('span','qm-track-name')
  const info=el('p'),action=el('p','qm-star-hint'),link=el('p','qm-quiet')
  const summary=el('p','qm-quiet'),token=el('i','qm-star-symbol')
  const peek=block('qm-star-peek',block('qm-peek-top',token,block('',rank,title)),info,action,link)
  action.setAttribute('role','status')
  const resetHint=el('p','qm-quiet','每行从左到右点亮，点该行最后一颗亮星可退点。每个方案最多选 1 个核心。自动保存，下次开局生效。')
  const more=budget===7?'已解锁全部星点':`再完成 ${treeSteps[budget-2]-profile.runs} 局可再得 1 星点`
  const meta=el('p','qm-quiet',`完成 ${profile.runs} 局 · ${more}`)
  const root=block('qm qm-modal qm-workbench qm-constellation',
    block('qm-bar qm-top',pages,counter,clear),
    block('qm-star-body',track,block('qm-star-side',peek,summary,meta)),resetHint,legacy(menu,profile))

  function save(){
    const tree=encodeTree(levels)
    loadouts[page]=tree
    Object.assign(opts,{tree,trees:loadouts.slice(),treePage:page})
    g.save()
    if(g.state)g.send({type:'tree',tree})
    render()
  }
  const profiles=['方案一','方案二','方案三'].map((label,index)=>{
    const b=button(label)
    b.dataset.page=index
    b.onclick=()=>{
      if(menu.mode!=='tuning'||index===page)return
      page=index;levels=treeLevels(loadouts[page]);save()
    }
    pages.append(b);return b
  })
  clear.onclick=()=>{
    if(menu.mode!=='tuning')return
    levels=treeLevels(0);save()
  }
  function problem(i,j){
    if(levels[i]===j+1)return ''
    if(levels[i]>j+1)return '要退点，先点击本行最右边的亮星「'+treePaths[i].nodes[levels[i]-1].name+'」'
    if(levels[i]<j)return '请先点亮「'+treePaths[i].nodes[levels[i]].name+'」'
    if(j===3&&levels.includes(4))return '每个方案只能选 1 个核心。请先点击已点亮的核心退点。'
    return sum(levels)>=budget?'星点已用完。点击任意一行最后一颗亮星，可取回 1 星点。':''
  }
  function inspect(i,j){
    highlight=[i,j]
    const path=treePaths[i],node=path.nodes[j],reason=problem(i,j)
    peek.dataset.branch=i
    rank.textContent=`${path.name} · ${j===3?'核心':'第 '+(j+1)+' 星'}`
    title.textContent=node.name
    token.innerHTML=icon(node.icon)
    info.textContent=node.info
    link.textContent=`本局集齐 2 种「${path.name}」祝福即可共鸣，${path.link}。`
    action.textContent=reason||(j<levels[i]?'已点亮 · 再点一次退回 1 星点':'点亮需 1 星点')
  }
  const paths=treePaths.map((path,i)=>{
    const row=block('qm-track'),number=el('small')
    row.dataset.branch=i
    row.append(block('qm-path-name',el('b','',path.name),number))
    const nodes=path.nodes.map((node,j)=>{
      const b=button('','qm-star')
      b.dataset.star=i+'-'+j
      b.title=node.info
      b.append(symbol(node.icon),el('span','',node.name))
      b.onfocus=b.onmouseenter=()=>inspect(i,j)
      b.onclick=()=>{
        if(menu.mode!=='tuning')return
        inspect(i,j)
        if(problem(i,j))return
        levels[i]=levels[i]===j+1?j:j+1
        save()
      }
      row.append(b)
      return b
    })
    track.append(row)
    return {nodes,number}
  })
  function render(){
    profiles.forEach((b,i)=>pressed(b,i===page))
    counter.textContent=`剩余星点　${budget-sum(levels)} / ${budget}`
    clear.disabled=!sum(levels)
    const active=[]
    for(const [i,{nodes,number}] of paths.entries()){
      number.textContent=levels[i]+' / 4'
      nodes.forEach((b,j)=>{
        const on=j<levels[i],reason=problem(i,j)
        const name=treePaths[i].nodes[j].name
        if(on)active.push(name)
        pressed(b,on)
        b.dataset.locked=String(!on&&!!reason)
        b.setAttribute('aria-disabled',String(!!reason))
        b.setAttribute('aria-label',[treePaths[i].name,name,on?'已点亮':'未点亮',reason].filter(Boolean).join(' · '))
      })
    }
    summary.textContent=active.length?'开局效果　'+active.join(' · '):'从任意一行的第一颗星开始，点击即可点亮。'
    inspect(...highlight)
  }
  render()
  // Menu network refreshes must not replace or refocus a player's selection.
  return {root,render(){}}
}
