import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'

await build({entryPoints:['src/study.ts'],bundle:true,platform:'node',format:'esm',outfile:'.wrangler/flight-study.mjs'})
const {flightStudy}=await import('../.wrangler/flight-study.mjs')
const {csv,summary}=flightStudy()
mkdirSync('public/guides',{recursive:true})
writeFileSync('public/guides/flight-options.csv',csv)
writeFileSync('src/flight-study.json',JSON.stringify(summary,null,2)+'\n')
console.log(summary)
