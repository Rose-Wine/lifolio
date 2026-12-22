import test from 'node:test'
import assert from 'node:assert/strict'
import {stepCount,countPercent,withProgress} from '../src/progress.js'
import {summarize,reportRange} from '../src/reportData.js'

const day='2026-12-22'
const course={count:0,countTotal:112,unit:'videos',progress:0}

test('112 videos complete a goal only on the final increment',()=>{
  let goal={...course,type:'Monthly goal',month:'2026-12'}
  assert.equal(stepCount(goal,-1,day),goal)
  const completed=()=>summarize({rows:[],goals:[goal],targets:{},reflections:{}},reportRange(day,false)).goalMonths[0].complete
  for(let i=1;i<=112;i++){
    goal=stepCount(goal,1,day)
    assert.equal(goal.count,i)
    assert.equal(completed(),i===112)
    if(i===56)assert.equal(goal.progress,50)
  }
  assert.equal(stepCount(goal,1,day),goal)
  assert.ok(countPercent(9999,10000)<100)
})

test('Milestone completion uses the actual day and undo restores the target',()=>{
  const item={...course,type:'Milestone',start:'2026-12-01',target:'2027-01-10',count:111}
  const done=stepCount(item,1,day)
  assert.equal(done.status,'Completed')
  assert.equal(done.date,day)
  const reopened=stepCount(done,-1,day)
  assert.equal(reopened.status,'In progress')
  assert.equal(reopened.completed,'')
  assert.equal(reopened.date,item.target)
  assert.equal(reopened.count,111)
  assert.equal(withProgress(done,{countTotal:224},day).progress,50)
  assert.equal(withProgress(item,{countTotal:null,progress:75},day).progress,75)
})
