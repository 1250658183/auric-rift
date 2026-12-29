// Application release, deliberately independent of the multiplayer protocol.
export const RELEASE='0.16.0-rc.1'

export function isCommitSha(sha){
  return typeof sha==='string'&&sha.length>=7&&sha.length<=40&&!/[^0-9a-f]/i.test(sha)
}

export function createVersion(sha='development'){
  if(sha!=='development'&&!isCommitSha(sha))throw new TypeError('Expected a 7–40 character hexadecimal SHA or development')
  return {release:RELEASE,sha:sha.toLowerCase()}
}
