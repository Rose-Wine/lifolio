import test from 'node:test'
import assert from 'node:assert/strict'
import {sleepMinutes,sleepStartDate,duration,activityRows,activitySeries,activitySummary,stepDetector} from '../src/activity.js'
import {reportRange,summarize} from '../src/reportData.js'
import {hydrate} from '../src/journal.js'
import {snapshot,enqueue} from '../src/offline.js'

const day='2026-12-28',sleep={bedtime:'23:15',wake:'06:45'}
test('the selected date is the wake date, including across the new year',()=>{
  assert.equal(sleepStartDate('2027-01-01','23:00','07:00'),'2026-12-31')
  assert.equal(sleepStartDate(day,'01:00','07:00'),day)
  assert.equal(sleepStartDate(day,'','07:00'),null)
  assert.match(activitySummary(sleep),/last night/)
})
test('sleep crosses midnight or starts after midnight, and ambiguous times are rejected',()=>{
  assert.equal(sleepMinutes('23:15','06:45'),450)
  assert.equal(sleepMinutes('00:15','05:30'),315)
  assert.equal(sleepMinutes('23:59','00:00'),1)
  assert.equal(sleepMinutes('05:00','05:00'),null)
  assert.equal(sleepMinutes('24:00','07:00'),null)
  assert.equal(duration(450),'7h 30m')
  assert.match(activitySummary(sleep,1234),/I slept for 7h 30m.*I walked 1,234 steps/)
  assert.equal(activitySummary(null,0),'I walked 0 steps.')
})

test('daily records sync independently including edits, removal and explicit zero',()=>{
  const original=snapshot({id:'a'},hydrate([]))
  const append=(r,type,fields)=>enqueue(r,{rows:activityRows(r.journal.rows,type,day,fields)})
  const both=append(append(original,'Sleep',sleep),'Steps',{steps:0})
  const changed=append(both,'Steps',{steps:23})
  assert.equal(changed.queue.at(-1).changes[0].version,1)
  assert.equal(changed.journal.rows.length,2)
  const cleared=append(changed,'Sleep',null)
  assert.equal(cleared.journal.rows[0].steps,23)
  assert.equal(cleared.queue.at(-1).changes[0].value,null)
  for(const steps of [-1,1.2,1000000])assert.throws(()=>append(both,'Steps',{steps}))
})

test('weekly and monthly charts keep missing dates blank and respect period boundaries',()=>{
  const rows=activityRows(activityRows(activityRows([],'Steps',day,{steps:0}),'Sleep',day,sleep),'Steps','2027-01-01',{steps:176})
  for(const weekly of [true,false]){
    const {daily}=summarize({rows,targets:{},reflections:{}},reportRange(day,weekly),day)
    const points=activitySeries(rows,daily)
    assert.equal(points.length,weekly?7:31)
    assert.deepEqual(points.find(p=>p.date===day),{date:day,sleep:450,steps:0})
    assert.equal(points.find(p=>p.date==='2026-12-29').steps,null)
    assert.equal(points.some(p=>p.steps===176),weekly)
  }
})

test('motion ignores absent readings and repeated samples of one peak',()=>{
  const detect=stepDetector()
  assert.equal(detect(null,0),null)
  const peaks=[9.8,12,12,9.8,12,9.8,9.8,12].map((z,i)=>detect({x:0,y:0,z},i*70))
  assert.deepEqual(peaks,[false,true,false,false,false,false,false,true])
})
