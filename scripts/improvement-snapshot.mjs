import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, symlinkSync, writeFileSync} from 'node:fs'
import {dirname, join, relative, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'

const sha = data => createHash('sha256').update(data).digest('hex')
const fingerprint = files => sha(Object.keys(files).sort().map(p => `${p}\0${files[p]}\n`).join(''))

export function snapshotVersion(root, output) {
  root = resolve(root)
  const out = resolve(root, output), allowed = join(root, 'proof', 'improvement') + sep
  if (!out.startsWith(allowed) || existsSync(out)) throw Error('Expected a fresh proof/improvement snapshot directory')
  const sourceFiles = [], buildFiles = []
  const walk = (base, prefix, list) => {
    for (const entry of readdirSync(join(base, prefix)).sort()) {
      if (entry === '.DS_Store') continue
      const rel = join(prefix, entry), path = join(base, rel), stat = lstatSync(path)
      if (stat.isSymbolicLink()) throw Error(`Source symlink: ${rel}`)
      if (/^(?:\.env(?:\..*)?|id_(?:rsa|ed25519).*)$|\.(?:pem|key|p12)$/i.test(entry)) throw Error(`Credential path: ${rel}`)
      if (stat.isDirectory()) walk(base, rel, list)
      else if (stat.isFile()) list.push(rel)
    }
  }
  for (const dir of ['src', 'shared', 'server', 'tests', 'media', 'deploy', 'scripts']) walk(root, dir, sourceFiles)
  for (const file of ['README.md', 'package.json', 'package-lock.json', 'build.mjs', '.gitignore']) sourceFiles.push(file)
  walk(join(root, 'public'), '', buildFiles)
  const prepare = (name, base, paths, dest) => {
    const files = Object.fromEntries(paths.sort().map(path => [path, sha(readFileSync(join(base, path)))]))
    for (const path of paths) {
      const target = join(out, dest, path)
      mkdirSync(dirname(target), {recursive: true})
      copyFileSync(join(base, path), target)
      if (sha(readFileSync(target)) !== files[path]) throw Error(`Snapshot copy mismatch: ${path}`)
    }
    const manifest = {schemaVersion: 1, root: relative(root, join(out, dest)), digest: fingerprint(files), files}
    writeFileSync(join(out, `${name}-manifest.json`), JSON.stringify(manifest, null, 2) + '\n', {flag: 'wx'})
    return {path: relative(root, join(out, `${name}-manifest.json`)), hash: manifest.digest, count: paths.length}
  }
  const source = prepare('source', root, sourceFiles, 'source')
  const build = prepare('build', join(root, 'public'), buildFiles, 'source/public')
  symlinkSync(join(root, 'node_modules'), join(out, 'source/node_modules'), 'dir')
  return {sourceManifest: source.path, buildManifest: build.path, sourceHash: source.hash, buildHash: build.hash, sourceFiles: source.count, buildFiles: build.count}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  if (!process.argv[2]) throw Error('Usage: node scripts/improvement-snapshot.mjs proof/improvement/FRESH-VERSION')
  console.log(JSON.stringify(snapshotVersion(root, process.argv[2]), null, 2))
}
