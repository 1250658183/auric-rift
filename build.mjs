import {build} from 'esbuild'
import {mkdir,copyFile,readdir,unlink,readFile,writeFile} from 'node:fs/promises'
await mkdir('public',{recursive:true})
for(const file of ['game.css','quartermaster.css','mark.svg'])await copyFile('src/'+file,'public/'+file)
for(const name of await readdir('media'))if(!name.startsWith('.'))await copyFile('media/'+name,'public/'+name)
const built=await build({entryPoints:{game:'src/main.js'},bundle:true,minify:true,format:'esm',
  target:'es2022',outdir:'public',splitting:true,chunkNames:'part-[hash]',metafile:true,legalComments:'eof'})
const critical=built.metafile.outputs['public/game.js'].imports
  .filter(i=>i.kind==='import-statement'&&i.path.startsWith('public/'))
  .map(i=>'<link rel="modulepreload" href="'+i.path.slice(7)+'" fetchpriority="high">')
const html=await readFile('src/index.html','utf8')
await writeFile('public/index.html',html.replace('</head>',critical.join('\n')+'\n</head>'))
for(const name of await readdir('public')){
  if(/^part-[A-Z0-9]{8}\.js$/.test(name)&&!built.metafile.outputs['public/'+name])await unlink('public/'+name)
}
