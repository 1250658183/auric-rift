// Physical zones stay stable when the middle two chapters swap places.
export const reward=6
export const hunts=[
  {seconds:16},{guards:3},{range:12}
]
export function mission(id,zone){
  const kind=(id+zone)%hunts.length
  if(zone!==3)return hunts[kind]
  return [{seconds:11},{guards:5},{range:17}][kind]
}
export function resolution(story){
  return story.won===15?2:story.choices.filter(i=>i===2).length>=2?1:0
}
