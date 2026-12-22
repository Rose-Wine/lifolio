import test from 'node:test'
import assert from 'node:assert/strict'
import {separateNotes} from '../src/data.js'
import {timeline} from '../src/timeline.js'
import {reportRange,summarize} from '../src/reportData.js'

const date='2026-12-22'
test('Daily memories stay off the profile and have a separate report count',()=>{
  const db={rows:[
    {type:'Memory',title:'Tea with friends',date},
    {type:'Memory',title:'A morning walk',date},
    {type:'Life event',title:'Graduation',date},
    {type:'Milestone',title:'Finished my course',completed:date,date},
    {type:'Achievement',title:'Merit award',date}
  ],reflections:{},targets:{}}
  assert.deepEqual(timeline(db,date).map(e=>e.title),['Graduation','Finished my course','Merit award'])
  const report=summarize(db,reportRange(date,false))
  assert.equal(report.memories,2)
  assert.equal(report.lifeEvents,1)
})
test('Legacy entries keep their text and date without automatic timeline exposure',()=>{
  const note={id:'old',type:'Life note',date,title:'An old note',notes:'Details'}
  const db=separateNotes({rows:[note]})
  assert.deepEqual(db.rows,[{...note,type:'Memory',needsReview:true}])
  assert.deepEqual(timeline(db,date),[])
  assert.deepEqual(separateNotes(db),db)
})
