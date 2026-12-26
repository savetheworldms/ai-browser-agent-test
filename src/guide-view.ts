import {brand,icon,shell} from './pages'
import {guideFiles,guideIds,taskNames,type GuideId,type Entry} from './model'
import {fileOf,guidePaths,notes,pathOf,promptFor,published,viaFor} from './guide-content'
import {guideMarkdown} from './guide-markdown'
import {content} from './http'

const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const listTag=(via:Entry)=>via==='owner'?'owner':via.startsWith('github')?'github_guides':'guides'
const order=(id:GuideId)=>'0'+(guideIds.indexOf(id)+1)
const title='Browser agent field notes'
const summary='Free browser agent guides with worked examples, sample CSV and JSON files, and answers you can verify.'
const fileType=(id:GuideId)=>guideFiles[id].file.split('.').at(-1)!.toUpperCase()
const link=(via:string)=>'?via='+via
const badge=(id:GuideId)=>`<span class="byline">${order(id)} <i></i> ${notes[id].kind}</span>`
const spark=`<path d="M37 69q1 14 14 15-13 1-14 15-1-14-14-15 13-1 14-15Zm298 84q1 11 11 12-10 1-11 12-1-11-11-12 10-1 11-12Z" fill="#ffcc58" stroke-width="2.6"/>`
const art=`<svg aria-hidden="true" class="fare-art" viewBox="0 0 380 240" stroke="#251e39" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
<ellipse cx="187" cy="215" rx="120" ry="9" stroke="none" fill="#b9a2f5" opacity=".56"/>
<path d="M40 172Q-5 110 194 74T352 122" stroke-dasharray="4 9" opacity=".46" stroke-width="2.3"/>
${spark}
<g transform="rotate(-13 192 127)">
<rect x="83" y="58" width="207" height="120" rx="14" fill="#ffd273"/>
<path d="M91 80h180M113 59v120" stroke-width="2.5" stroke-dasharray="7 7"/>
</g>
<g transform="translate(80 3) rotate(-6 110 70)">
<path d="M34 128q-20-24-11-57l8-40q4-11 17-5l33 18q26-7 55-2l34-21q12-6 14 11l7 39q6 20-7 47z" fill="#ff9c4a"/>
<path d="m43 41 16 11-21 8zm129-4-16 13 22 9z" fill="#ffcfb1" stroke-width="2"/>
<path d="M102 44v12m-13-10v7m25-10v9" stroke-width="5"/>
<ellipse cx="103" cy="97" rx="43" ry="23" fill="#ffe5c0" stroke="none"/>
<g fill="#251e39" stroke="none"><ellipse cx="69" cy="78" rx="6" ry="8"/><ellipse cx="137" cy="78" rx="6" ry="8"/></g>
<path d="m99 87 4 4 5-4Z" fill="#251e39"/><path d="M103 91q-4 9-12 4m12-4q4 9 12 4m-74-11-22-5m21 14-21 3m148-12 30-7m-28 15 26 3" stroke-width="3"/>
<path d="M54 88h7m88 0h7" stroke-width="5" stroke="#ed6954"/></g>
<g transform="rotate(6 190 152)">
<path d="M72 109H308q14 0 14 14v16a14 14 0 0 0 0 28v21q0 12-14 12H72q-14 0-14-12v-21a14 14 0 0 0 0-28v-16q0-14 14-14Z" fill="#fffdf5"/>
<path d="M244 111v87" stroke-dasharray="6 7" stroke-width="2.5"/>
<g stroke-width="4"><path d="M266 134v41m8-41v41m17-41v41m9-41v41"/><path d="M282 134v41" stroke-width="7"/></g>
<g font-family="Nunito, sans-serif" font-weight="1000" stroke="none"><text x="88" y="167" fill="#837794" font-size="33">112</text><text x="174" y="170" fill="#7044ed" font-size="43">89</text></g>
<path d="m85 166 53-23m4 12h20m-7-7 7 7-7 7" stroke-width="3"/>
<path d="M83 106q5-21 27-16 22 4 18 23-5 18-21 10-29-2-24-17Zm162-1q6-23 27-16 24 6 16 25-7 16-22 8-24 0-21-17Z" fill="#ffb05c"/>
<path d="m97 115 1 5m10-4 1 6m149-7v5m11-4 1 5" stroke-width="2.4"/>
</g><circle cx="53" cy="131" r="4" fill="white" stroke-width="2.5"/><path d="M314 60h14m-7-7v14" stroke-width="3"/>
</svg>`

function frame(origin:string,via:Entry,body:string,id?:GuideId) {
  const section=link(listTag(via)),src=id?link(viaFor(id,via)):section
  const path=id?pathOf(id):'/guides'
  const heading=id?notes[id].title:title,desc=id?notes[id].summary:summary
  return shell(escape(heading)+' · Agent High Five',`
  <header>${brand.replace('href="/"','href="/'+src+'"')}<nav><a href="/playground${src}">Playground</a><a href="/${src}" class="verify-link">${icon('hand')}High five</a></nav></header>
  <main class="notes">${body}</main>
  <footer><span>Agent High Five</span><a href="/guides${section}">Field notes</a><a href="/guides/feed.xml${section}">RSS</a><a href="/privacy">Privacy</a></footer>`,`
  <link rel="canonical" href="${origin}${path}"><meta name="description" content="${escape(desc)}">
  <meta property="og:type" content="${id?'article':'website'}"><meta property="og:title" content="${escape(heading)}"><meta property="og:description" content="${escape(desc)}"><meta property="og:url" content="${origin}${path}">
  <link rel="alternate" type="application/rss+xml" href="/guides/feed.xml" title="${title}">
  ${id?'<link rel="alternate" type="text/markdown" href="'+path+'.md">':'<link rel="alternate" type="application/json" href="/guides/index.json">'}
  <link rel="stylesheet" href="/guides.css">${id?'<script defer src="/assets/guides.js"></script>':''}`)
}
function hub(via:Entry) {
  const tag=link(listTag(via))
  const href=(id:GuideId)=>pathOf(id)+link(viaFor(id,via))
  const lead=guideIds[0]
  return `<section class="library">
    <div class="page-title"><div><h1>Agent <em>field notes</em></h1>
    <p>Four puzzles for browser agents. Real files, fictional data and worked answers.</p></div>
    <div class="formats"><a href="/guides/index.json${tag}">JSON index</a><a href="/guides/feed.xml${tag}">RSS feed</a></div></div>
    <a class="lead" href="${href(lead)}"><div>${badge(lead)}
      <h2>${notes[lead].title}</h2><p>${notes[lead].summary}</p>
      <span class="open">Read the study ${icon('arrow')}</span></div>${art}</a>
    <div class="stories">${guideIds.slice(1).map(id=>`<a href="${href(id)}" class="story ${id}">
      ${badge(id)}<h2>${notes[id].title}</h2><p>${notes[id].summary}</p>
      <span class="read">Read guide · ${fileType(id)} included ${icon('arrow')}</span>
    </a>`).join('')}</div>
    <aside class="catlink"><div><h2>Can your agent click, too?</h2><p>A high five earns a code you can check on another device.</p></div>
    <a class="open" href="/${tag}">${icon('hand')}High five the cat</a></aside>
  </section>`
}

function article(id:GuideId,via:Entry,origin:string,local:boolean) {
  const item=notes[id],tag=link(viaFor(id,via)),section=link(listTag(via)),file=fileOf(id)+tag
  const next=guideIds[(guideIds.indexOf(id)+1)%guideIds.length]
  return `<article class="note ${id}" itemscope itemtype="https://schema.org/Article">
   <div class="trail"><a href="/guides${section}">← All field notes</a><a href="${pathOf(id)}.md${tag}">Read Markdown</a></div>
   ${badge(id)}<h1 itemprop="headline">${escape(item.title)}</h1>
   <p class="standfirst" itemprop="description">${escape(item.summary)}</p>
   <p class="meta"><time itemprop="datePublished" datetime="${published}">26 Dec 2026</time> · Fictional data · ${fileType(id)} included</p>
   <p>${escape(item.intro)}</p>
   <section class="exercise"><h2>Try the data</h2><p>${escape(item.challenge)}</p>
    <div class="try-actions"><a class="open" download="${guideFiles[id].file}" href="${file}">Download ${fileType(id)} ↓</a>
    <button id="copy-question" type="button" hidden>${icon('copy')}Copy task for an agent</button></div>
    <details id="question"><summary>Show task and file link</summary>
     <textarea id="question-text" rows="6" aria-label="Task for an agent" readonly>${escape(promptFor(id,origin+file))}</textarea>
     ${local?'<small>Only a browser with access to this Mac can open this local link.</small>':''}</details>
    <div role="status" id="copied"></div>
    <details class="answer"><summary>Check the answer</summary><p>${escape(item.answer)}</p></details>
   </section>
   <div itemprop="articleBody">${item.blocks.map(b=>{
     if('h' in b) return `<h2>${escape(b.h)}</h2>`
     if('p' in b) return `<p>${escape(b.p)}</p>`
     if('table' in b) return `<div class="table-wrap"><table>${b.table.map((row,i)=>{
       const tag=i?'td':'th'
       return `<tr>${row.map(cell=>`<${tag}>${escape(cell)}</${tag}>`).join('')}</tr>`
     }).join('')}</table></div>`
     return `<div class="snippet"><div>${b.lang}<button class="copy-snippet" hidden>${icon('copy')}Copy</button></div><pre tabindex="0"><code>${escape(b.code)}</code></pre></div>`
   }).join('')}</div>
   ${item.sources?`<section class="references"><h2>References</h2>${item.sources.map(([label,url])=>`<a href="${url}">${escape(label)} ↗</a>`).join('')}</section>`:''}
   <aside class="catlink"><div><h2>Try a browser action</h2><p>Give the cat a high five and bring back a verifiable PAW code. Or try the <a href="/playground/${item.task}${tag}">${taskNames[item.task]} mission</a>.</p></div><a class="open" href="/${tag}">${icon('hand')}High five the cat</a></aside>
   <a class="next-note" href="${pathOf(next)}${link(viaFor(next,via))}">Up next · ${escape(notes[next].title)} →</a>
  </article>`
}
function catalog(origin:string,via:Entry) {
  return {title,description:summary,fictional:true,published,guides:guideIds.map(id=>{
    const tag=link(viaFor(id,via))
    return {title:notes[id].title,summary:notes[id].summary,question:notes[id].challenge,
      url:origin+pathOf(id)+tag,markdown:origin+pathOf(id)+'.md'+tag,file:origin+fileOf(id)+tag,
      optional_browser_test:origin+'/'+tag,practice:origin+'/playground/'+notes[id].task+tag}
  })}
}
function feed(origin:string,via:Entry) {
  const items=catalog(origin,via).guides
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
    <title>${title}</title><link>${origin}/guides</link><description>${summary}</description><language>en</language>
    ${items.map((item,i)=>`<item><title>${escape(item.title)}</title><link>${escape(item.url)}</link>
    <guid>${origin}${pathOf(guideIds[i])}</guid><pubDate>${new Date(published+'T00:00:00Z').toUTCString()}</pubDate>
    <description>${escape(item.summary)}</description></item>`).join('')}</channel></rss>`
}
export function guideResponse(path:string,req:Request,via:Entry,origin:string,local:boolean,assets:Fetcher) {
  if(!guidePaths.includes(path)) return null
  const head=req.method==='HEAD'
  if(guideIds.some(id=>fileOf(id)===path)) return assets.fetch(req)
  if(path==='/guides/index.json') return content(head?null:JSON.stringify(catalog(origin,via),null,2),'application/json')
  if(path==='/guides/feed.xml') return content(head?null:feed(origin,via),'application/rss+xml')
  const id=guideIds.find(k=>path===pathOf(k)||path===pathOf(k)+'.md')
  if(id&&path.endsWith('.md')) {
    const res=content(head?null:guideMarkdown(id,origin,via),'text/markdown')
    res.headers.set('Link',`<${origin}${pathOf(id)}>; rel="canonical"`)
    return res
  }
  return content(head?null:frame(origin,via,id?article(id,via,origin,local):hub(via),id))
}
