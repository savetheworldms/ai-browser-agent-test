const headers = {
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"
}
export function content(body:string|null, type='text/html', hidden=false) {
  return new Response(body,{headers:{...headers,'Content-Type':type+'; charset=utf-8',...(hidden?{'X-Robots-Tag':'noindex, nofollow'}:{})}})
}
export function json(value:unknown,status=200) {
  return Response.json(value,{status,headers:{...headers,'X-Robots-Tag':'noindex',...(status===429?{'Retry-After':'60'}:{})}})
}
export class Invalid extends Error {}
export function bad():never {throw new Invalid()}
export async function readBody(req:Request) {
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
export function keys(obj:Record<string,unknown>, ...allowed:string[]) {
  if(Object.keys(obj).some(k=>!allowed.includes(k))) bad()
}
export function uuid(id:unknown) {
  if(typeof id!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) bad()
  return id
}
export function pick<T extends string>(raw:unknown,allowed:readonly T[],fallback?:T):T {
  if(typeof raw==='string' && allowed.includes(raw as T)) return raw as T
  if(typeof raw==='string' && fallback) return fallback
  return bad()
}
export function freshCode(prefix:'PAW'|'LAB'='PAW') {
  const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const chars=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>alphabet[v&31]).join('')
  return prefix+'-'+chars.match(/.{4}/g)!.join('-')
}
