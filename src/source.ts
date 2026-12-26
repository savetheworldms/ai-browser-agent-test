import ipaddr from 'ipaddr.js'
import { parse } from 'smol-toml'
import type {Kind} from './model'
import { DAY } from './model'

import {publicKeys,verifyChatGPT} from './signature'

export const directories={
  "openai": "https://chatgpt.com/.well-known/http-message-signatures-directory",
  "anthropic": "https://claude.com/.well-known/sail",
  "gpt": "https://openai.com/gptbot.json",
  "search": "https://openai.com/searchbot.json",
  "user": "https://openai.com/chatgpt-user.json",
  "ads": "https://openai.com/adsbot.json",
  "google": "https://developers.google.com/static/crawling/ipranges/common-crawlers.json",
  "perplexity": "https://www.perplexity.ai/perplexitybot.json",
  "perplexityuser": "https://www.perplexity.ai/perplexity-user.json",
  "commoncrawl": "https://index.commoncrawl.org/ccbot.json",
  "apple": "https://search.developer.apple.com/applebot.json",
  "bing": "https://www.bing.com/toolbox/bingbot.json"
} as const
export type Source=keyof typeof directories
type Directory = {prefixes:string[]; expires:number}
type Sail = {
    services: {name:string; prefix_sets:string[]}[]
    prefix_sets: {name:string; ipv4_prefixes?:string[]; ipv6_prefixes?:string[]}[]
    expires_after?: number
  }
export function parseSail(body:string,now:number,serviceName='Claude-Agent'):Directory {
  return serviceDirectory(parse(body) as unknown as Sail,now,serviceName)
}
function serviceDirectory(doc:Sail,now:number,serviceName:string):Directory {
  const service = doc.services.find(s => s.name === serviceName)
  if (!Array.isArray(service?.prefix_sets)) throw Error('Missing service')
  const prefixes = service.prefix_sets.flatMap(name => {
    const set = doc.prefix_sets.find(x=>x.name===name)
    if (!set) throw Error('Missing prefix set')
    return [...(set.ipv4_prefixes ?? []), ...(set.ipv6_prefixes ?? [])]
  }).map(prefix=>{
    const cidr = prefix.includes('/') ? prefix : prefix+(prefix.includes(':')?'/128':'/32')
    if (ipaddr.parseCIDR(cidr)[1]===0) throw Error('Invalid prefix')
    return cidr
  })
  const age = doc.expires_after ?? 86400
  if (!prefixes.length || !Number.isInteger(age) || age<=0) throw Error('Invalid directory')
  return {prefixes,expires:now+Math.min(DAY,age*1000)}
}
const sailNames={anthropic:'Claude-Agent',claudebot:'ClaudeBot',claudesearch:'Claude-SearchBot',claudeuser:'Claude-User'}
export function ipPrefixes(body:string) {
  const values=JSON.parse(body).prefixes
  if(!Array.isArray(values)||!values.length||values.length>4096) throw Error()
  return values.map(item=>{
    const prefix=item.ipv4Prefix??item.ipv6Prefix
    if(typeof prefix!=='string'||prefix.length>60||!prefix.includes('/')||ipaddr.parseCIDR(prefix)[1]===0) throw Error()
    return prefix
  }) as string[]
}
export async function refreshDirectory(db:D1Database,source:Source='anthropic') {
  try {
    const res=await fetch(directories[source],{redirect:'manual',signal:AbortSignal.timeout(6000)})
    if(!res.ok) throw Error()
    const body=await res.text(),now=Date.now()
    if(body.length>300000) throw Error()
    const save=(name:string,expires:number,values:unknown[])=>db.prepare('INSERT OR REPLACE INTO directory VALUES (?,?,?)')
      .bind(name,expires,JSON.stringify(values))
    if(source==='anthropic') {
      const doc=parse(body) as unknown as Sail
      await db.batch(Object.entries(sailNames).map(([name,service])=>{
        const {expires,prefixes}=serviceDirectory(doc,now,service)
        return save(name,expires,prefixes)
      }))
    } else if(source==='openai') {
      const keys=publicKeys(body)
      const live=keys.filter(k=>(k.nbf??0)<=now/1000&&(k.exp??Infinity)>now/1000)
      if(!live.length) throw Error()
      await save(source,Math.min(now+3600000,Math.max(...live.map(k=>(k.exp??Infinity)*1000))),keys).run()
    } else await save(source,now+DAY,ipPrefixes(body)).run()
    return true
  } catch {
    // Keep an unexpired last successful snapshot. Reads always check its TTL.
    return false
  }
}
export async function refreshScheduled(db:D1Database,time:number) {
  const rotate:Source[]=['google','gpt','search','user','bing','ads','perplexity','perplexityuser','commoncrawl','apple']
  await Promise.all([refreshDirectory(db),refreshDirectory(db,'openai'),
    refreshDirectory(db,rotate[Math.floor(time/1800000)%rotate.length])])
}

export type Signal = {kind:Kind;provider:'anthropic'|'openai'|'other'|'unknown';service:string;evidence:string}
const clients=[
  ['PerplexityBot','perplexity','crawler','other'],['Perplexity-User','perplexityuser','fetcher','other'],
  ['CCBot','commoncrawl','crawler','other'],['Applebot','apple','crawler','other'],
  ['Claude-Agent','anthropic','agent_hint','anthropic'],['ClaudeBot','claudebot','crawler','anthropic'],
  ['Claude-SearchBot','claudesearch','crawler','anthropic'],['Claude-User','claudeuser','fetcher','anthropic'],
  ['ChatGPT-Agent','openai','agent_hint','openai'],['GPTBot','gpt','crawler','openai'],
  ['OAI-SearchBot','search','crawler','openai'],['ChatGPT-User','user','fetcher','openai'],
  ['OAI-AdsBot','ads','crawler','openai'],['Googlebot','google','crawler','other'],['bingbot','bing','crawler','other']
] as const
const declared={
  crawler:['Bytespider','meta-externalagent','Meta-ExternalAds','YandexBot','DuckDuckBot','Baiduspider',
    'Amazonbot','PetalBot','DotBot','AhrefsBot','SemrushBot','MJ12bot','GoogleOther','Google-InspectionTool',
    'Googlebot-Image','Googlebot-Video','AdsBot-Google','GoogleStoreBot','OAI-SearchBot-Image','cohere-ai',
    'YouBot','DuckAssistBot','Diffbot','ImagesiftBot','MistralAI-Index','PanguBot'],
  fetcher:['meta-externalfetcher','MistralAI-User','Google-Read-Aloud','GoogleProducer','Feedly','FeedFetcher-Google'],
  preview:['facebookexternalhit','Facebot','Twitterbot','Slackbot','Slackbot-LinkExpanding','Slack-ImgProxy',
    'LinkedInBot','Discordbot','TelegramBot','WhatsApp','SkypeUriPreview','Pinterestbot','GitHub-Camo','Iframely','Embedly'],
  automation:['curl','wget','python-requests','python-httpx','aiohttp','HeadlessChrome','Playwright','Puppeteer',
    'Go-http-client','Scrapy','axios','node-fetch','undici','okhttp','libwww-perl','Java','HTTPie','Selenium','PostmanRuntime']
} as const
const declarations=Object.entries(declared).flatMap(([group,items])=>items.map(service=>({group,service})))
const byName=new Map(declarations.map(d=>[d.service.toLowerCase(),d]))
const patterns=clients.map(([name])=>new RegExp('(?:^|[\\s;(])'+name+'(?=[/\\s;)]|$)','i'))
function matches(ip:string,directory:Directory,now:number) {
  if(directory.expires<=now) return false
  try {
    const addr=ipaddr.process(ip)
    return directory.prefixes.some(p=>{
      if(p.includes(':')!==(addr.kind()==='ipv6')) return false
      const [net,bits]=ipaddr.parseCIDR(p)
      return bits>0&&addr.match(net,bits)
    })
  } catch {return false}
}
export function classify(headers:Headers,trustedIP?:string,directory?:Directory,now=Date.now()):Signal {
  const ua=headers.get('User-Agent')??''
  const declaredMatches=ua.split(/[\s;(/),]+/).map(x=>byName.get(x.toLowerCase())).filter(x=>x!==undefined)
  const robots=declaredMatches.filter(d=>d.group!=='automation')
  const found=clients.filter(([name],i)=>patterns[i].test(ua)||
    (name==='ChatGPT-Agent'&&headers.get('Signature-Agent')==='"https://chatgpt.com"'))
  const unknown:Signal={kind:'unknown',provider:'unknown',service:'',evidence:'none'}
  if(found.length+new Set(robots.map(d=>d.service)).size>1) return {...unknown,evidence:'conflict'}
  if(!found.length) {
    if(/\bprefetch\b/i.test(headers.get('Sec-Purpose')??headers.get('Purpose')??''))
      return {...unknown,kind:'automation_likely',evidence:'prefetch'}
    const declaredClient=robots[0]??declaredMatches[0]
    if(declaredClient) {
      const {group,service}=declaredClient
      if(group==='automation') return {...unknown,kind:'automation_likely',service,evidence:'automation_ua'}
      return {...unknown,kind:group==='crawler'?'crawler':'fetcher',service,provider:'other',
        evidence:group==='preview'?'preview_ua':'header_only'}
    }
    if(/\b(?:[a-z0-9_-]+bot|spider|crawler)\b/i.test(ua)) return {...unknown,kind:'crawler',evidence:'header_only'}
    return unknown
  }
  const [service,source,kind,provider]=found[0]
  if(source==='anthropic'&&trustedIP&&directory&&matches(trustedIP,directory,now))
    return {kind:'agent_verified',provider,service,evidence:'claude_ua_sail'}
  return {kind,provider,service,evidence:'header_only'}
}
export async function identify(db:D1Database,req:Request,trustedIP?:string):Promise<Signal> {
  const hint=classify(req.headers)
  const source=clients.find(([name])=>name===hint.service)?.[1]
  if(!source||!trustedIP) return hint
  if(source==='openai'&&!req.headers.has('signature')) return hint
  try {
    const now=Date.now()
    const row=await db.prepare("SELECT prefixes,expires FROM directory WHERE provider=? AND expires>?")
      .bind(source,now).first<{prefixes:string;expires:number}>()
    if(!row) return {...hint,evidence:'no_directory'}
    const data=JSON.parse(row.prefixes)
    if(source==='openai') {
      const evidence=await verifyChatGPT(db,req,data,now)??'unverified_signature'
      return {...hint,kind:evidence==='verified_signature'?'agent_verified':'agent_hint',evidence}
    }
    if(!matches(trustedIP,{prefixes:data,expires:row.expires},now)) return {...hint,evidence:'ip_mismatch'}
    if(source==='anthropic') return {...hint,kind:'agent_verified',evidence:'claude_ua_sail'}
    return {...hint,evidence:'verified_ip'}
  } catch {return {...hint,evidence:'check_unavailable'}}
}
