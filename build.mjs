import {build} from 'esbuild'
import {mkdir,copyFile,readdir,unlink,readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {basename,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {RELEASE,isCommitSha,createVersion,buildLabel} from './shared/version.js'

const root=fileURLToPath(new URL('.',import.meta.url))
function readGit(args){
  return execFileSync('git',['--no-optional-locks',...args],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']})
}

export function resolveBuildVersion({commit,git=readGit}={}){
  // An injected release SHA is authoritative; never silently accept malformed input.
  if(commit!==undefined){
    if(!isCommitSha(commit))throw new TypeError('AURIC_COMMIT must contain exactly 7–40 hexadecimal characters')
    return createVersion(commit)
  }
  try{
    // Include staged and untracked changes. A dirty tree is not its parent HEAD.
    if(git(['status','--porcelain','--untracked-files=normal'])!=='')return createVersion()
    const sha=git(['rev-parse','--verify','HEAD']).trim()
    if(isCommitSha(sha))return createVersion(sha)
  }catch{
    // Source archives and machines without Git still support local acceptance builds.
  }
  return createVersion()
}

export function renderVersionHtml(html,version){
  if(version?.release!==RELEASE||(version.sha!=='development'&&!isCommitSha(version.sha)))throw new TypeError('Invalid version metadata')
  const marker=/<!-- auric-version -->[\s\S]*?<!-- \/auric-version -->/g
  if([...html.matchAll(marker)].length!==1)throw new Error('Expected exactly one auric-version placeholder')
  const {release,sha}=createVersion(version.sha)
  // Only the shared release and validated SHA enter HTML; no runtime innerHTML.
  return html.replace(marker,()=>`<!-- auric-version --><small id="build-version" title="构建版本 ${sha}" data-release="${release}" data-sha="${sha}">${buildLabel({release,sha})}</small><!-- /auric-version -->`)
}

export async function buildSite({outdir=join(root,'public'),commit,git=readGit}={}){
  const version=resolveBuildVersion({commit,git})
  const html=renderVersionHtml(await readFile(join(root,'src/index.html'),'utf8'),version)
  await mkdir(outdir,{recursive:true})
  for(const file of ['game.css','quartermaster.css','field-card.css','version.css','mark.svg'])await copyFile(join(root,'src',file),join(outdir,file))
  // Keep the camp art in a single request, in the intended cascade order.
  const campStyles=['sanctum','boon-card','awakening','engraving']
  const campCss=await Promise.all(campStyles.map(name=>readFile(join(root,'src',name+'.css'),'utf8')))
  await writeFile(join(outdir,'sanctum.css'),campCss.join('\n'))
  for(const name of await readdir(join(root,'media')))if(!name.startsWith('.'))await copyFile(join(root,'media',name),join(outdir,name))
  const built=await build({absWorkingDir:root,entryPoints:{game:'src/main.js'},bundle:true,minify:true,format:'esm',
    define:{__AURIC_BUILD_SHA__:JSON.stringify(version.sha)},
    target:'es2022',outdir,splitting:true,chunkNames:'part-[hash]',metafile:true,legalComments:'eof'})
  const outputs=built.metafile.outputs
  const entry=Object.values(outputs).find(output=>output.entryPoint==='src/main.js')
  const critical=entry.imports
    .filter(i=>i.kind==='import-statement'&&outputs[i.path])
    .map(i=>'<link rel="modulepreload" href="'+basename(i.path)+'" fetchpriority="high">')
  await writeFile(join(outdir,'index.html'),html.replace('</head>',critical.join('\n')+'\n</head>'))
  await writeFile(join(outdir,'version.json'),JSON.stringify(version,null,2)+'\n')
  const names=new Set(Object.keys(outputs).map(path=>basename(path)))
  for(const name of await readdir(outdir)){
    if(/^part-[A-Z0-9]{8}\.js$/.test(name)&&!names.has(name))await unlink(join(outdir,name))
  }
  return version
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildSite({commit:process.env.AURIC_COMMIT})
