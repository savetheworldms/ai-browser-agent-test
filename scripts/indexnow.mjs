// Run --prepare once before deployment. --submit is an explicit, one-off notification.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
const files=readdirSync('public').filter(n=>/^indexnow-[0-9a-f]{32}\.txt$/.test(n))
if(process.argv[2]==='--prepare'){
  if(!files.length){
    const key='indexnow-'+randomBytes(16).toString('hex')
    writeFileSync('public/'+key+'.txt',key,{flag:'wx'})
  }
  console.log('IndexNow verification file prepared locally.')
} else if(process.argv[2]==='--submit'){
  if(files.length!==1) throw Error('Expected one IndexNow verification file.')
  const base=JSON.parse(readFileSync('wrangler.public.jsonc','utf8')).vars.PUBLIC_ORIGIN
  if(!/^https:\/\/agent-high-five\.[a-z0-9-]+\.workers\.dev$/.test(base)) throw Error('Unexpected public origin')
  const key=files[0].slice(0,-4), keyLocation=base+'/'+files[0]
  async function get(url){
    const result=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
    if(!result.ok) throw Error('Check the live deployment. HTTP '+result.status)
    return result.text()
  }
  if((await get(keyLocation)).trim()!==key) throw Error('Verification file mismatch')
  const site=await get(base+'/sitemap.xml?via=owner')
  const urls=[...site.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1])
  const filter=process.argv.slice(3)
  const urlList=urls.filter(u=>!filter.length||filter.includes(new URL(u).pathname))
  if(!urlList.length||urlList.length>100||!urlList.every(u=>u.startsWith(base+'/')&&/^\/[a-z0-9/-]*$/.test(u.slice(base.length)))) throw Error('Invalid URL list')
  const response=await fetch('https://api.indexnow.org/indexnow',{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host:new URL(base).hostname,key,keyLocation,urlList}),
    signal:AbortSignal.timeout(20000)})
  console.log('IndexNow status',response.status,'URLs',urlList.length)
  if(!response.ok) process.exitCode=1
} else throw Error('Use --prepare before deployment or --submit [paths] after deployment')
