import { z } from 'zod'
import { taskFields, eventFields } from './planner.js'

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const date = z.iso.date()
const budgetPeriod = z.union([month,z.string().startsWith('week-').refine(key=>{
  const start=key.slice(5)
  return date.safeParse(start).success && new Date(start+'T00:00:00Z').getUTCDay()===1
})])
const optionalDate = z.union([date,z.literal('')]).optional()
const amount = z.int().min(1).max(999999999900)
const notes = z.string().max(100000).optional()
const title = z.string().trim().min(1).max(120)
const category = z.string().trim().min(1).max(60)
const item = { id:z.uuid(), title, date, notes }
const file = { fileKey:z.uuid().optional(), filename:z.string().min(1).max(255).optional() }
const progress = {
  progress:z.number().min(0).max(100),
  countTotal:z.int().min(1).max(999999999).nullish(),
  count:z.int().nonnegative().nullish(), unit:z.string().max(24).optional()
}
function validCount(row) {
  if (row.countTotal == null) return row.count == null
  if (row.count == null || row.count > row.countTotal) return false
  const expected = row.count === row.countTotal ? 100 : !row.count ? 0 :
    Math.min(99.9, Math.max(0.1, Math.round(row.count*1000/row.countTotal)/10))
  return row.progress === expected
}

// Collection names are server-owned. The keys match existing journal record types.
export const records = new Map([
  ['Steps',['dailySteps',z.strictObject({id:date,date,steps:z.literal('*')}).refine(r=>r.id===r.date)]],
  ['Sleep',['dailySleep',z.strictObject({id:date,date,bedtime:z.literal('*'),wake:z.literal('*')}).refine(r=>r.id===r.date)]],
  ['Task', ['tasks',taskFields]],
  ['Event', ['events',eventFields]],
  ['Expense', ['expenses',z.strictObject({
    ...item, amount, category, belongingId:z.uuid().optional()
  })]],
  ['Belonging', ['belongings',z.strictObject({
    ...item, ...file, category, acquisition:z.enum(['Purchased','Gift','Other']),
    price:z.int().min(0).max(999999999900).nullable(), giver:z.string().max(80).optional(), warranty:optionalDate
  }).refine(r=>r.acquisition==='Purchased'||r.price===null)]],
  ['Budget', ['budgets',z.strictObject({id:budgetPeriod,amount})]],
  ['Reflection', ['diaryentries',z.strictObject({
    id:date, text:z.string().max(500000), showOnTimeline:z.boolean()
  })]],
  ['Memory', ['littlemoments',z.strictObject({
    ...item,title:z.string().trim().min(1).max(240),category:z.string().max(60).optional(),needsReview:z.boolean().optional()
  })]],
  ['Life event', ['lifeevents',z.strictObject({...item,category:z.string().max(60).optional()})]],
  ['Monthly goal', ['monthlygoals',z.strictObject({
    id:z.uuid(), month, title, notes, ...progress, previous:z.number().min(0).max(100).optional()
  }).refine(validCount)]],
  ['Milestone', ['milestones',z.strictObject({
    ...item,...progress,start:date,target:date,completed:optionalDate,status:z.enum(['Planned','In progress','Completed'])
  }).refine(r=>validCount(r)&&r.start<=r.target&&r.date===(r.completed||r.target)&&
    (r.progress===100?!!r.completed&&r.completed>=r.start&&r.status==='Completed':!r.completed&&r.status!=='Completed'))]],
  ['Achievement', ['achievements',z.strictObject({...item,...file,category,pdf:z.boolean().optional()})]],
  ['Preference', ['preferences',z.strictObject({id:z.literal('sidebar'),collapsed:z.boolean()})]]
])

const change = z.strictObject({
  type:z.string(), id:z.string().max(40), version:z.int().nonnegative(), value:z.unknown()
})
export function parseChanges(body) {
  const parsed=z.array(change).min(1).max(5000).safeParse(body)
  if (!parsed.success) return null
  const keys=new Set()
  for (const entry of parsed.data) {
    const key=entry.type+':'+entry.id
    const spec=records.get(entry.type)
    if (!spec || keys.has(key)) return null
    keys.add(key)
    if (entry.value===null) {
      if (!entry.version) return null
      continue
    }
    const {sealed,...fields}=entry.value??{}
    const result=spec[1].safeParse(fields)
    if (!result.success || result.data.id!==entry.id || !!result.data.fileKey!==!!result.data.filename) return null
    entry.value=result.data
    if(sealed!==undefined){
      if(!z.string().min(40).max(4100000).base64().safeParse(sealed).success)return null
      for(const field of ['text','notes','title','category','giver','filename','unit']){
        if(entry.value[field] && entry.value[field]!=='*')return null
      }
      entry.value.sealed=sealed
    }
  }
  return parsed.data
}
