import {marketPlace} from './bazaar.js'

const tactics=[
  {slope:'侧坡斜射',low:'低路诱冲'},
  {gallery:'廊下钳击',canal:'水道合环'},
  {high:'高炉交火',low:'低谷锯轨'},
  {inner:'内环追刃',outer:'外环回响'}
]
export function tacticName(zone,key){
  return tactics[zone]?.[key]
}

const lanes={
  gallery:'白鹭回廊',canal:'浅水渠',cross:'横汀',
  high:'炉脊',low:'沉铁槽',loop:'铜管巷',
  inner:'内星环',outer:'外星环',chord:'星盘中轴'
}
const tint=[null,'#72f4da','#ffc16a','#c2a6ff']
export function districtColor(map){return tint[map.index]}

// Callouts and radar follow the same polylines that laid the roads.
// At a crossing, prefer the first axis until one lane is clearly closer.
export function districtPlace(map,p){
  if(!map.district)return marketPlace(map,p)
  const center=map.points[map.district.site]
  if(Math.abs(p.x-center.x)>26||Math.abs(p.z-center.z)>26)return
  let best=4.6**2,key
  const routes=map.district.routes
  for(const name in routes){
    const path=routes[name]
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z
      const x=p.x-a.x,z=p.z-a.z
      const t=Math.min(1,Math.max(0,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
      const d=(x-t*dx)**2+(z-t*dz)**2
      if(d<best){key=name;best=d}
    }
  }
  return lanes[key]
}
