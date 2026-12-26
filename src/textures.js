import * as T from 'three'

// A small complete image is ready before the first combat frame. Replace
// references once the full sheet is decoded, including all shared uniforms.
const sheets=new Map()
async function loadMap(file,high){
  if(high&&typeof createImageBitmap==='function'){
    try{
      const response=await fetch(file,{priority:'low'})
      if(!response.ok)return null
      const bitmap=await createImageBitmap(await response.blob(),{
        imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'
      })
      const map=new T.Texture(bitmap)
      map.flipY=false
      map.needsUpdate=true
      return map
    }catch{} // Older browsers can reject the orientation option.
  }
  return new T.TextureLoader().loadAsync(file)
}
export function stagedTexture(key,apply){
  if(typeof document==='undefined')return
  let pair=sheets.get(key)
  if(!pair){
    async function image(tag){
      const file='./'+key+tag+'.webp'
      try{
        const map=await loadMap(file,!tag)
        if(!map)return null
        map.colorSpace=T.SRGBColorSpace
        map.anisotropy=key==='sky'?2:4
        if(key==='sky')map.wrapS=T.MirroredRepeatWrapping
        return map
      }catch{return null}
    }
    const small=image('-start')
    const full=small.then(()=>image(''))
    pair={first:small.then(t=>t||full),full}
    sheets.set(key,pair)
    full.then(async high=>{
      if(!high)return
      const preview=await small
      pair.first=full
      if(preview)requestAnimationFrame(()=>preview.dispose())
    })
  }
  if(apply){
    pair.first.then(t=>{if(t)apply(t)})
    if(pair.first!==pair.full)pair.full.then(t=>{if(t)apply(t)})
  }
  return pair.first
}
export const finishTextures=()=>Promise.all([...sheets.values()].map(s=>s.full))
