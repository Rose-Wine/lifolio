import { defineConfig } from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'

const proxy = { '/api': process.env.API_TARGET || 'http://127.0.0.1:5000' }
export default defineConfig({
  plugins:[{
    name:'lifolio-offline-shell',
    apply:'build',
    writeBundle({dir},bundle){
      // Include lazy routes and fonts, not just the files visited during setup.
      const assets=['/','/theme.js','/paper.svg','/ring.svg','/library.png','/manifest.webmanifest',
        '/lifolio-180.png','/lifolio-192.png','/lifolio-512.png','/Lifolio.url',
        ...Object.keys(bundle).filter(file=>file.startsWith('assets/')).map(file=>'/'+file)]
      const hash=createHash('sha256')
      for(const path of assets)hash.update(readFileSync(join(dir,path==='/'?'index.html':path)))
      const worker=readFileSync(new URL('./public/sw.js',import.meta.url),'utf8')
      const version=hash.update(worker).digest('hex').slice(0,16)
      writeFileSync(join(dir,'sw.js'),`self.shell=${JSON.stringify({version,assets})}\n`+worker)
    }
  }],
  server: { port: 5174, strictPort: true, proxy, cors: false },
  preview: { proxy, cors: false }
})
