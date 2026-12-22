import { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'

const common = {
  id: z.uuid(),
  title: z.string().trim().min(1).max(120),
  date: z.iso.date(),
  time: z.union([z.literal(''), z.iso.time({ precision: -1 })]).default(''),
  notes: z.string().max(3000).default('')
}
const credit = z.strictObject({ amount: z.number().positive().max(1), counting: z.boolean() }).nullish()
export const taskFields = z.strictObject({
  ...common, status: z.enum(['Pending','Completed','Postponed']),
  goalId: z.uuid().optional(), milestoneId: z.uuid().optional(),
  goalIdCredit: credit, milestoneIdCredit: credit
}).refine(row => ['goalId','milestoneId'].every(field =>
  !row[field+'Credit'] || (row[field] && row.status === 'Completed')))
export const eventFields = z.strictObject({
  ...common, status: z.enum(['Scheduled','Attended','Missed','Cancelled']),
  important: z.boolean().default(true)
})

function model(name, extra) {
  const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    id: { type: String, required: true },
    title: String, date: String, time: String, notes: String, status: String,
    version: { type: Number, default: 1 }, ...extra
  }, { timestamps: true, id: false, versionKey: false })
  schema.index({ userId: 1, id: 1 }, { unique: true })
  schema.index({ userId: 1, date: 1, time: 1 })
  return mongoose.model(name, schema)
}
const step = new mongoose.Schema({ amount: Number, counting: Boolean }, { _id: false })
export const Task = model('Task', { goalId: String, milestoneId: String, goalIdCredit: step, milestoneIdCredit: step })
export const Event = model('Event', { important: Boolean })
export const planner = Router()

planner.post('/tasks/unlink', async (req,res) => {
  const parsed = z.strictObject({ field: z.enum(['goalId','milestoneId']), id: z.uuid() }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid task link.' })
  const { field, id } = parsed.data
  await Task.updateMany({ userId: req.owner, [field]: id },
    { $unset: { [field]: 1, [field+'Credit']: 1 }, $inc: { version: 1 } })
  res.sendStatus(204)
})

const conflict = { error: 'This record changed elsewhere. Reload to see the latest version.' }
for (const [path, Model, fields] of [['/tasks', Task, taskFields], ['/events', Event, eventFields]]) {
  const select = '-_id -userId -createdAt -updatedAt'
  planner.get(path, async (req,res) => {
    const query = z.strictObject({ date: z.iso.date().optional() }).safeParse(req.query)
    if (!query.success) return res.status(400).json({ error: 'Invalid date.' })
    res.json(await Model.find({ userId: req.owner, ...query.data }).select(select).sort({ date: 1, time: 1, createdAt: 1 }).lean())
  })
  planner.post(path, async (req,res) => {
    const parsed = fields.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Check the title, date, time, status and notes.' })
    await Model.create({ ...parsed.data, userId: req.owner })
    res.status(201).json({ ...parsed.data, version: 1 })
  })
  planner.route(path+'/:id').all((req,res,next) => {
    const version = Number(req.get('X-Version'))
    if (!z.uuid().safeParse(req.params.id).success || !Number.isSafeInteger(version) || version < 1) {
      return res.status(400).json({ error: 'Invalid record ID or version.' })
    }
    req.record = { id: req.params.id, userId: req.owner, version }
    next()
  }).put(async (req,res) => {
    const parsed = fields.safeParse(req.body)
    if (!parsed.success || parsed.data.id !== req.record.id) return res.status(400).json({ error: 'Check the record fields.' })
    const unset = {}
    for (const key of Object.keys(fields.shape)) if (!(key in parsed.data)) unset[key] = 1
    const row = await Model.findOneAndUpdate(req.record, {
      $set: parsed.data, $unset: unset, $inc: { version: 1 }
    }, { new: true }).select(select).lean()
    if (!row) return res.status(409).json(conflict)
    res.json(row)
  }).delete(async (req,res) => {
    const result = await Model.deleteOne(req.record)
    if (!result.deletedCount) return res.status(409).json(conflict)
    res.sendStatus(204)
  })
}
planner.use((err,req,res,next) => {
  if (err.code === 11000) return res.status(409).json(conflict)
  res.status(503).json({ error: 'Could not reach your planner. Please try again.' })
})
