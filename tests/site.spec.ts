import {existsSync} from 'node:fs'
import {test,expect,type APIRequestContext, type Page} from '@playwright/test'
import {randomUUID} from 'node:crypto'

const origin='http://127.0.0.1:8791'
const post=(request:APIRequestContext,path:string,data:object)=>request.post('/api/'+path,{data,headers:{Origin:origin}})
const start=async(request:APIRequestContext)=>{
  const id=randomUUID()
  expect((await post(request,'runs',{run_id:id,via:'github',referrer_group:'none'})).status()).toBe(200)
  return id
}
async function report(request:APIRequestContext,query='') {
  const res=await request.get('/api/admin/summary?owner=1'+query,{headers:{Authorization:'Bearer '+process.env.AHF_TEST_TOKEN}})
  expect(res.status()).toBe(200)
  return res.json()
}
const ready=async(page:Page,url='/')=>{
  const waiting=page.waitForResponse(r=>r.url().endsWith('/api/runs'))
  await page.goto(url)
  expect((await waiting).status()).toBe(200)
}
const format=/^PAW(-[2-9A-HJ-NP-Z]{4}){3}$/

test('GET, prefetch, HEAD, disabled JS and passive views never give five',async({browser,page,request})=>{
  const before=await report(request)
  const html=await (await request.get('/',{headers:{'Sec-Purpose':'prefetch'}})).text()
  expect(html).toContain('id="five"')
  expect(html).toContain('id="status" role="status" aria-live="polite"></div>')
  await request.head('/')
  const passive=await browser.newPage({javaScriptEnabled:false})
  await passive.goto(origin)
  await expect(passive.locator('noscript p')).toContainText('JavaScript')
  await passive.close()
  await ready(page)
  expect((await report(request)).funnel).toEqual({started:before.funnel.started+1,completed:0,verified:0})
  expect((await (await request.get('/robots.txt')).text())).toContain(origin+'/sitemap.xml')
  expect((await request.get('/privacy')).status()).toBe(200)
})

test('keyboard, reload, other device, first verification and new test',async({browser,request,page})=>{
  await ready(page)
  await page.locator('#five').focus()
  await page.keyboard.press('Enter')
  const code=await page.locator('#status strong').innerText()
  expect(code).toMatch(format)
  const first=(await report(request)).feed[0]
  expect(first).toMatchObject({channel:'ui',suffix:code.slice(-4),first_verified_at:null})
  expect(JSON.stringify(first)).not.toContain(code)
  const id=await page.evaluate(()=>history.state.run_id)
  for(const anchor of ['.verify-link','header a[href="#how"]','footer a[href="/#how"]','.verify-link']) {
    await page.locator(anchor).click()
    await page.reload()
    await expect(page.locator('#status strong')).toHaveText(code)
    expect(await page.evaluate(()=>history.state.run_id)).toBe(id)
  }
  const other=await browser.newPage()
  await ready(other,origin+'/#verify')
  await other.locator('#code').fill(code.toLowerCase().replaceAll('-',' '))
  await other.locator('#checker button').click()
  await expect(other.locator('#verdict')).toContainText('Valid high five')
  const verified=(await report(request)).feed[0].first_verified_at
  expect(verified).toBeGreaterThan(0)
  const again=await (await post(request,'verify',{code})).json()
  expect(Object.keys(again).sort()).toEqual(['channel','completed_at','valid'])
  expect((await report(request)).feed[0].first_verified_at).toBe(verified)
  const wrong=code.slice(0,-1)+(code.endsWith('2')?'3':'2')
  await other.locator('#code').fill(wrong)
  await other.locator('#checker button').click()
  await expect(other.locator('#verdict')).toHaveText('Code not found or expired.')
  await other.close()
  await page.locator('#reset').click()
  await page.locator('#five').click()
  await expect(page.locator('#status strong')).not.toHaveText(code)
  expect(await page.locator('#status strong').innerText()).toMatch(format)
})

test('20 simultaneous actions, one result across channels',async({request})=>{
  const id=await start(request)
  const before=(await report(request)).funnel.completed
  const responses=await Promise.all(Array.from({length:20},(_,i)=>post(request,'high-five',{run_id:id,channel:i%2?'ui':'webmcp'})))
  const data=await Promise.all(responses.map(r=>r.json()))
  expect(data[0].code).toMatch(format)
  expect(new Set(data.map(r=>JSON.stringify(r))).size).toBe(1)
  expect((await report(request)).funnel.completed).toBe(before+1)
})

test('lost HTTP response after commit can be retried',async({page,request})=>{
  await ready(page)
  let original=''
  await page.route('**/api/high-five',async route=>{
    original=(await (await route.fetch()).json()).code
    await route.abort()
  },{times:1})
  const count=(await report(request)).funnel.completed
  await page.locator('#five').click()
  await expect(page.locator('#status')).toContainText('Try again')
  await page.locator('#five').click()
  await expect(page.locator('#status strong')).toHaveText(original)
  expect((await report(request)).funnel.completed).toBe(count+1)
})

test('copy prompt, invitation across browsers, one verified invitation',async({browser,page,context,request})=>{
  await context.addInitScript(()=>{
    let clipboard=''
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(s:string)=>{clipboard=s},readText:async()=>clipboard}})
  })
  await ready(page)
  const recorded=page.waitForResponse('**/api/invites')
  await page.locator('#prompt').click()
  expect((await recorded).ok()).toBe(true)
  const prompt=await page.evaluate(()=>navigator.clipboard.readText())
  expect(prompt).toContain(origin+'/?via=prompt#invite=')
  await expect(page.locator('dialog')).toContainText('Local test only')
  const agent=await browser.newPage()
  await ready(agent,prompt.split(' ')[1])
  await agent.locator('#five').click()
  const code=await agent.locator('#status strong').innerText()
  await post(request,'verify',{code})
  await agent.close()
  expect((await report(request)).invites).toEqual({sent:1,opened:1,completed:1,verified:1})
})
test('clipboard unavailable selects text for manual copy',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await ready(page)
  await page.locator('#prompt').click()
  await expect(page.locator('#copy-state')).toContainText('Copy this task')
  expect(await page.locator('textarea').evaluate((x:HTMLTextAreaElement)=>x.selectionEnd===x.value.length)).toBe(true)
})
test('mock WebMCP validates arguments and shares the same result',async({page,request})=>{
  await page.addInitScript(()=>Object.defineProperty(document,'modelContext',{value:{
    registerTool:(tool:unknown)=>{(window as any).tool=tool}
  }}))
  await ready(page)
  const before=(await report(request)).funnel.completed
  expect(await page.evaluate(()=>(window as any).tool.execute({extra:1}).then(()=>false,()=>true))).toBe(true)
  expect((await report(request)).funnel.completed).toBe(before)
  const result=await page.evaluate(()=>(window as any).tool.execute({}))
  expect(result.channel).toBe('webmcp')
  await expect(page.locator('#status strong')).toHaveText(result.code)
  await page.evaluate(()=>document.getElementById('five')!.click())
  expect((await report(request)).funnel.completed).toBe(before+1)
})
test('registration failure keeps the button available',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(document,'modelContext',{value:{registerTool:()=>{throw Error()}}}))
  await ready(page)
  await page.locator('#five').click()
  await expect(page.locator('#status strong')).toHaveText(format)
})
test('native WebMCP invocation via Chrome DevTools',async({playwright})=>{
  const browser=await playwright.chromium.launch({channel:existsSync('/Applications/Google Chrome.app')?'chrome':undefined,args:['--enable-blink-features=WebMCP']})
  try {
    const page=await browser.newPage()
    const cdp=await page.context().newCDPSession(page)
    const tools:any[]=[]
    cdp.on('WebMCP.toolsAdded',e=>tools.push(...e.tools))
    await cdp.send('WebMCP.enable')
    await ready(page,origin)
    await expect.poll(()=>tools.length).toBe(1)
    expect(tools[0].name).toBe('give_high_five')
    const response=new Promise<any>(resolve=>cdp.once('WebMCP.toolResponded',resolve))
    await cdp.send('WebMCP.invokeTool',{frameId:tools[0].frameId,toolName:tools[0].name,input:{}})
    const event=await response
    expect(event.status).toBe('Completed')
    const data=typeof event.output==='string'?JSON.parse(event.output):event.output
    expect(data.channel).toBe('webmcp')
    await expect(page.locator('#status strong')).toHaveText(data.code)
  } finally {await browser.close()}
})
test('admin filters, sign out, origin and schema restrictions',async({page,request})=>{
  await page.goto('/admin')
  await page.locator('#token').fill(process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await expect(page.locator('#target')).toContainText('0 из 10')
  await expect(page.locator('#feed')).toContainText('Кнопка')
  const wait=page.waitForResponse(r=>r.url().includes('channel=webmcp'))
  await page.locator('#channel').selectOption('webmcp')
  await wait
  await expect(page.locator('#feed')).not.toContainText('Кнопка')
  await page.locator('#exit').click()
  await expect(page.locator('#feed')).toBeEmpty()
  expect((await request.get('/api/admin/summary')).status()).toBe(401)
  expect((await request.get('/api/admin/summary',{headers:{Authorization:'Bearer wrong'}})).status()).toBe(401)
  expect((await request.post('/api/runs',{data:{},headers:{Origin:'https://invalid.test'}})).status()).toBe(403)
  expect((await post(request,'high-five',{run_id:randomUUID(),channel:'ui',provider:'openai'})).status()).toBe(400)
  expect((await post(request,'high-five',{run_id:randomUUID(),channel:'ui'})).status()).toBe(404)
  expect((await post(request,'verify',{code:'x'.repeat(2049)})).status()).toBe(400)
  const before=(await report(request)).funnel
  const filter=await report(request,'&channel=webmcp')
  expect(filter.funnel).toEqual(before)
  expect(filter.goal).toEqual([])
})
for(const [width,height] of [[390,844],[1440,900]]) test('responsive '+width,async({page})=>{
  await page.setViewportSize({width,height})
  await page.emulateMedia({reducedMotion:'reduce'})
  await ready(page)
  for(const id of ['h1','.cat','#five','#prompt','.verify-link']) await expect(page.locator(id)).toBeInViewport({ratio:1})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
  expect(await page.locator('#eyes').evaluate(x=>getComputedStyle(x).animationName)).toBe('none')
})
test('rate limit enforces 429 with Retry-After',async({request})=>{
  const responses=await Promise.all(Array.from({length:34},()=>post(request,'verify',{code:'invalid'})))
  expect(responses.some(r=>r.status()===429&&r.headers()['retry-after']==='60')).toBe(true)
})

test('local D1 retains recent actions after cleanup and runtime restart',async()=>{
  const {getPlatformProxy}=await import('wrangler')
  const {readFileSync}=await import('node:fs')
  const {cleanup}=await import('../src/report')
  const config={persist:{path:'.wrangler-test/'+randomUUID()},remoteBindings:false}
  const first=await getPlatformProxy<{DB:D1Database}>(config)
  try {
    const db=first.env.DB
    for(const stmt of readFileSync('migrations/0001_init.sql','utf8').split(';').filter(s=>s.trim())) {
      await db.prepare(stmt.trim()).run()
    }
    const now=Date.now()
    for(const [id,age] of [['old',31],['recent',1]] as const) {
      const t=now-age*86400000
      await db.prepare("INSERT INTO runs (run_id,started_at,via,referrer_group,start_class,completed_at,code) VALUES (?,?,'owner','none','unknown',?,?)")
        .bind(id,t-1000,t,'fixture-'+id).run()
    }
    await cleanup(db,now)
  } finally {await first.dispose()}
  const next=await getPlatformProxy<{DB:D1Database}>(config)
  try {
    const remaining=await next.env.DB.prepare('SELECT run_id,code FROM runs').all()
    expect(remaining.results).toEqual([{run_id:'recent',code:'fixture-recent'}])
  } finally {await next.dispose()}
})
