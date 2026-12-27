import mongoose from 'mongoose'
import { z } from 'zod'

const name = z.string().trim().min(1).max(24)
const email = z.string().trim().toLowerCase().max(254).email()
export const credentials = z.strictObject({ email, password: z.string().min(1).max(256) })
export const signup = credentials.extend({ name, password: z.string().min(15).max(256) })
// Only the resized JPEG is stored on the account. An empty string clears it.
const photo = z.string().max(140000).refine(value => {
  if (!value) return true
  const prefix = 'data:image/jpeg;base64,'
  if (value.length > 140000 || !value.startsWith(prefix)) return false
  const encoded = value.slice(prefix.length)
  const bytes = Buffer.from(encoded, 'base64')
  return bytes.length > 12 && bytes.toString('base64') === encoded &&
    bytes.readUIntBE(0, 3) === 0xffd8ff && bytes.readUInt16BE(bytes.length - 2) === 0xffd9
})
export const profile = z.strictObject({
  photo: photo.optional(),
  name, motto: z.string().trim().max(90), bio: z.string().trim().max(2000),
  occupation: z.string().trim().max(100), location: z.string().trim().max(100),
  interests: z.string().trim().max(200)
})


const box=z.string().min(40).max(24000).base64()
export const vaultSetup=z.strictObject({
  format:z.literal(1),salt:z.string().length(24).base64(),
  wrapped:box.length(100),backup:box.length(100)
})
export const protectedProfile=profile.extend({
  privateProfile:box,motto:z.literal(''),bio:z.literal(''),occupation:z.literal(''),
  location:z.literal(''),interests:z.literal('')
})
const schema = new mongoose.Schema({
  loginVersion: Number,
  recoveryHash: {type:String,select:false},
  vault: mongoose.Schema.Types.Mixed,
  privateProfile: String,
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  sessions: { type: [String], select: false, default: [] },
  name: { type: String, required: true },
  photo: { type: String, default: '', maxlength: 140000 },
  motto: { type: String, default: 'One day at a time.' },
  bio: { type: String, default: '' },
  location: { type: String, default: '' },
  occupation: { type: String, default: '' },
  interests: { type: String, default: '' }
}, { timestamps: true })

export const User = mongoose.model('User', schema)

export function publicProfile(user) {
  return { id: user.id, email: user.email, ...(user.loginVersion?{loginVersion:user.loginVersion}:{}),
    ...(user.vault?{vault:user.vault,privateProfile:user.privateProfile}:{}),
    ...Object.fromEntries(Object.keys(profile.shape).map(key => [key, user[key]])) }
}
