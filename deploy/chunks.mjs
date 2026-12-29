// Walk the actual import graph, excluding any assets retained from older releases.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
export function scripts(dir='public',includeLazy=true){
  const seen=new Set(['game.js'])
  for(const file of seen){
    const source=readFileSync(join(dir,file),'utf8')
    for(const [,kind,part] of source.matchAll(/(from|import\(?)[\s]*["']\.\/(part-[A-Z0-9]{8}\.js)["']/g)){
      if(includeLazy||kind!=='import(')seen.add(part)
    }
  }
  return [...seen]
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  process.stdout.write(scripts(process.argv[2]).slice(1).join('\n')+'\n')
}
