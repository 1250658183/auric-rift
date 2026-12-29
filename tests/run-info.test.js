import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../server/run.js'
import {runInfo} from '../src/run-info.js'
import {equippedGun} from '../shared/weapons.js'
import {RELEASE} from '../shared/version.js'

test('a shared encounter report uses catalog values and never serializes user or room data',()=>{
  const r=new Run('ABCDEF',false,42)
  r.join('本人名字',1);r.join('队友名字',2)
  r.start()
  for(const zone of [0,1,2,3]){
    r.act=zone;r.begin()
    const state=r.snapshot(),me=state.players[0]
    const g={state,me,token:'PrivateSession',view:{post:{fps:58}},online:true,ping:94.32}
    state.time=127.6
    const text=runInfo(g,false,'极致')
    assert.ok(text.includes(RELEASE))
    assert.ok(text.includes(r.map.name)&&text.includes(equippedGun(me).name))
    assert.match(text,/2 人在线/)
    assert.match(text,/2:07/)
    assert.match(text,/键鼠 · 极致 · 约 58 FPS · 94 ms/)
    assert.doesNotMatch(text,/ABCDEF|本人名字|队友名字|PrivateSession|room=|http/)
    state.phase='won';g.view=null;g.online=false
    assert.match(runInfo(g,true,'流畅'),/触控 · 流畅 · 重连中/)
    assert.doesNotMatch(runInfo(g,true,'流畅'),/FPS| ms/)
  }
})
