// Strict subset of RFC 9421 for an incoming, single Web Bot Auth signature.
// Only canonical strings and integer parameters are accepted. No remote key selection.
export type PublicKey={kty:'OKP';crv:'Ed25519';x:string;kid:string;nbf?:number;exp?:number}
const token=/^[A-Za-z0-9_-]{43}$/
export function publicKeys(body:string):PublicKey[] {
  const keys=JSON.parse(body).keys
  if(!Array.isArray(keys)||keys.length>32) throw Error()
  const accepted=keys.filter(k=>k?.kty==='OKP'&&k.crv==='Ed25519'&&
    (!k.use||k.use==='sig')&&(!k.alg||k.alg==='EdDSA'||k.alg==='Ed25519')&&
    typeof k.x==='string'&&typeof k.kid==='string'&&token.test(k.x)&&token.test(k.kid)&&
    [k.exp,k.nbf].every(t=>t===undefined||Number.isSafeInteger(t)))
    .map(({kty,crv,x,kid,nbf,exp})=>({kty,crv,x,kid,nbf,exp}))
  if(!accepted.length||new Set(accepted.map(k=>k.kid)).size!==accepted.length) throw Error()
  return accepted
}
const encode=new TextEncoder()
export async function verifyChatGPT(db:D1Database,req:Request,keys:PublicKey[],now:number) {
  const h=req.headers
  if(h.get('signature-agent')!=='"https://chatgpt.com"') return
  const input=h.get('signature-input')??'',signature=h.get('signature')??''
  if(input.length>2048||signature.length>144) return
  const match=/^([a-z*][a-z0-9_.*-]{0,39})=(\(("[a-z@-]+"(?: "[a-z@-]+")*)\)(;.+))$/.exec(input)
  if(!match) return
  const [,label,params,raw,tail]=match
  const components=raw.split(' ').map(s=>s.slice(1,-1))
  const has=(name:string)=>components.includes(name)
  if(new Set(components).size!==components.length||!has('signature-agent')||(!has('@authority')&&!has('@target-uri'))) return
  const p=new Map<string,string>()
  for(const part of tail.slice(1).split(';')) {
    const m=/^(?:(created|expires)=([1-9]\d{0,11})|(keyid|tag|alg|nonce)="([a-zA-Z0-9_.+/=-]{1,512})")$/.exec(part)
    if(!m||p.has(m[1]??m[3])) return
    p.set(m[1]??m[3],m[2]??m[4])
  }
  const created=Number(p.get('created')),expires=Number(p.get('expires')),t=now/1000
  if(p.get('tag')!=='web-bot-auth'||(p.has('alg')&&p.get('alg')!=='ed25519')||
    !(created<=t+30&&expires>t&&expires>created&&expires-created<=3600)) return
  const key=keys.find(k=>k.kid===p.get('keyid'))
  if(!key||(key.nbf!==undefined&&Math.min(t,created)<key.nbf)||(key.exp!==undefined&&Math.max(created,t)>=key.exp)) return
  const u=new URL(req.url)
  const fields:Record<string,string>={'@authority':u.host,'@method':req.method,'@target-uri':req.url,
    '@path':u.pathname,'@query':u.search||'?','@scheme':u.protocol.slice(0,-1),
    '@request-target':u.pathname+u.search}
  const lines=[]
  for(const name of components) {
    const value=Object.hasOwn(fields,name)?fields[name]:
      ['signature-agent','user-agent','content-digest','content-type','date','accept'].includes(name)?h.get(name):null
    if(!value||value.length>2048||/[^\x20-\x7e]/.test(value)) return
    lines.push(`"${name}": ${value}`)
  }
  lines.push(`"@signature-params": ${params}`)
  const sig=/^([a-z*][a-z0-9_.*-]*)=:([A-Za-z0-9+/]{86}==):$/.exec(signature)
  if(!sig||sig[1]!==label) return
  const bytes=Uint8Array.from(atob(sig[2]),c=>c.charCodeAt(0))
  const publicKey=await crypto.subtle.importKey('jwk',{kty:key.kty,crv:key.crv,x:key.x},'Ed25519',false,['verify'])
  if(!await crypto.subtle.verify('Ed25519',publicKey,bytes,encode.encode(lines.join('\n')))) return
  // At most one observation per verified signature. Store no signature or nonce.
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const seen=await db.prepare('INSERT OR IGNORE INTO signature_receipts VALUES (?,?) RETURNING expires')
    .bind(btoa(String.fromCharCode(...new Uint8Array(hash))),expires*1000).first()
  if(!seen) return 'signature_seen'
  return has('@method')&&(has('@path')||has('@target-uri')||has('@request-target'))?'verified_signature':'signed_host'
}
