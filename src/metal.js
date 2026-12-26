import * as T from 'three'
import {stagedTexture} from './textures.js'

// One decoded image, one WebGL texture and one sampler configuration across
// the world shader, the first-person arms and every skinned enemy.
const neutral=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1)
neutral.colorSpace=T.SRGBColorSpace
neutral.needsUpdate=true
export const atlas={value:neutral}
export const loaded={value:0}
let pending
export function primeMetal(apply){
  if(typeof document==='undefined')return
  if(!pending)pending=stagedTexture('metal',t=>{
    atlas.value=t;loaded.value=1
  })
  return apply?stagedTexture('metal',apply):pending
}
