import ipaddr from 'ipaddr.js'
import { parse } from 'smol-toml'
import type {Kind} from './model'
import { DAY } from './model'

type Directory = {prefixes:string[]; expires:number}
export function parseSail(body:string, now:number):Directory {
  const doc = parse(body) as unknown as {
    services: {name:string; prefix_sets:string[]}[]
    prefix_sets: {name:string; ipv4_prefixes?:string[]; ipv6_prefixes?:string[]}[]
    expires_after?: number
  }
  const service = doc.services.find(s => s.name === 'Claude-Agent')
  if (!Array.isArray(service?.prefix_sets)) throw Error('Missing service')
  const prefixes = service.prefix_sets.flatMap(name => {
    const set = doc.prefix_sets.find(x=>x.name===name)
    if (!set) throw Error('Missing prefix set')
    return [...(set.ipv4_prefixes ?? []), ...(set.ipv6_prefixes ?? [])]
  }).map(prefix=>{
    const cidr = prefix.includes('/') ? prefix : prefix+(prefix.includes(':')?'/128':'/32')
    if (!ipaddr.isValidCIDR(cidr) || ipaddr.parseCIDR(cidr)[1]===0) throw Error('Invalid prefix')
    return cidr
  })
  const age = doc.expires_after ?? 86400
  if (!prefixes.length || !Number.isInteger(age) || age<=0) throw Error('Invalid directory')
  return {prefixes,expires:now+Math.min(DAY,age*1000)}
}

export async function refreshDirectory(db:D1Database) {
  try {
    const res = await fetch('https://claude.com/.well-known/sail',{redirect:'manual',signal:AbortSignal.timeout(6000)})
    // Workers supports manual redirects. Reject all non-2xx responses, including redirects.
    if (!res.ok) throw Error()
    const {prefixes,expires} = parseSail(await res.text(),Date.now())
    await db.prepare("INSERT OR REPLACE INTO directory VALUES ('anthropic',?,?)")
      .bind(expires,JSON.stringify(prefixes)).run()
  } catch {
    // A provider outage must never result in a positive attribution.
    await db.prepare("DELETE FROM directory WHERE provider='anthropic'").run()
  }
}

type Signal = {kind: Kind; provider: 'anthropic'|'openai'|'unknown'; evidence: string}
export function classify(headers: Headers, trustedIP?: string, directory?:Directory, now=Date.now()):Signal {
  const ua = headers.get('User-Agent') ?? ''
  const crawler = /\b(OAI-SearchBot|GPTBot|ClaudeBot|Claude-SearchBot|Googlebot|bingbot)\b/i.test(ua)
  const fetcher = /\b(ChatGPT-User|Claude-User)\b/i.test(ua)
  const claude = /(?:^|[\s;(])Claude-Agent(?=[\/\s;)]|$)/i.test(ua)
  const openai = headers.get('Signature-Agent') === '"https://chatgpt.com"' || /\bChatGPT-Agent\b/i.test(ua)
  const unknown:Signal = {kind:'unknown',provider:'unknown',evidence:'none'}
  if ([crawler,fetcher,claude,openai].filter(Boolean).length!==1) return unknown
  if (crawler || fetcher) return {...unknown,kind:crawler?'crawler':'fetcher',evidence:'header_only'}
  if (claude && trustedIP && directory && directory.expires>now) {
    try {
      const ip = ipaddr.process(trustedIP)
      if (directory.prefixes.some(p=>{
        const [net,bits]=ipaddr.parseCIDR(p)
        return net.kind()===ip.kind() && ip.match(net,bits)
      })) return {kind:'agent_verified',provider:'anthropic',evidence:'claude_ua_sail'}
    } catch { /* Missing or unusable evidence. */ }
  }
  return {kind:'agent_hint',provider:claude?'anthropic':'openai',evidence:'header_only'}
}
export async function identify(db:D1Database, headers:Headers, trustedIP?:string) {
  const hint = classify(headers)
  if (trustedIP && hint.provider==='anthropic') {
    try {
      const row = await db.prepare("SELECT prefixes,expires FROM directory WHERE provider='anthropic'")
        .first<{prefixes:string;expires:number}>()
      if (row) return classify(headers,trustedIP,{prefixes:JSON.parse(row.prefixes),expires:row.expires})
    } catch { /* Do not block a test while the directory is offline. */ }
  }
  return hint
}
