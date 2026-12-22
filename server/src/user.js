import mongoose from 'mongoose'
import { z } from 'zod'

const name = z.string().trim().min(1).max(24)
const email = z.string().trim().toLowerCase().max(254).email()
export const credentials = z.strictObject({ email, password: z.string().min(1).max(256) })
export const signup = credentials.extend({ name, password: z.string().min(15).max(256) })
export const profile = z.strictObject({
  name, motto: z.string().trim().max(90), bio: z.string().trim().max(2000),
  occupation: z.string().trim().max(100), location: z.string().trim().max(100),
  interests: z.string().trim().max(200)
})

const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  sessions: { type: [String], select: false, default: [] },
  name: { type: String, required: true },
  motto: { type: String, default: 'One day at a time.' },
  bio: { type: String, default: '' },
  location: { type: String, default: '' },
  occupation: { type: String, default: '' },
  interests: { type: String, default: '' }
}, { timestamps: true })

export const User = mongoose.model('User', schema)

export function publicProfile(user) {
  return { id: user.id, email: user.email,
    ...Object.fromEntries(Object.keys(profile.shape).map(key => [key, user[key]])) }
}
