import {boons,runes,engraved,schools} from '../shared/rules.js'
export const $=id=>document.getElementById(id)
export const show=(id,yes=true)=>$(id).hidden=!yes
export const html=(id,v)=>{const el=$(id);if(el._last!==v){el.innerHTML=v;el._last=v}}
export const txt=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
export const click=(id,fn)=>{if($(id))$(id).onclick=fn}
export const esc=s=>String(s).replace(/[&<>"']/g,'')
export const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
export const summary=p=>[...(p?.mods||[]).map((m,i)=>m?boons[i].name+(m>1?' ×'+m:''):''),
  ...runes.map((r,i)=>p&&engraved(p,i)?schools[i>>1]+'·'+r.name:'')].filter(Boolean).join('　')||'尚未获得祝福'
export function announce(label,detail,life=1800){
  clearTimeout(announce.timer)
  $('announce').innerHTML=label+'<small>'+detail+'</small>';show('announce')
  announce.timer=setTimeout(()=>show('announce',false),life)
}
export function toast(message,life=2500){
  clearTimeout(toast.timer);txt('toast',message);show('toast')
  toast.timer=setTimeout(()=>show('toast',false),life)
}
