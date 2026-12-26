import {guideFiles,guideIds,repoTag,taskNames,type GuideId} from './model'
import {fileOf,notes,pathOf,promptFor,published,viaFor} from './guide-content'

export function guideMarkdown(id:GuideId,origin:string,via:string,repository='') {
  const item=notes[id],source=viaFor(id,via)
  const tag='?via='+source
  const url=origin+pathOf(id)+tag
  const file=repository?repository+fileOf(id):origin+fileOf(id)+tag
  const body=item.blocks.map(block=>{
    if('h' in block) return '## '+block.h
    if('p' in block) return block.p
    if('table' in block) {
      const [first,...rest]=block.table
      return [first,first.map(()=>'---'),...rest].map(cells=>'| '+cells.join(' | ')+' |').join('\n')
    }
    return '~~~'+block.lang+'\n'+block.code+'\n~~~'
  })
  const refs=item.sources?.map(([text,link])=>`- [${text}](${link})`)
  return [
    '# '+item.title,
    `[All field notes](${repository?'README.md':origin+'/guides'+tag}) · ${item.kind} · ${published} · [Web edition](${url})`,
    item.summary,item.intro,
    `[Download ${guideFiles[id].file}](${file}) · [High five the cat](${origin}/${tag}) for a separate one-click browser test.`,
    '## Try the data',promptFor(id,file),
    '<details>\n<summary>Check the answer</summary>\n\n'+item.answer+'\n\n</details>',
    ...body,...(refs?['## References',refs.join('\n')]:[]),
    '## Try a browser action',
    `[${taskNames[item.task]}](${origin}/playground/${item.task}${tag}) is a related practice task with fictional data. [High five the cat](${origin}/${tag}) for a shorter test. One deliberate click returns a PAW code you can check on another device. Reading this article does not start either test.`
  ].join('\n\n')+'\n'
}

export function repositoryNotes(origin:string,raw:string) {
  const cat=origin+'/?via=github_guides'
  const title='Browser agent field notes'
  const list=guideIds.map(id=>`- [${notes[id].title}](${guideFiles[id].slug}.md) · [${guideFiles[id].file}](${raw}${fileOf(id)})\n\n  ${notes[id].summary}`)
  const index=[
    '# '+title,
    'Four worked examples for testing data extraction, comparison and action verification. Each one comes with a file you can give to an agent, an answer to check and a breakdown of the reasoning. All the data is fictional.',
    `[High five the cat](${cat}) to test a single browser action. The button issues a fresh code that another browser can verify. No account or payment is required.`,
    '## Pick a question',...list,
    '## How to use the examples',
    'Give the agent just the file and question from “Try the data”. Keep the worked solution for your own check. Ask for the selected IDs and intermediate totals so you can see exactly where a mismatch occurred.',
    `For hands-on browser tasks, open the [daily playground](${origin}/playground?via=github_guides). For a machine-readable list of the questions and files, see the [JSON index](index.json).`,
    '## Reproduce the flight experiment',
    'From the repository root, run the following commands with Node.js 24 and Python 3 available.',
    '~~~sh\nnpm ci\nnpm run study\nnpm run guides\nnpm test\n~~~',
    'The simulation reuses the flight generator in [missions.ts](../src/missions.ts). The [comparison script](../src/study.ts) writes no visitor data. The walkthroughs are generated from [one set of articles](../src/guide-content.ts).'
  ].join('\n\n')+'\n'
  const catalog=guideIds.map(id=>({title:notes[id].title,question:notes[id].challenge,file:raw+fileOf(id),
    article:raw.replace('/public','')+pathOf(id)+'.md',web:origin+pathOf(id)+'?via='+repoTag(id),
    optional_browser_test:origin+'/?via='+repoTag(id)}))
  return {index,catalog,cat,title}
}
