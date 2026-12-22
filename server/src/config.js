export function readConfig(env) {
  const port = Number(env.PORT ?? 5000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.')
  }
  const uri = env.MONGODB_URI?.trim()
  if (!uri || !URL.canParse(uri)) throw new Error('Check MONGODB_URI in server/.env.')
  const url = new URL(uri)
  if (!['mongodb+srv:', 'mongodb:'].includes(url.protocol) || url.pathname !== '/lifolio') {
    throw new Error('MONGODB_URI must select the /lifolio database.')
  }
  return { uri, port, host: env.HOST || '127.0.0.1' }
}
