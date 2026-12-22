import express from 'express'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {join} from 'node:path'

export function createApp(checkDatabase, auth, {production=false, proxyHops=0}={}) {
  const app = express()
  app.disable('x-powered-by')
  if(proxyHops)app.set('trust proxy',proxyHops)
  app.use((_req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY'})
    next()
  })
  app.get('/api/health', async (_req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      await checkDatabase()
      res.json({ status: 'ok', database: 'connected' })
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unavailable' })
    }
  })
  if (auth) app.use('/api', auth)
  if(production){
    const dist=fileURLToPath(new URL('../../client/dist/',import.meta.url))
    if(!existsSync(join(dist,'index.html')))throw new Error('Build the client before starting the production server.')
    app.use(express.static(dist,{
      setHeaders(res,file){
        if(file.endsWith('.html')){
          res.set('Cache-Control','no-cache')
          res.set('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'")
        }
      }
    }))
  }
  app.use((_req, res) => res.status(404).json({ error: 'Route not found' }))
  return app
}
