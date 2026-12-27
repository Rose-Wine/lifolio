import {z} from 'zod'
import { randomUUID,createHash } from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import argon2 from 'argon2'
import { credentials, signup, profile, protectedProfile, vaultSetup, publicProfile, User } from './user.js'
import { journal } from './journal.js'

const proof=z.string().length(44).base64()
const digest=value=>createHash('sha256').update(value).digest('hex')
const recoveryRequest=z.strictObject({email:credentials.shape.email,proof})
const resetRequest=recoveryRequest.extend({vault:vaultSetup,nextProof:proof,credential:proof,remember:z.boolean()})
const hash = password => argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 })
const invalid = { error: 'Email or password is incorrect.' }
const expired = { error: 'Please log in again.' }

export async function authRouter({ secret, secure, users = User }) {
  if (!secret || secret.length < 32) throw new Error('Set a random JWT_SECRET of at least 32 characters.')
  const router = express.Router()
  const cookie = secure ? '__Host-lifolio' : 'lifolio'
  const options = { httpOnly: true, sameSite: 'lax', secure, path: '/' }
  const dummy = await hash(randomUUID())
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-7',
    legacyHeaders: false, skipSuccessfulRequests: true,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' }
  })

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    // The UI uses a same-origin proxy. Never allow cross-origin credentialed requests.
    const content=req.path.startsWith('/journal/files/')?'application/octet-stream':'application/json'
    if (req.method !== 'GET' && (!req.is(content) || req.get('X-Lifolio') !== '1' ||
      req.get('Sec-Fetch-Site') === 'cross-site')) {
      return res.status(403).json({ error: 'Request blocked.' })
    }
    next()
  }, cookieParser())
  router.use(['/auth/login','/auth/register','/auth/recover','/auth/reset','/auth/logout','/tasks','/events'], express.json({ limit: '20kb' }))

  function issue(res, user, id, status,remember=false) {
    const lifetime=(remember?30:7)*24*60*60
    const token = jwt.sign({}, secret, { subject: user.id, jwtid: id,
      expiresIn: lifetime, algorithm: 'HS256', issuer: 'lifolio' })
    res.cookie(cookie, token, { ...options, ...(remember?{maxAge:lifetime*1000}:{}) })
    res.status(status).json({ user: publicProfile(user) })
  }

  router.post('/auth/register', limit, async (req, res) => {
    const parsed = signup.extend({password:proof,remember:z.boolean()}).safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Enter a name, a valid email and a password of 15–256 characters.' })
    const { name, email, password } = parsed.data
    const id = randomUUID()
    const user = await users.create({ name, email, loginVersion:2, passwordHash: await hash(password), sessions: [id] })
    issue(res, user, id, 201,parsed.data.remember)
  })

  router.post('/auth/login', limit, async (req, res) => {
    const parsed = credentials.extend({password:proof,remember:z.boolean(),legacy:z.string().min(1).max(256).optional()}).safeParse(req.body)
    if (!parsed.success) return res.status(401).json(invalid)
    const { email, password } = parsed.data
    const user = await users.findOne({ email }).select('+passwordHash')
    const legacy=user&&user.loginVersion!==2
    if(legacy&&!parsed.data.legacy)return res.status(409).json({error:'Confirm the one-time sign-in upgrade.'})
    const matches=await argon2.verify(user?.passwordHash??dummy,legacy?parsed.data.legacy:password)
    if(!user||!matches||(!legacy&&parsed.data.legacy))return res.status(401).json(invalid)
    const id=randomUUID()
    const updates=legacy?{$set:{loginVersion:2,passwordHash:await hash(password),sessions:[id]}}:
      {$push:{sessions:{$each:[id],$slice:-10}}}
    const current=await users.findOneAndUpdate({_id:user.id,passwordHash:user.passwordHash},updates,{new:true})
    if(!current)return res.status(401).json(invalid)
    issue(res,current,id,200,parsed.data.remember)
  })

  router.post('/auth/recover',limit,async(req,res)=>{
    const parsed=recoveryRequest.safeParse(req.body)
    if(!parsed.success)return res.status(400).json(invalid)
    const user=await users.findOne({email:parsed.data.email,recoveryHash:digest(parsed.data.proof)})
    if(!user)return res.status(401).json({error:'Check your email and recovery key.'})
    res.json({user:{id:user.id,vault:user.vault}})
  })
  router.post('/auth/reset',limit,async(req,res)=>{
    const parsed=resetRequest.safeParse(req.body)
    if(!parsed.success)return res.status(400).json(invalid)
    const {email,proof:oldProof,nextProof,vault,credential,remember}=parsed.data
    const id=randomUUID()
    const filter={email,recoveryHash:digest(oldProof)}
    if(oldProof===nextProof||!await users.exists(filter))return res.status(401).json(invalid)
    const user=await users.findOneAndUpdate(filter,{$set:{
      passwordHash:await hash(credential),vault:{...vault,unified:true},sessions:[id],recoveryHash:digest(nextProof)
    }},{new:true})
    if(!user)return res.status(401).json(invalid)
    issue(res,user,id,200,remember)
  })

  // Match the token's session on each database operation so logout revokes it immediately.
  router.use((req, res, next) => {
    try {
      const { sub, jti } = jwt.verify(req.cookies[cookie], secret, { algorithms: ['HS256'], issuer: 'lifolio' })
      req.sessionFilter = { _id: sub, sessions: jti }
    } catch {
      if (req.path !== '/auth/logout') return res.status(401).json(expired)
    }
    next()
  })

  router.post('/auth/logout', async (req, res) => {
    if (req.sessionFilter) await users.updateOne(req.sessionFilter, { $pull: { sessions: req.sessionFilter.sessions } })
    res.clearCookie(cookie, options).sendStatus(204)
  })

  router.get('/auth/me', async (req, res) => {
    const user = await users.findOne(req.sessionFilter)
    if (!user) return res.status(401).json(expired)
    res.json({ user: publicProfile(user) })
  })

  router.put('/auth/profile', express.json({ limit: '160kb' }), async (req, res) => {
    const encrypted=!!req.body?.privateProfile
    const parsed = (encrypted?protectedProfile:profile).safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Check your profile fields and display name.' })
    if (req.get('X-Account') !== req.sessionFilter._id) return res.status(401).json(expired)
    if(!encrypted)return res.status(409).json({error:'Update Lifolio and unlock your profile first.'})
    const user = await users.findOneAndUpdate({...req.sessionFilter,vault:{$exists:true}}, { $set: parsed.data }, { new: true })
    if (!user) return res.status(401).json(expired)
    res.json({ user: publicProfile(user) })
  })

  router.use(async (req,res,next) => {
    if (!req.sessionFilter) return res.status(401).json(expired)
    if (req.get('X-Account') !== req.sessionFilter._id || !await users.exists(req.sessionFilter)) {
      return res.status(401).json(expired)
    }
    req.owner = req.sessionFilter._id
    next()
  })
  router.post('/auth/remember',limit,express.json({limit:'2kb'}),async(req,res)=>{
    if(!proof.safeParse(req.body?.credential).success)return res.status(400).json(invalid)
    const account=await users.findOne(req.sessionFilter).select('+passwordHash')
    if(!account||!await argon2.verify(account.passwordHash,req.body.credential))return res.status(401).json(invalid)
    issue(res,account,req.sessionFilter.sessions,200,true)
  })
  router.post('/vault',limit,express.json({limit:'160kb'}),async(req,res)=>{
    const vault=vaultSetup.safeParse(req.body?.vault)
    const fields=protectedProfile.safeParse(req.body?.profile)
    if(!vault.success||!fields.success)return res.status(400).json({error:'Invalid journal setup.'})
    if(!proof.safeParse(req.body.proof).success||!proof.safeParse(req.body.credential).success)
      return res.status(400).json(invalid)
    const current=await users.findOne({...req.sessionFilter,loginVersion:2}).select('+passwordHash')
    if(!current||!await argon2.verify(current.passwordHash,req.body.credential))return res.status(401).json(invalid)
    const user=await users.findOneAndUpdate({...req.sessionFilter,passwordHash:current.passwordHash,
      'vault.unified':{$ne:true},'vault.wrapped':current.vault?.wrapped??{$exists:false}},
      {$set:{vault:{...vault.data,unified:true},recoveryHash:digest(req.body.proof),...fields.data}},{new:true})
    if(!user)return res.status(409).json({error:'Reload to check your journal setup.'})
    res.json({user:publicProfile(user)})
  })
  router.use('/journal',journal)
  // Old clients must reload instead of writing readable planner text.
  router.use(['/tasks','/events'],(req,res)=>res.status(409).json({error:'Update Lifolio and unlock your journal first.'}))

  router.use((error, req, res, next) => {
    if (error.code === 11000) return res.status(409).json({ error: 'Could not create this account. Try logging in or use another email.' })
    if (error.status === 413 && req.path === '/auth/profile') {
      return res.status(413).json({ error: 'Your profile is too large to save. Try a smaller photo.' })
    }
    if ([400, 413, 415].includes(error.status)) return res.status(error.status).json({ error: 'Invalid request.' })
    res.status(503).json({ error: 'Account service unavailable. Please try again.' })
  })
  return router
}
