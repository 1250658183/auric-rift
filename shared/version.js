// Application release, deliberately independent of the multiplayer protocol.
export const RELEASE='0.21.0-rc.1'

export function isCommitSha(sha){
  return typeof sha==='string'&&sha.length>=7&&sha.length<=40&&!/[^0-9a-f]/i.test(sha)
}

export function createVersion(sha='development'){
  if(sha!=='development'&&!isCommitSha(sha))throw new TypeError('Expected a 7–40 character hexadecimal SHA or development')
  return {release:RELEASE,sha:sha.toLowerCase()}
}

export function buildLabel({release,sha}){
  return 'v'+release+' · '+(sha==='development'?'本地开发':sha.slice(0,7))
}

// The active deployment may be a rollback or a rebuild of the same version.
// Compare exact identities instead of ordering the release names.
export function versionState(page,client,active){
  const same=(a,b)=>a.release===b.release&&a.sha===b.sha
  if(!same(page,client))return 'update'
  if(client.sha==='development')return 'local'
  if(typeof active?.release!=='string'||!/^\d+\.\d+\.\d+(?:-[\da-zA-Z.-]+)?$/.test(active.release)||
    !isCommitSha(active.sha))return 'error'
  return same(client,active)?'current':'update'
}
