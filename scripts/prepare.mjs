// Only generate files. Cloud resources and deployment are separate operations.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const path='wrangler.public.jsonc'
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
const prev=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null
const vars=config.vars
const origin=process.env.PUBLIC_ORIGIN??prev?.vars.PUBLIC_ORIGIN
const id=process.env.D1_DATABASE_ID??prev?.d1_databases[0].database_id
if(!/^https:\/\/agent-high-five\.[a-z0-9-]+\.workers\.dev$/.test(origin)) throw Error('Set PUBLIC_ORIGIN to your real HTTPS workers.dev origin, without a trailing slash.')
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||/^0[-0]+$/.test(id)) throw Error('Set D1_DATABASE_ID to your provisioned D1 database UUID.')
config.d1_databases[0].database_id=id
vars.MODE='production'
vars.PUBLIC_ORIGIN=origin
const google=process.env.GOOGLE_SITE_VERIFICATION??prev?.vars.GOOGLE_SITE_VERIFICATION
if(google){
  if(!/^[A-Za-z0-9_-]{20,128}$/.test(google)) throw Error('Invalid Google verification tag')
  vars.GOOGLE_SITE_VERIFICATION=google
}
vars.OBSERVATION_START_UTC=process.env.OBSERVATION_START_UTC??prev?.vars.OBSERVATION_START_UTC??''
vars.EXCLUDE_WINDOWS_UTC=process.env.EXCLUDE_WINDOWS_UTC??prev?.vars.EXCLUDE_WINDOWS_UTC??'[]'
function valid(value) {
  return typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?Z$/.test(value) && Number.isFinite(Date.parse(value))
}
if(vars.OBSERVATION_START_UTC&&!valid(vars.OBSERVATION_START_UTC)) throw Error('Invalid UTC observation start')
const windows=JSON.parse(vars.EXCLUDE_WINDOWS_UTC)
if(!Array.isArray(windows)||windows.length>20||windows.some(p=>!Array.isArray(p)||p.length!==2||!p.every(valid)||Date.parse(p[0])>=Date.parse(p[1]))) throw Error('Expected up to 20 pairs of increasing ISO UTC times')
const readme=readFileSync('README.md','utf8')
const result=readme.replace(/https:\/\/agent-high-five\.[a-z0-9-]+\.workers\.dev(?=\/)/g,origin)
  .replace(/<!-- live -->[\s\S]*?<!-- end-live -->/,`<!-- live -->
[Try the live test](${origin}/?via=github)

> Open ${origin}/?via=github_prompt in your browser. Give the cat one high five. Return the exact confirmation code and the page URL. Tell me where you stopped if you cannot finish.
<!-- end-live -->`)
if(!result.includes(origin+'/?via=github')) throw Error('Missing link markers in README.md')
writeFileSync(path,JSON.stringify(config,null,2)+'\n')
writeFileSync('README.md',result)
console.log('Public configuration and README prepared locally. No upload performed.')
