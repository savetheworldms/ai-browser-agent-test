import {guidePaths,notes,pathOf} from './guide-content'
import {guideResponse} from './guide-view'
import {guideIds} from './model'
import {bad, content, freshCode, json, keys, pick, uuid} from './http'
import {csv,dailySet,edition,grade,question,taskDetails} from './missions'
import {entries,HOUR,tasks,taskNames,TTL,type Task, type Entry, type PracticeReceipt} from './model'
import {identify} from './source'
import {pageEvent,record} from './visits'
import {playground,exercise} from './play-view'

export const labPaths=['/playground',...tasks.map(task=>'/playground/'+task)]
const resources=[...labPaths,...guidePaths,'/playground/tasks.json','/llms.txt','/playground/cargo.csv','/playground/cargo.json']
const catalog=(origin:string,day:string,via:Entry)=>({
  name:'Agent High Five browser playground',edition:day,refresh:'00:00 UTC',
  safety:'Fictional practice only. No account, payment or real-world booking. Loading data does not submit a task.',
  result:'Correct submissions return a fresh LAB code. Verification shows the task and UTC time, not an identity.',
  verify:origin+'/?via='+(via==='owner'?'owner':'playground')+'#verify',tasks:tasks.map(task=>({
    id:task,name:taskNames[task],skill:taskDetails[task].skill,url:origin+'/playground/'+task+'?via='+(via==='owner'?'owner':'catalog'),goal:question(task,day)
  })),
  samples:{csv:origin+'/playground/cargo.csv'+(via==='owner'?'?via=owner':''),
    json:origin+'/playground/cargo.json'+(via==='owner'?'?via=owner':'')}
})
function index(origin:string,via:Entry) {
  const owner=via==='owner'?'?via=owner':'?via=llms'
  const route=via==='owner'?owner:'?via=catalog'
  return `# Agent High Five

> Free browser automation practice with fictional data, no sign-in and no purchases. The tests issue verifiable codes for successful submissions. Reading any page or dataset is passive.

## Browser agent benchmark and public resources

- [Daily ten-skill benchmark](${origin}/benchmark${owner}): A voluntary browser test that returns a shareable score. The final high five is optional.
- [Public API](${origin}/developers${owner}): Read-only datasets and OpenAPI schema.
- [Agent observatory](${origin}/observatory${owner}): Aggregates for seven complete UTC days.

## Browser tests

- [Single interaction](${origin}/${owner}): A button or optional WebMCP high five.
- [Browser agent playground](${origin}/playground${route}): Three daily practice tasks.
${tasks.map(t=>`- [${taskDetails[t].title}](${origin}/playground/${t}${route}): ${taskDetails[t].description}`).join('\n')}

## Field notes

- [Browser agent field notes](${origin}/guides${owner}): Four worked examples with fictional data, code and answers.
${guideIds.map(id=>`- [${notes[id].title}](${origin}${pathOf(id)}.md${owner}): ${notes[id].summary}`).join('\n')}
- [Guide catalog](${origin}/guides/index.json${owner}): Questions, source files and Markdown links.
- [RSS](${origin}/guides/feed.xml${owner})

## Data

- [Task catalog](${origin}/playground/tasks.json${owner}): Current goals and URLs, updated daily at 00:00 UTC.
- [Example cargo data in CSV](${origin}/playground/cargo.csv${owner})
- [Example cargo data in JSON](${origin}/playground/cargo.json${owner})
- [Code verification](${origin}/${owner}#verify): Codes are valid for 30 days. Anyone with a code can check it.
- [Privacy](${origin}/privacy)
`
}

export async function practicePage(req:Request,db:D1Database,origin:string,local:boolean,ip:string|undefined,now:number,assets:Fetcher) {
  const {pathname:path,searchParams:q}=new URL(req.url)
  if(!resources.includes(path)) return null
  const head=req.method==='HEAD',day=edition(now)
  const via=pick(q.get('via')??'',entries,'unmarked')
  const response=await serve()
  if(!head&&response?.ok) {
    try {
      const client=await identify(db,req,ip)
      await db.prepare(`INSERT INTO practice_counts VALUES(?,?,?,?,1)
        ON CONFLICT(hour_utc,resource,via,request_class) DO UPDATE SET count=count+1`)
        .bind(Math.floor(now/HOUR)*HOUR,path,via,client.kind).run()
      return pageEvent(response,db,req,ip,now,path,via,client)
    } catch { /* Even if analytics are out of quota, datasets stay readable. */ }
  }
  return response
  function serve() {
    if(path.startsWith('/guides')) return guideResponse(path,req,via,origin,local,assets)
    if(path==='/llms.txt') return content(head?null:index(origin,via),'text/plain')
    if(path.endsWith('.csv')) {
      const response=content(head?null:csv(dailySet(day).rows),'text/csv')
      response.headers.set('Content-Disposition',`attachment; filename="cargo-${day}.csv"`)
      return response
    }
    if(path.endsWith('.json')) {
      const data=path.endsWith('tasks.json')?catalog(origin,day,via):{edition:day,rows:dailySet(day).rows}
      return content(head?null:JSON.stringify(data,null,2),'application/json')
    }
    if(head) return content(null)
    const task=tasks.find(t=>path==='/playground/'+t)
    return content(task?exercise(task,day,origin,local,via):playground(day,origin,local,via))
  }
}

type Row={via:Entry;task:Task;edition:string;mistakes:number;completed_at:number|null;code:string|null}
const expired=()=>json({error:'expired',message:'Open a fresh mission.'},404)
const selectRun="SELECT via,task,edition,mistakes,completed_at,code FROM practice WHERE run_id=? AND coalesce(completed_at,started_at)>?"
function view(row:Row) {
  const receipt:PracticeReceipt|null=row.completed_at&&row.code?{task:row.task,edition:row.edition,
    completed_at:new Date(row.completed_at).toISOString(),code:row.code,mistakes:row.mistakes}:null
  return json({receipt,mistakes:row.mistakes})
}
export async function practiceStart(db:D1Database,body:Record<string,unknown>,now:number,req?:Request,ip?:string) {
  keys(body,'run_id','task','edition','via')
  const id=uuid(body.run_id),task=pick(body.task,tasks),via=pick(body.via,entries,'unmarked')
  if(body.edition!==edition(now)) return json({error:'new_edition',message:'Reload for today’s mission.'},409)
  const [change,r]=await db.batch<Row>([
    db.prepare('INSERT OR IGNORE INTO practice(run_id,task,edition,via,started_at) VALUES(?,?,?,?,?)').bind(id,task,body.edition,via,now),
    db.prepare(selectRun).bind(id,now-TTL)
  ])
  const row=r.results[0]
  if(!row||row.task!==task||row.edition!==body.edition) return expired()
  if(req&&change.meta?.changes) await record(db,req,ip,now,'practice_start','/playground/'+task,via)
  return view(row)
}
export async function practiceSubmit(db:D1Database,body:Record<string,unknown>,req:Request,ip:string|undefined,now:number) {
  keys(body,'run_id','answer')
  const id=uuid(body.run_id)
  if(!body.answer||typeof body.answer!=='object'||Array.isArray(body.answer)) bad()
  const read=()=>db.prepare(selectRun).bind(id,now-TTL)
  const row=await read().first<Row>()
  if(!row) return expired()
  if(row.code) return view(row)
  // The server grades the original edition even when midnight passes during a test.
  const correct=grade(row.task,row.edition,body.answer as Record<string,unknown>)
  const client=await identify(db,req,ip)
  for(let i=0;i<4;i++) {
    try {
      const change=correct
        ?db.prepare(`UPDATE practice SET completed_at=?, action_class=?, provider=?, evidence=?, code=?
          WHERE run_id=? AND completed_at IS NULL`).bind(now,client.kind,client.provider,client.evidence,freshCode('LAB'),id)
        :db.prepare('UPDATE practice SET mistakes=mistakes+1 WHERE run_id=? AND completed_at IS NULL').bind(id)
      const [update,r]=await db.batch<Row>([change,read()])
      if(update.meta?.changes) await record(db,req,ip,now,correct?'practice_pass':'practice_miss','/playground/'+row.task,row.via,client)
      return r.results[0]?view(r.results[0]):expired()
    } catch (e) {
      if(!String(e).includes('UNIQUE constraint failed: practice.code')) throw e
    }
  }
  throw Error('Receipt unavailable')
}
export async function practiceCheck(db:D1Database, code:string, now:number,req?:Request,ip?:string) {
  const [,r]=await db.batch<Row>([
    db.prepare('UPDATE practice SET first_verified_at=? WHERE code=? AND first_verified_at IS NULL AND completed_at>?')
      .bind(now,code,now-TTL),
    db.prepare('SELECT task,edition,completed_at FROM practice WHERE code=? AND completed_at>?').bind(code,now-TTL)
  ])
  const row=r.results[0]
  if(req) await record(db,req,ip,now,row?'verified':'invalid','LAB')
  return json(row?{valid:true,task:row.task,edition:row.edition,completed_at:new Date(row.completed_at!).toISOString()}:{valid:false})
}
