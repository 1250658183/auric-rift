import {runes,schools,school,engraved} from '../shared/rules.js'
import {equippedGun,guns} from '../shared/weapons.js'

// The original three guns apply their own primary-fire rules in shoot().
// All later guns inherit the element pair in weaponHit(), regardless of slot.
// Flat numbers are pre-mitigation damage, not a promise about the hit marker.
const starter=[
  ['主射每命中 4 发','弹射至多 2 敌，各 65 点'],
  ['主射连续命中同一敌人，间隔小于 0.84 秒','第 2 发起每发增伤 12%，最高 +48%'],
  ['主射击中 10 米内的首个敌人','4 米内其他敌人各受 98 点'],
  ['开镜主射','伤害 +15%，弹片更集中，满伤距离从 12 米增至 24 米'],
  ['主射击中弱点','额外击中另一名敌人，造成 148 点伤害'],
  ['开镜蓄力后主射','0.8 秒蓄满，伤害最高 +90%']
]
const inherited=[
  ['每射中 4 次','弹射至多 2 敌，各 45 点'],
  ['击中还有护盾的敌人','直击伤害 +20%'],
  ['每枪击中 10 米内的首个敌人','4 米内最多 4 名其他敌人各受 55 点伤害'],
  ['开镜时开火','直击伤害 +15%'],
  ['副射首次命中','弹射至 8 米内另一名敌人，造成 65 点'],
  ['射击距离超过 15 米','直击伤害 +22%']
]

export function equippedEngravings(p,slot){
  if(!Number.isInteger(slot)||slot<0||slot>2||p.loadout?.[slot]===null)return []
  const gun=equippedGun(p,slot),first=2*school(gun)
  const table=gun.id<3?starter:inherited
  return [first,first+1].filter(n=>engraved(p,n)).map(n=>
    runes[n].name+' · '+table[n].join(' → '))
}

// A short, per-gun reading path: slot and weapon, trigger, benefit. Group
// copies with identical rules, but never fold a starter into its successors.
const marks=[
  'M14 2 4 14h6l-1 8 11-13h-7z',
  'M12 2C14 8 6 8 9 13c1-1 3-2 4-5 10 8 4 14-1 14S3 18 5 13C6 9 11 6 12 2Z',
  'M12 2 21 12 12 22 3 12ZM12 6v12m-6-6h12'
]
function effect(label,[when,gain]){
  return '<span class="etch-line"><b>'+label+'</b> '+when+' <span class="etch-gain">→ '+gain+'</span></span>'
}
export function engraving(p,etch,touch=false){
  if(!p.blueprints?.length)return ''
  const slots=[0,1,2].filter(i=>p.loadout?.[i]!==null).map(slot=>({slot,gun:equippedGun(p,slot)}))
  const cards=schools.map((name,i)=>{
    const n=p.blueprints[i],owned=slots.filter(o=>school(o.gun)===i)
    const full=!Number.isInteger(n)||!runes[n]||(n>>1)!==i
    const held=owned.some(o=>p.gun===o.slot)
    return {name,i,n,owned,full,held}
  })
  const available=cards.filter(c=>!c.full)
  const current=available.find(c=>c.held)
  const suggested=current||available.filter(c=>c.owned.length).sort((a,b)=>b.owned.length-a.owned.length)[0]
  const wanted=etch??p.etch
  const selected=available.some(c=>c.n===wanted)?wanted:current?.n??available[0]?.n
  const render=card=>{
    const {name,i,n,owned,full,held}=card
    const chosen=!full&&selected===n
    const label=group=>group.map(({slot,gun})=>'<span>'+(slot+1)+'号 '+gun.name+'</span>').join('、')
    const direct=owned.filter(o=>o.gun.id===i),other=owned.filter(o=>o.gun.id!==i)
    const title=full?'铭刻已满':runes[n].name
    let body=''
    if(!owned.length)body='<span class="etch-later">未携带，换上'+name+'武器后生效</span>'
    if(full){
      body+='<span class="etch-line"><b>'+label(owned)+'</b> 已集齐'+runes[i*2].name+'、'+runes[i*2+1].name+'</span>'
    }else if(!owned.length){
      body+=effect(guns[i].name,starter[n])+effect('其他'+name+'枪',inherited[n])
    }else{
      if(direct.length)body+=effect(label(direct),starter[n])
      if(other.length)body+=effect(label(other),inherited[n])
    }
    const hint=card===suggested?'<span class="etch-tip">推荐<span> · '+(held?'当前枪':'已携带')+'</span></span>':''
    return '<button type="button" data-rune="'+i+'" class="etch-card'+(chosen?' chosen':'')+
      '" aria-pressed="'+chosen+'"'+(full?' disabled':'')+'>'+
      '<span class="etch-top">'+(touch||full?'':'<kbd>'+'ZXC'[i]+'</kbd>')+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[i]+'"/></svg>'+
      '<strong>'+title+'</strong><span>'+name+'</span>'+hint+'<i aria-hidden="true"></i></span>'+body+'</button>'
  }
  return '<section class="engraving" aria-label="武器铭刻"><div class="etch-intro"><b>武器铭刻'+
    (available.length?' · 免费选 1 项':' · 已集齐')+'</b><span>本局同元素的枪共享铭刻。按枪名查看效果，点数为基础伤害。</span></div>'+
    '<div class="etch-grid">'+cards.map(render).join('')+'</div></section>'
}
