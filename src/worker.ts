import { channels, groups, HOUR, kinds, normalizeCode, TTL, vias, type Channel, type Via } from './model'
import { cleanup, summarize } from './report'
import { identify, refreshDirectory } from './source'
import { home, admin, privacy } from './pages'

interface Env {
  ASSETS:Fetcher; DB:D1Database; ADMIN_TOKEN?:string; MODE:string; PUBLIC_ORIGIN:string
  OBSERVATION_START_UTC:string; EXCLUDE_WINDOWS_UTC:string
  STARTS:RateLimit; CHECKS:RateLimit; ACTIONS:RateLimit; AUTH_FAIL:RateLimit; INVITES:RateLimit
}
const headers = {
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"
}
function content(body:string|null, type='text/html', hidden=false) {
  return new Response(body,{headers:{...headers,'Content-Type':type+'; charset=utf-8',...(hidden?{'X-Robots-Tag':'noindex, nofollow'}:{})}})
}
function json(value:unknown,status=200) {
  return Response.json(value,{status,headers:{...headers,'X-Robots-Tag':'noindex',...(status===429?{'Retry-After':'60'}:{})}})
}
class Invalid extends Error {}
function bad():never {throw new Invalid()}
async function readBody(req:Request) {
  if(req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json'
    || Number(req.headers.get('Content-Length'))>2048 || !req.body) bad()
  const reader=req.body.getReader(), buffer=new Uint8Array(2048)
  let size=0
  for(;;) {
    const {value,done}=await reader.read()
    if(done) break
    if(size+value.length>2048) {void reader.cancel();bad()}
    buffer.set(value,size)
    size+=value.length
  }
  try {
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,size)))
    if(!data || typeof data!=='object' || Array.isArray(data)) bad()
    return data as Record<string,unknown>
  } catch {bad()}
}
function keys(obj:Record<string,unknown>, ...allowed:string[]) {
  if(Object.keys(obj).some(k=>!allowed.includes(k))) bad()
}
function uuid(id:unknown) {
  if(typeof id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) bad()
  return id
}
function pick<T extends string>(raw:unknown,allowed:readonly T[],fallback?:T):T {
  if(typeof raw==='string' && allowed.includes(raw as T)) return raw as T
  if(typeof raw==='string' && fallback) return fallback
  return bad()
}
function freshCode() {
  const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const chars=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>alphabet[v&31]).join('')
  return 'PAW-'+chars.match(/.{4}/g)!.join('-')
}
type Row={code:string|null;completed_at:number|null;channel:Channel|null}
function result(row:Row) {
  return {ok:true,code:row.code,channel:row.channel,completed_at:new Date(row.completed_at!).toISOString()}
}
const missing=()=>json({error:'run_not_found',message:'Unknown or expired test.'},404)
const tooMany=()=>json({error:'rate_limit',message:'Try again in one minute.'},429)
const forbidden=()=>json({error:'forbidden',message:'Access denied.'},403)

async function handle(req:Request,env:Env) {
  const {pathname:path,searchParams:q,origin,hostname}=new URL(req.url)
  const {DB:db}=env
  const local=env.MODE!=='production' || ['127.0.0.1','localhost','[::1]'].includes(hostname)
  if(!local && (!env.PUBLIC_ORIGIN || env.PUBLIC_ORIGIN!==origin || !origin.startsWith('https://'))) return forbidden()
  const publicOrigin=local?origin:env.PUBLIC_ORIGIN
  const ip=!local && req.cf?.colo ? req.headers.get('CF-Connecting-IP')??undefined : undefined
  const key=ip??'local'
  const now=Date.now(), cutoff=now-TTL
  const method=req.method
  if(method==='GET'||method==='HEAD') {
    const head=method==='HEAD'
    if(path==='/') {
      if(!head) {
        const via=pick<Via>(q.get('via')??'',vias,'unmarked')
        try {
          const signal=await identify(db,req.headers,ip)
          await db.prepare(`INSERT INTO page_counts VALUES (?,?,?,1,?) ON CONFLICT(hour_utc,via,request_class)
           DO UPDATE SET count=count+1, last_seen_at=max(last_seen_at,excluded.last_seen_at)`)
            .bind(Math.floor(now/HOUR)*HOUR,via,signal.kind,now).run()
        } catch { /* Keep the instructions readable if analytics are unavailable. */ }
      }
      return content(head?null:home(publicOrigin,local))
    }
    if(path==='/admin') return content(head?null:admin(),'text/html',true)
    if(path==='/privacy') return content(head?null:privacy())
    if(path==='/robots.txt') return content(head?null:`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${publicOrigin}/sitemap.xml\n`,'text/plain')
    if(path==='/sitemap.xml') return content(head?null:`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${publicOrigin}/</loc></url></urlset>`,'application/xml')
    if(path==='/api/admin/summary'&&!head) {
      const token=env.ADMIN_TOKEN
      const auth=req.headers.get('Authorization')??''
      const encoder=new TextEncoder()
      const a=encoder.encode(auth), b=encoder.encode('Bearer '+(token??''))
      if(!token || token.length<32 || a.length!==b.length || !crypto.subtle.timingSafeEqual(a,b)) {
        if(!(await env.AUTH_FAIL.limit({key})).success) return tooMany()
        return json({error:'unauthorized',message:'Authentication required.'},401)
      }
      const days=Number(q.get('days')??1)
      if(![1,7,14].includes(days)) bad()
      return json(await summarize(db,{days,owner:q.get('owner')==='1',
        via:q.get('via')?pick(q.get('via'),vias):'',
        kind:q.get('kind')?pick(q.get('kind'),kinds):'',
        channel:q.get('channel')?pick(q.get('channel'),channels):'',
        local,date:env.OBSERVATION_START_UTC,exclusions:env.EXCLUDE_WINDOWS_UTC},now))
    }
    if(!path.startsWith('/api/')) return env.ASSETS.fetch(req)
  }
  const limits:Record<string,RateLimit>={'/api/runs':env.STARTS,'/api/high-five':env.ACTIONS,'/api/verify':env.CHECKS,'/api/invites':env.INVITES}
  if(method!=='POST'||!Object.hasOwn(limits,path)) return json({error:'not_found',message:'Not found.'},404)
  if(req.headers.get('Origin')!==origin) return forbidden()
  if(!(await limits[path].limit({key})).success) return tooMany()
  const body=await readBody(req)
  if(path==='/api/verify') {
    keys(body,'code')
    const code=typeof body.code==='string'?normalizeCode(body.code):null
    if(!code) bad()
    const [,state]=await db.batch<Row>([
      db.prepare(`UPDATE runs SET first_verified_at=? WHERE code=? AND first_verified_at IS NULL
        AND completed_at>?`).bind(now,code,cutoff),
      db.prepare('SELECT completed_at,channel FROM runs WHERE code=? AND completed_at>?').bind(code,cutoff)
    ])
    const row=state.results[0]
    return json(row?{valid:true,completed_at:new Date(row.completed_at!).toISOString(),channel:row.channel}:{valid:false})
  }
  if(path==='/api/invites') {
    keys(body,'invitation')
    await db.prepare('INSERT OR IGNORE INTO invitations VALUES (?,?)').bind(uuid(body.invitation),now).run()
    return json({ok:true})
  }
  const id=uuid(body.run_id)
  if(path==='/api/runs') {
    keys(body,'run_id','via','referrer_group','invitation')
    const via=pick<Via>(body.via,vias,'unmarked')
    const group=pick(body.referrer_group,groups,'none')
    const invite=body.invitation===undefined?null:uuid(body.invitation)
    if(invite && via!=='prompt') bad()
    const start=await identify(db,req.headers,ip)
    const [,state]=await db.batch<Row>([
      db.prepare(`INSERT OR IGNORE INTO runs(run_id,started_at,via,referrer_group,start_class,invitation)
        VALUES(?,?,?,?,?,(SELECT id FROM invitations WHERE id=? AND created_at>?))`).bind(id,now,via,group,start.kind,invite,cutoff),
      db.prepare('SELECT code,completed_at,channel FROM runs WHERE run_id=? AND coalesce(completed_at,started_at)>?').bind(id,cutoff)
    ])
    const row=state.results[0]
    return row?json({run_id:id,status:row.code?'completed':'started',...(row.code?result(row):{})}):missing()
  }
  keys(body,'run_id','channel')
  const channel=pick(body.channel,channels)
  const signal=await identify(db,req.headers,ip)
  for(let i=0;i<4;i++) {
    try {
      const [,state]=await db.batch<Row>([
        db.prepare(`UPDATE runs SET completed_at=?,channel=?,code=?,action_class=?,provider=?,evidence=?
          WHERE run_id=? AND completed_at IS NULL AND started_at>?`)
          .bind(now,channel,freshCode(),signal.kind,signal.provider,signal.evidence,id,cutoff),
        db.prepare('SELECT code,completed_at,channel FROM runs WHERE run_id=? AND completed_at>?').bind(id,cutoff)
      ])
      return state.results[0]?json(result(state.results[0])):missing()
    } catch (error) {
      if(!String(error).includes('UNIQUE constraint failed: runs.code')) throw error
    }
  }
  throw Error('Code unavailable')
}

export default {
  async fetch(req,env) {
    try {return await handle(req,env)}
    catch(e) {
      if(e instanceof Invalid) return json({error:'invalid_request',message:'Check the request format.'},400)
      return json({error:'unavailable',message:'Service temporarily unavailable.'},503)
    }
  },
  async scheduled(event,env) {
    if(event.cron==='19 3 * * *') await cleanup(env.DB)
    else if(env.MODE==='production') await refreshDirectory(env.DB)
  }
} satisfies ExportedHandler<Env>
