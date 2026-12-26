import {registerPublication} from './publications'
import {resourceResponse} from './resources'
import {discovery,landing} from './discovery'
import {handleBench} from './benchmark'
import {publishedPaths} from './guide-content'
import {practicePage,practiceStart,practiceCheck,practiceSubmit,labPaths} from './practice'
import { content,json,Invalid,bad,readBody,keys,uuid,pick,freshCode } from './http'
import { isGuideTag,channels, groups, HOUR, kinds, normalizeCode, TTL, vias, type Channel, type Via } from './model'
import { cleanup, summarize } from './report'
import {overview} from './overview'
import {pageEvent,record,observe} from './visits'
import { directories,identify, refreshDirectory,refreshScheduled,type Source } from './source'
import { home, admin, privacy } from './pages'

interface Env {
  GOOGLE_SITE_VERIFICATION?:string; ASSETS:Fetcher; DB:D1Database; ADMIN_TOKEN?:string; MODE:string; PUBLIC_ORIGIN:string
  OBSERVATION_START_UTC:string; EXCLUDE_WINDOWS_UTC:string
  BEACONS:RateLimit; STARTS:RateLimit; CHECKS:RateLimit; ACTIONS:RateLimit; AUTH_FAIL:RateLimit; INVITES:RateLimit
}
type Row={via:Via;code:string|null;completed_at:number|null;channel:Channel|null}
function result(row:Row) {
  return {ok:true,code:row.code,channel:row.channel,completed_at:new Date(row.completed_at!).toISOString()}
}
const missing=()=>json({error:'run_not_found',message:'Unknown or expired test.'},404)
const tooMany=()=>json({error:'rate_limit',message:'Try again in one minute.'},429)
const forbidden=()=>json({error:'forbidden',message:'Access denied.'},403)

async function handle(req:Request,env:Env,ctx?:ExecutionContext) {
  const {pathname:path,searchParams:q,origin,hostname}=new URL(req.url)
  const {DB:db}=env
  const local=env.MODE!=='production' || ['127.0.0.1','localhost','[::1]'].includes(hostname)
  if(!local && (!env.PUBLIC_ORIGIN || env.PUBLIC_ORIGIN!==origin || !origin.startsWith('https://'))) return forbidden()
  const publicOrigin=local?origin:env.PUBLIC_ORIGIN
  const ip=!local && req.cf?.colo ? req.headers.get('CF-Connecting-IP')??undefined : undefined
  const key=ip??'local'
  const now=Date.now(), cutoff=now-TTL
  const method=req.method
  if(path.startsWith('/_load/')) return resourceResponse(req,db,env.ASSETS,now,ctx)
  if(method==='PUT'&&path==='/api/visit') {
    if(req.headers.get('Origin')!==origin) return forbidden()
    if(!(await env.BEACONS.limit({key})).success) return tooMany()
    return observe(db,req,await readBody(req),now)
  }
  const refresh=method==='POST'&&path==='/api/admin/refresh'
  const publication=method==='POST'&&path==='/api/admin/publications'
  if(method==='GET'||method==='HEAD'||refresh||publication) {
    const head=method==='HEAD'
    if(path==='/') {
      const response=content(head?null:home(publicOrigin,local,q.get('via')==='owner',local?'':env.GOOGLE_SITE_VERIFICATION))
      if(!head) {
        const via=pick<Via>(q.get('via')??'',vias,'unmarked')
        try {
          const signal=await identify(db,req,ip)
          await db.prepare(`INSERT INTO page_counts VALUES (?,?,?,1,?) ON CONFLICT(hour_utc,via,request_class)
           DO UPDATE SET count=count+1, last_seen_at=max(last_seen_at,excluded.last_seen_at)`)
            .bind(Math.floor(now/HOUR)*HOUR,via,signal.kind,now).run()
          return pageEvent(response,db,req,ip,now,'/',via,signal)
        } catch { /* Keep the instructions readable if analytics are unavailable. */ }
      }
      return response
    }
    if(path==='/llms.txt'||path.startsWith('/playground')||path.startsWith('/guides')) {
      const page=await practicePage(req,db,publicOrigin,local,ip,now,env.ASSETS)
      if(page) return page
    }
    if(path.startsWith('/benchmark')||path.startsWith('/score/')||path.startsWith('/api/v1/')||landing.includes(path)||path==='/openapi.json') {
      const result=await discovery(req,db,publicOrigin,ip,now)
      if(result) return result
    }
    if(path==='/admin') return content(head?null:admin(q.get('lang')==='ru'?'ru':'en'),'text/html',true)
    if(path==='/api/overview'&&!head) return json(await overview(db,q,now))
    if(path==='/privacy') return content(head?null:privacy())
    if(!head&&(path==='/robots.txt'||path==='/sitemap.xml')) {
      await record(db,req,ip,now,'file',path,pick(q.get('via')??'',vias,'unmarked'))
    }
    if(path==='/robots.txt') return content(head?null:`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nAllow: /api/v1/\nDisallow: /score/\nSitemap: ${publicOrigin}/sitemap.xml\n`,'text/plain')
    if(path==='/sitemap.xml') return content(head?null:`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/',...labPaths,...publishedPaths,...landing].map(p=>`<url><loc>${publicOrigin}${p}</loc></url>`).join('')}</urlset>`,'application/xml')
    if((path==='/api/admin/summary'&&!head)||refresh||publication) {
      const token=env.ADMIN_TOKEN
      const auth=req.headers.get('Authorization')??''
      const encoder=new TextEncoder()
      const a=encoder.encode(auth), b=encoder.encode('Bearer '+(token??''))
      if(!token || token.length<32 || a.length!==b.length || !crypto.subtle.timingSafeEqual(a,b)) {
        if(!(await env.AUTH_FAIL.limit({key})).success) return tooMany()
        return json({error:'unauthorized',message:'Authentication required.'},401)
      }
      if(publication) {
        if(req.headers.get('Origin')!==origin) return forbidden()
        return registerPublication(db,await readBody(req),now)
      }
      if(refresh) {
        if(local||req.headers.get('Origin')!==origin) return forbidden()
        const source=pick(q.get('source'),Object.keys(directories) as Source[])
        return json({ok:await refreshDirectory(db,source)})
      }
      const days=Number(q.get('days')??1)
      const eventPage=Number(q.get('page')??0)
      if(![1,7,14,30].includes(days)||!Number.isInteger(eventPage)||eventPage<0||eventPage>3000) bad()
      return json(await summarize(db,{days,eventPage,owner:q.get('owner')==='1',
        via:q.get('via')?pick(q.get('via'),vias):'',
        kind:q.get('kind')?pick(q.get('kind'),kinds):'',
        channel:q.get('channel')?pick(q.get('channel'),channels):'',
        local,date:env.OBSERVATION_START_UTC,exclusions:env.EXCLUDE_WINDOWS_UTC},now))
    }
    if(!path.startsWith('/api/')) return env.ASSETS.fetch(req)
  }
  const limits:Record<string,RateLimit>={'/api/runs':env.STARTS,'/api/high-five':env.ACTIONS,'/api/verify':env.CHECKS,'/api/invites':env.INVITES,
    '/api/benchmark/start':env.STARTS,'/api/benchmark/beacon':env.ACTIONS,'/api/benchmark/finish':env.ACTIONS,
    '/api/playground/start':env.STARTS,'/api/playground/submit':env.ACTIONS}
  if(method!=='POST'||!Object.hasOwn(limits,path)) return json({error:'not_found',message:'Not found.'},404)
  if(req.headers.get('Origin')!==origin) return forbidden()
  if(!(await limits[path].limit({key})).success) return tooMany()
  const body=await readBody(req)
  if(path.startsWith('/api/benchmark/')) return handleBench(path,db,req,body,ip,now)
  if(path==='/api/playground/start') return practiceStart(db,body,now,req,ip)
  if(path==='/api/playground/submit') return practiceSubmit(db,body,req,ip,now)
  if(path==='/api/verify') {
    keys(body,'code')
    const code=typeof body.code==='string'?normalizeCode(body.code):null
    if(!code) bad()
    if(code.startsWith('LAB-')) return practiceCheck(db,code,now,req,ip)
    const [,state]=await db.batch<Row>([
      db.prepare(`UPDATE runs SET first_verified_at=? WHERE code=? AND first_verified_at IS NULL
        AND completed_at>?`).bind(now,code,cutoff),
      db.prepare('SELECT completed_at,channel FROM runs WHERE code=? AND completed_at>?').bind(code,cutoff)
    ])
    const row=state.results[0]
    await record(db,req,ip,now,row?'verified':'invalid','PAW')
    return json(row?{valid:true,completed_at:new Date(row.completed_at!).toISOString(),channel:row.channel}:{valid:false})
  }
  if(path==='/api/invites') {
    keys(body,'invitation')
    await db.prepare('INSERT OR IGNORE INTO invitations VALUES (?,?)').bind(uuid(body.invitation),now).run()
    await record(db,req,ip,now,'invite','/')
    return json({ok:true})
  }
  const id=uuid(body.run_id)
  if(path==='/api/runs') {
    keys(body,'run_id','via','referrer_group','invitation')
    const via=pick<Via>(body.via,vias,'unmarked')
    const group=pick(body.referrer_group,groups,'none')
    const invite=body.invitation===undefined?null:uuid(body.invitation)
    if(invite && via!=='prompt' && via!=='github' && !isGuideTag(via)) bad()
    const start=await identify(db,req,ip)
    const [change,state]=await db.batch<Row>([
      db.prepare(`INSERT OR IGNORE INTO runs(run_id,started_at,via,referrer_group,start_class,invitation)
        VALUES(?,?,?,?,?,(SELECT id FROM invitations WHERE id=? AND created_at>?))`).bind(id,now,via,group,start.kind,invite,cutoff),
      db.prepare('SELECT code,completed_at,channel FROM runs WHERE run_id=? AND coalesce(completed_at,started_at)>?').bind(id,cutoff)
    ])
    const row=state.results[0]
    if(row&&change.meta?.changes) await record(db,req,ip,now,'start','/',via,start)
    return row?json({run_id:id,status:row.code?'completed':'started',...(row.code?result(row):{})}):missing()
  }
  keys(body,'run_id','channel')
  const channel=pick(body.channel,channels)
  const signal=await identify(db,req,ip)
  for(let i=0;i<4;i++) {
    try {
      const [change,state]=await db.batch<Row>([
        db.prepare(`UPDATE runs SET completed_at=?,channel=?,code=?,action_class=?,provider=?,evidence=?
          WHERE run_id=? AND completed_at IS NULL AND started_at>?`)
          .bind(now,channel,freshCode(),signal.kind,signal.provider,signal.evidence,id,cutoff),
        db.prepare('SELECT via,code,completed_at,channel FROM runs WHERE run_id=? AND completed_at>?').bind(id,cutoff)
      ])
      const row=state.results[0]
      if(row&&change.meta?.changes) await record(db,req,ip,now,'high_five','/',row.via,signal,channel)
      return row?json(result(row)):missing()
    } catch (error) {
      if(!String(error).includes('UNIQUE constraint failed: runs.code')) throw error
    }
  }
  throw Error('Code unavailable')
}

export default {
  async fetch(req,env,ctx) {
    try {return await handle(req,env,ctx)}
    catch(e) {
      if(e instanceof Invalid) return json({error:'invalid_request',message:'Check the request format.'},400)
      return json({error:'unavailable',message:'Service temporarily unavailable.'},503)
    }
  },
  async scheduled(event,env) {
    if(event.cron==='19 3 * * *') await cleanup(env.DB)
    else if(env.MODE==='production') await refreshScheduled(env.DB,event.scheduledTime)
  }
} satisfies ExportedHandler<Env>
