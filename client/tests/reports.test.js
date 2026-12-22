import test from 'node:test'
import assert from 'node:assert/strict'
import {reportRange,summarize} from '../src/reportData.js'
import {sample,money,useKyatSamples} from '../src/data.js'

test('Myanmar kyat samples update without changing other expenses or budgets',()=>{
  const db=sample('2026-12-21')
  delete db.currency
  db.rows[8].amount=85000
  db.rows[9].amount=42500
  db.rows[10].amount=45000
  db.rows[10].belongingId='linked'
  db.targets={'2026-12':3000000,'2026-11':3000000}
  const result=useKyatSamples(db)
  assert.equal(money(result.rows[8].amount),'4,500 MMK')
  assert.equal(result.rows[9].amount,42500)
  assert.equal(result.rows[10].amount,45000)
  assert.equal(result.targets['2026-11'],3000000)
  assert.equal(money(result.targets['2026-12']),'300,000 MMK')
  assert.equal(useKyatSamples(result),result)
})

test('Monthly goals use Calendar progress and stay separate across a shared week',()=>{
  const db=sample('2026-12-30')
  const month=reportRange('2026-12-30',false)
  assert.equal(summarize(db,month).goalMonths[0].complete,false)
  db.goals=[{month:'2026-12',progress:100},{month:'2026-12',progress:55},{month:'2027-01',progress:0}]
  const weeks=summarize(db,reportRange('2026-12-30',true)).goalMonths
  assert.deepEqual(weeks.map(g=>[g.month,g.finished,g.goals.length]),[['2026-12',1,2],['2027-01',0,1]])
  assert.equal(weeks[0].complete,false)
  db.goals[1].progress=100
  assert.equal(summarize(db,month).goalMonths[0].complete,true)
})

test('Weekly and monthly reports use separate budgets and the same records',()=>{
  const day='2026-12-21',db=sample(day)
  const week=reportRange(day,true),month=reportRange(day,false)
  db.targets[week.budgetKey]=25000
  const w=summarize(db,week),m=summarize(db,month)
  assert.equal(w.spent,750000)
  assert.equal(m.spent,1950000)
  assert.equal(w.done,2)
  assert.equal(m.undone,3)
  assert.equal(w.target,25000)
  assert.equal(m.target,30000000)
  assert.equal(w.categories.reduce((sum,[,amount])=>sum+amount,0),w.spent)
})

test('Periods include leap days and weeks that span two years',()=>{
  assert.equal(reportRange('2027-01-03',true).start,'2026-12-28')
  assert.equal(reportRange('2024-02-02',false).end,'2024-02-29')
})

test('Reports list achievements newest first and use actual milestone completion dates',()=>{
  const db=sample('2026-12-21')
  db.rows.push(
    {type:'Achievement',date:'2026-12-21',title:'First'},
    {type:'Achievement',date:'2026-12-25',title:'Second'},
    {type:'Achievement',date:'2026-12-20',title:'Earlier'},
    {type:'Milestone',date:'2026-12-21',title:'Open'},
    {type:'Milestone',date:'2026-12-28',completed:'2026-12-22',title:'Finished early'}
  )
  const week=summarize(db,reportRange('2026-12-21',true))
  assert.deepEqual(week.achievements.map(r=>r.title),['Second','First'])
  assert.deepEqual(week.milestones.map(r=>r.title),['Finished early'])
  assert.equal(summarize(db,reportRange('2026-12-21',false)).achievements.length,3)
})

test('Daily spending adds receipts, compares consecutive days and leaves future gaps',()=>{
  const day='2026-12-21',db=sample(day)
  const {daily,spent}=summarize(db,reportRange(day,false),day)
  assert.equal(daily.length,31)
  assert.equal(daily[18].amount,0)
  assert.equal(daily[19].change,1200000)
  assert.deepEqual(daily[20],{date:day,amount:750000,change:-450000})
  assert.equal(daily[21].amount,null)
  assert.equal(daily.reduce((sum,d)=>sum+(d.amount??0),0),spent)
  const week=summarize(db,reportRange(day,true),day).daily
  assert.equal(week.length,7)
  assert.equal(week[0].change,null)
  assert.equal(week[0].amount,750000)
})
