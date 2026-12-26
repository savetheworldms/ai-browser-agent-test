import {build} from 'esbuild'
import {mkdirSync,writeFileSync} from 'node:fs'

const origin=process.env.PUBLIC_ORIGIN||'https://agent-high-five.m-sterlikov.workers.dev'
const repo=process.env.GUIDE_REPOSITORY||'savetheworldms/ai-browser-agent-test'
if(!/^https:\/\/[a-z0-9.-]+$/.test(origin)||!/^[-\w.]+\/[-\w.]+$/.test(repo)) throw Error('Invalid public location')
const raw='https://raw.githubusercontent.com/'+repo+'/main/public'
await build({stdin:{contents:"export * from './src/guide-markdown'; export * from './src/model'",resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'esm',outfile:'.wrangler/guide-renderer.mjs'})
const {guideIds,guideFiles,guideMarkdown,repositoryNotes}=await import('../.wrangler/guide-renderer.mjs')
const {index,catalog,title}=repositoryNotes(origin,raw)
mkdirSync('guides',{recursive:true})
for(const id of guideIds) {
  writeFileSync('guides/'+guideFiles[id].slug+'.md',guideMarkdown(id,origin,'github',raw))
}
writeFileSync('guides/README.md',index)
writeFileSync('guides/index.json',JSON.stringify({name:title,fictional:true,guides:catalog},null,2)+'\n')
writeFileSync('llms.txt',[
  '# Agent High Five',
  '',
  '> Free browser practice, worked examples and fictional datasets. Reading a file has no side effects on the tests.',
  '',
  '## Browser tests',
  '',
  '- [High five a space cat]('+origin+'/?via=github_llms): Optional single click and a verifiable PAW code.',
  '- [Ten-skill benchmark]('+origin+'/benchmark?via=github_llms): Optional daily test with a shareable result.',
  '- [Public API]('+origin+'/developers?via=github_llms): Read-only datasets and OpenAPI.',
  '- [Observatory]('+origin+'/observatory?via=github_llms): Seven completed UTC days of grouped statistics.',
  '- [Daily missions]('+origin+'/playground?via=github_llms): Forms, data extraction and flight selection.',
  '',
  '## '+title,
  '',
  ...catalog.map(item=>'- ['+item.title+']('+item.article+') · [Sample data]('+item.file+')'),
  '- [Questions and files in JSON]('+raw.replace('/public','')+'/guides/index.json)',
  ''
].join('\n'))
console.log('Generated '+guideIds.length+' Markdown articles, an index, a JSON catalog and llms.txt.')
