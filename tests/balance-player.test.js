import test from 'node:test'
import assert from 'node:assert/strict'
import {Player,profiles} from './balance-player.js'
import {Run} from '../server/run.js'
import {boons} from '../shared/rules.js'

test('balance pilots choose from the entire card pool, including mixed draws',()=>{
  const room=new Run('SIM',true,9123),p=room.join('P1',0)
  room.start(0)
  for(const mode of Object.keys(profiles)){
    const pilot=new Player(9123,p.id,mode)
    for(const options of [[7,29,3],...boons.map((_,i)=>[i])]){
      p.options=options
      assert.ok(options.includes(pilot.choose(p)),mode+' '+options.join(','))
    }
    p.options=[]
    assert.equal(pilot.choose(p),-1)
  }
})

test('solo balance simulation can leave camp without consuming combat time',()=>{
  const room=new Run('SIM',true,9123),p=room.join('P1',0)
  room.start(0)
  room.forge(false)
  const t=room.t
  room.choose(p,new Player(9123,p.id,'regular').choose(p),1)
  room.step(new Map())
  assert.equal(room.phase,'play')
  assert.equal(room.t,t)
})
