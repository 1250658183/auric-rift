import {Vector3} from 'three'
import {Masonry} from './craft.js'

// Ranges refer to the original batch. Art checks and clearance probes can
// still inspect the complete rest pose before we split off the moving parts.
export function rotor(batch,pivot,normal,speed,build){
  const first=batch.triangles.length,start=batch.coords.length/3
  build()
  const end=batch.coords.length/3,last=batch.triangles.length
  if(first===last)return
  const axis=new Vector3(...normal).normalize()
  batch.rotors??=[]
  batch.rotors.push({pivot,axis,speed,start,end,first,last})
}

// Keep shared material, shadow depth shader and the authored normals.
// Pivot the rigid geometry, including its silhouette and cast shadow,
// without uploading new vertex buffers or accumulating per-frame error.
export function detachRotors(batch,skin,parent,depth,cast){
  if(!batch.rotors?.length)return
  const parts=[]
  for(const {pivot,axis,speed,start,end,first,last} of batch.rotors.reverse()){
    const piece=new Masonry()
    for(const key of ['coords','normals','tint'])piece[key]=batch[key].slice(start*3,end*3)
    piece.uv=batch.uv.slice(start*4,end*4)
    piece.triangles=batch.triangles.splice(first,last-first).map(i=>i-start)
    const mesh=piece.mesh(skin,'District mechanism',cast,true)
    mesh.geometry.translate(-pivot[0],-pivot[1],-pivot[2])
    mesh.position.fromArray(pivot)
    mesh.customDepthMaterial=depth
    parent.add(mesh)
    parts.push({axis,speed,mesh})
  }
  batch.rotors.length=0
  return time=>{
    for(const {axis,speed,mesh} of parts){
      mesh.quaternion.setFromAxisAngle(axis,typeof speed==='function'?speed(time):speed*time)
    }
  }
}
