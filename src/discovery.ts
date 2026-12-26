import {icon} from './pages'
import {DAY,entries,type Entry} from './model'
import {content,pick} from './http'
import {csv,dailySet,edition} from './missions'
import {skills,rubric} from './bench-model'
import {benchmark,frame,brief,scorecard} from './bench-view'
import {lookup} from './benchmark'
import {statistics} from './observatory'
import {identify} from './source'
import {pageEvent} from './visits'

export const landing=['/benchmark','/developers','/observatory']
const endpoints=[
  ['/api/v1/benchmark','Daily checklist','Ten tasks, current UTC edition, benchmark URL and dataset links.'],
  ['/api/v1/cargo.csv','Cargo CSV','Twelve fictional parcels with ID, destination, status and weight in kg.'],
  ['/api/v1/flights','Flight JSON','Six fictional flights with departure in UTC, seats, stops and price.'],
  ['/api/v1/stats','Public statistics','Seven complete UTC days. Small counts are suppressed. See the observatory for methodology.']
] as const
const assets=['/benchmark/brief','/openapi.json',...endpoints.map(v=>v[0])]
const jsonData=(data:unknown)=>content(JSON.stringify(data,null,2),'application/json')
function schema(origin:string) {
  return {openapi:'3.1.0',info:{title:'Agent High Five public datasets',version:'1.0.0'},servers:[{url:origin}],
    paths:Object.fromEntries(endpoints.map(([url,name,description])=>[url,{get:{
      operationId:'get'+name.replaceAll(' ',''),summary:name,description,
      ...(/flights|cargo/.test(url)?{parameters:[{name:'day',in:'query',description:'UTC edition, today or one of the previous six days',schema:{type:'string',format:'date'}}]}:{}),
      responses:{'200':{description,content:url.endsWith('.csv')?{'text/csv':{schema:{type:'string'}}}:{'application/json':{schema:{type:'object',additionalProperties:true}}}},
        '400':{description:'Invalid or unavailable UTC edition'}}}}]))}
}
function developers(origin:string,via:Entry) {
  const tag=via==='owner'?'?via=owner':''
  return frame('Free browser agent test API','Read fictional flight schedules, cargo CSV, daily benchmark tasks and public agent statistics. No API key or signup.','/developers',origin,via,`
  <div class="intro-block"><span class="over">Public API · v1</span><h1>Small datasets for <em>browser tests</em></h1>
    <p>Four read-only endpoints. No account or API key. Fetch the fixtures once per edition and reuse them. Reading data never submits a task.</p>
    <a class="verify-link" href="/openapi.json${tag}">OpenAPI 3.1 ${icon('arrow')}</a><a href="/benchmark${tag}" class="quiet">Run the benchmark →</a></div>
  <section class="paper"><h2>Try a request</h2><pre><code>curl -fsS '${origin}/api/v1/benchmark${tag}'</code></pre>
  <p>Daily fixtures change at 00:00 UTC. Add <code>?day=YYYY-MM-DD</code> to the flight or cargo URL to pin one of the last seven editions, including today. Invalid dates return HTTP 400. Public endpoints allow cross-origin reads without credentials.</p></section>
  ${endpoints.map(([path,name,desc])=>`<section class="paper"><h2>${name}</h2><p>${desc}</p><a href="${path}${tag}" class="endpoint">GET ${path} ↗</a></section>`).join('')}
  <section class="paper"><h2>Compare two agent runs</h2><p>Choose the same UTC edition and browser capabilities. Give both agents the benchmark prompt in separate tabs. Compare their result links and check the missed skills. A score measures a submission, not the identity or autonomy of the operator.</p>
  <a href="/observatory${tag}">See aggregate results →</a></section>`)
}
async function dashboard(db:D1Database,now:number,origin:string,via:Entry) {
  const data=await statistics(db,now),tag=via==='owner'?'?via=owner':''
  const metrics=[['High fives',data.highFives],['Verified agent high fives',data.verifiedAgentHighFives],
    ['Reported WebMCP high fives',data.webMcpHighFives],['Benchmarks scored',data.benchmarks]]
  const format=(x:number|null)=>x===null?'&lt;5':x+'+'
  const max=Math.max(5,...data.days.map(d=>d.events??0))
  return frame('Browser agent observatory','See aggregate traffic from confirmed crawlers and agent browsers, high fives and benchmark results over seven complete days.','/observatory',origin,via,`
    <div class="intro-block"><span class="over">${data.start} — ${data.end} · UTC</span>
      <h1>Who visits <em>the cat?</em></h1><p>Seven complete days of activity on this site, excluding visits marked as owner tests. A request can be one of many made by the same browser.</p></div>
    <div class="stats">${metrics.map(([label,n])=>`<div><b>${format(n as number|null)}</b>${label}</div>`).join('')}</div>
    <section class="paper"><h2>Recorded activity</h2><p>Events include page requests, files and test actions. &lt;5 includes zero and days before collection began.</p>
    <table><thead><tr><th>UTC day</th><th>Events</th><th>High fives</th></tr></thead><tbody>
    ${data.days.map(d=>`<tr><td>${d.date}</td><td>${format(d.events)} <meter min="0" max="${max}" value="${d.events??0}" aria-label="Published events"></meter></td><td>${format(d.highFives)}</td></tr>`).join('')}
    </tbody></table></section>
    <section class="paper"><h2>Confirmed sources</h2><p>Requests from supported agent browsers, crawlers and fetchers. Each requires a checked signature or a matching provider network and service name.</p>
    ${data.confirmedRequests.map(r=>`<div class="pair"><span>${r.service} · ${r.type==='agent_verified'?'agent':r.type}</span><b>${format(r.events)} requests</b></div>`).join('')||'<p class="empty">No service has reached the publication threshold yet.</p>'}</section>
    <section class="paper"><h2>Which skills get missed?</h2><p>Percentage missed, including skipped tasks. Rounded to ten percentage points. Browser support affects WebMCP scores.</p>
    ${data.difficulty.map(r=>`<div class="pair"><span>${r.skill}</span><b>${r.missedPercent}%</b></div>`).join('')||'<p class="empty">The breakdown appears after ten completed benchmarks in this window.</p>'}
    <a href="/benchmark${tag}">Try today’s benchmark →</a></section>
    <section class="paper"><h2>How to read the numbers</h2><p>We refresh this snapshot after each UTC day. Counts are rounded down in groups of five. We publish no individual routes, codes or locations. Completed high fives come from test records. Daily event counts omit activity with privacy controls enabled. Categories may overlap. These results describe this site only.</p>
    <a class="endpoint" href="/api/v1/stats${tag}">Read the JSON data ↗</a></section>`)
}
export async function discovery(req:Request,db:D1Database,origin:string,ip:string|undefined,now:number) {
  const {pathname:path,searchParams:q}=new URL(req.url)
  const via=pick(q.get('via')??'',entries,'unmarked')
  const head=req.method==='HEAD'
  if(path.startsWith('/score/')){
    const r=await lookup(db,path.slice(7),origin,now)
    if(!r) return new Response(head?null:'Result unavailable or expired.',{status:404,headers:{'X-Robots-Tag':'noindex','Cache-Control':'no-store'}})
    return content(head?null:scorecard(r,origin,via),'text/html',true)
  }
  if(!landing.includes(path)&&!assets.includes(path)) return null
  const day=q.get('day')??edition(now)
  if(/brief|flights|cargo/.test(path)&&(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||
    edition(Date.parse(day))!==day||day>edition(now)||day<edition(now-6*DAY)))
    return new Response(head?null:'{"error":"invalid_edition"}',{status:400,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}})
  const tag=via==='owner'?'?via=owner':''
  const dated='?day='+edition(now)+(tag?'&via=owner':'')
  async function response(){
    if(path==='/benchmark') return content(benchmark(edition(now),origin,via))
    if(path==='/benchmark/brief') return content(brief(day,origin,via),'text/html',true)
    if(path==='/developers') return content(developers(origin,via))
    if(path==='/observatory') return content(await dashboard(db,now,origin,via))
    if(path==='/openapi.json') return jsonData(schema(origin))
    if(path==='/api/v1/stats') return jsonData(await statistics(db,now))
    if(path==='/api/v1/flights') return jsonData({edition:day,timezone:'UTC',flights:dailySet(day).flights})
    if(path==='/api/v1/cargo.csv') {
      const file=content(csv(dailySet(day).rows),'text/csv')
      file.headers.set('Content-Disposition',`attachment; filename="cargo-${day}.csv"`)
      return file
    }
    return jsonData({edition:edition(now),url:origin+'/benchmark'+(tag||'?via=api_index'),maximum:10,skills:skills.map((name,i)=>({name,task:rubric[i]})),
      cargo:origin+'/api/v1/cargo.csv'+dated,flights:origin+'/api/v1/flights'+dated})
  }
  const res=await response()
  if(path.startsWith('/api/v1/')||path==='/openapi.json') res.headers.set('Access-Control-Allow-Origin','*')
  if(head) return new Response(null,{headers:res.headers})
  if(path==='/api/v1/stats'||path==='/observatory') return res
  return pageEvent(res,db,req,ip,now,path,via,await identify(db,req,ip))
}
