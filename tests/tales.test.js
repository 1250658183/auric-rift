import test from 'node:test'
import assert from 'node:assert/strict'
import {tales} from '../src/tales.js'
import {mission,resolution} from '../shared/chronicle.js'
import {expeditionRegions} from '../shared/expedition.js'

function caption(line,limit=34){
  assert.equal(typeof line,'string')
  assert.equal(line,line.trim())
  assert.match(line,/\p{Script=Han}/u)
  assert.doesNotMatch(line,/[<>\r\n]/)
  assert.ok([...line].length<=limit,`Caption exceeds ${limit} characters: ${line}`)
}

test('three narrators from the expedition each have four concise location-based chapters',()=>{
  assert.deepEqual(tales.map(t=>t.name),['借灯人','无声车队','伪日'])
  assert.equal(new Set(tales.map(t=>t.speaker)).size,3)
  const speakers=expeditionRegions.map(r=>r.speaker.split(' · ')[0])
  for(const t of tales){
    assert.ok(speakers.includes(t.speaker))
    for(const lines of [t.open,t.success,t.failure]){
      assert.equal(lines.length,expeditionRegions.length)
      for(const line of lines)caption(line)
    }
    assert.equal(new Set([...t.open,...t.success,...t.failure]).size,12)
    for(const line of t.failure)assert.doesNotMatch(line,/游戏结束|重新开始|远征失败/)
  }
})

test('opening instructions match the live objective and later clues survive a change of challenge',()=>{
  const cues=[['seconds',/快|趁/],['guards',/先.*三个随从/],['range',/隔远/]]
  tales.forEach((t,i)=>{
    const [field,verb]=cues[i]
    assert.ok(mission(i,0)[field]>0)
    assert.match(t.open[0],/金标使者/)
    assert.match(t.open[0],verb)
    for(const lines of [t.open,t.success,t.failure]){
      for(const line of lines.slice(1))assert.doesNotMatch(line,/\d+\s*[米秒]|倒计时|先杀|先打|三个随从|隔远|击杀使者/)
    }
    assert.match(t.open[1],/白鹭|镜湖/)
    assert.match(t.open[2],/炉|工坊|空轨/)
    assert.match(t.open[3],/长明之巅|观星廊|赫曜/)
  })
})

test('choice labels and both consequences remain available in all three acts',()=>{
  for(const {decisions} of tales){
    assert.equal(decisions.length,3)
    for(const {question,options,responses} of decisions){
      caption(question)
      assert.match(question,/？$/)
      for(const pair of [options,responses]){
        assert.equal(pair.length,2)
        assert.notEqual(pair[0],pair[1])
      }
      for(const label of options)caption(label,8)
      for(const line of responses)caption(line)
    }
    assert.match(decisions[0].options[0],/花庭|镜湖/)
    assert.match(decisions[0].options[1],/锻炉/)
    assert.match(decisions[1].responses[0],/盾/)
    assert.match(decisions[2].responses[1],/护卫/)
  }
})

test('both forks, eight vote sequences and sixteen clue masks lead to complete, distinct endings',()=>{
  const titles=new Set()
  for(const t of tales){
    assert.equal(t.endings.length,3)
    for(const {name,text} of t.endings){
      caption(name,8);caption(text,55)
      assert.ok(!titles.has(name))
      titles.add(name)
    }
    for(let votes=0;votes<8;votes++){
      const choices=[0,1,2].map(i=>1+(votes>>i&1))
      const itinerary=choices[0]===1?[0,1,2,3]:[0,2,1,3]
      for(let won=0;won<16;won++){
        const captions=[]
        for(const [act,zone] of itinerary.entries()){
          captions.push(t.open[zone],(won&1<<zone?t.success:t.failure)[zone])
          if(act<3)captions.push(t.decisions[act].responses[choices[act]-1])
        }
        assert.equal(new Set(captions).size,11)
        const ending=t.endings[resolution({choices,won})]
        const majority=choices[0]+choices[1]+choices[2]>4?1:0
        assert.equal(ending,t.endings[won===15?2:majority])
        assert.ok(!captions.join('').includes(t.endings[2].name))
      }
    }
  }
})
