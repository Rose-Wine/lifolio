import mongoose from 'mongoose'
import { once } from 'node:events'
import { readConfig } from './config.js'
import { createApp } from './app.js'
import { User } from './user.js'
import { Task, Event } from './planner.js'
import { indexJournal } from './journal.js'
import { authRouter } from './auth.js'

async function checkDatabase() {
  const connection = mongoose.connection
  if (connection.readyState !== 1) throw new Error('Disconnected')
  await connection.db.command({ ping: 1 }, { timeoutMS: 4000 })
}

async function start() {
  const { uri, port, host } = readConfig(process.env)
  const production = process.env.NODE_ENV === 'production'
  const proxyHops=Number(process.env.TRUST_PROXY_HOPS || 0)
  if(!Number.isSafeInteger(proxyHops)||proxyHops<0)throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.')
  const auth = await authRouter({ secret: process.env.JWT_SECRET, secure: production })
  const app=createApp(checkDatabase,auth,{production,proxyHops})
  try {
    await mongoose.connect(uri, {
      dbName: 'lifolio',
      autoCreate: false,
      autoIndex: false,
      serverSelectionTimeoutMS: 10000
    })
    await checkDatabase()
  } catch (error) {
    // Driver messages can contain connection details. Only report a safe category.
    const reason = error.code === 8000 || error.code === 18 ? 'Check database credentials.'
      : ['ENOTFOUND', 'ECONNREFUSED', 'ETIMEOUT'].includes(error.code) ? 'Check DNS and cluster availability.'
      : 'Check cluster availability, credentials and the Atlas IP access list.'
    throw new Error('Database connection failed. ' + reason)
  }
  try {
    await Promise.all([User, Task, Event].map(model => model.createIndexes()))
    await indexJournal()
  } catch {
    throw new Error('Cannot initialize indexes. Check Atlas permissions and existing records.')
  }
  const server = app.listen(port, host)
  await once(server, 'listening')
  console.log('Lifolio API connected to MongoDB. Listening on port', port)
  const stop = () => server.close(() => mongoose.disconnect())
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

start().catch(async error => {
  console.error(error.code === 'EADDRINUSE' ? 'PORT is already in use.' : error.message)
  process.exitCode = 1
  await mongoose.disconnect()
})
