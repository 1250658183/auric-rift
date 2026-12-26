// The controls are issued after the estimated network round trip plus a
// reaction delay. The test reads a normal 20 Hz snapshot, never a future one.
import assert from 'node:assert/strict'
import {motionTrial} from './wheel-stage.js'

let still=0,contacts=0
for(const n of [1,4])for(const hard of [false,true])for(const stage of [2,3])
  for(const delay of [1,5,9,12])for(const react of [9,12,15,18])for(const offset of [0,1,2]){
    const options={n,hard,stage,delay,react,offset},d=motionTrial(options)
    assert.ok(!d.hits.length&&d.action.length===2*n&&d.timing.length===2*n,JSON.stringify({options,d}))
    contacts+=d.timing.length;still++
  }
console.log({still,contacts})
contacts=0
let moving=0
for(const stride of [{f:0,r:1},{f:0,r:-1},{f:-1,r:0},{f:1,r:0},{f:.67,r:-1}]){
  for(const hard of [false,true])for(const stage of [2,3])for(const delay of [1,6,12])
    for(const react of [9,13,18])for(const offset of [0,1,2]){
      const options={stride,hard,stage,delay,react,offset},d=motionTrial(options)
      assert.ok(!d.hits.length&&d.timing.length,JSON.stringify({options,d}))
      contacts+=d.timing.length;moving++
    }
}
console.log({moving,contacts})
let distances=0
contacts=0
for(const d of [0,.2,.7,1.5,1.8,2.5,5,16,28,48,84,122,160])
  for(const delay of [1,6,12])for(const hard of [false,true])for(const stage of [2,3])for(const react of [9,18]){
    const trial=motionTrial({d,delay,hard,stage,react})
    assert.equal(trial.hits.length,0,JSON.stringify({d,delay,hard,stage,react,trial}))
    assert.equal(trial.timing.length,2)
    assert.equal(trial.action.length,2)
    distances++;contacts+=trial.timing.length
  }
console.log({distances,contacts})
