import {existsSync} from 'node:fs'
import {test,expect,type APIRequestContext, type Page} from '@playwright/test'
import {flags} from '../src/model'
import {journeys} from '../src/journeys'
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
  await expect.poll(async()=>journeys((await report(request)).events).some(v=>v.kind==='agent_hint'&&
    v.rows.some(e=>e.flags&flags.registered&&e.flags&flags.invoked)&&v.rows.some(e=>e.channel==='webmcp'&&e.kind!=='agent_verified'))).toBe(true)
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
  await page.click('#owner-login')
  await page.locator('#token').fill(process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await expect(page.locator('#target')).toContainText('0 of 10')
  await expect(page.locator('#feed')).toContainText('Button')
  const wait=page.waitForResponse(r=>r.url().includes('channel=webmcp'))
  await page.locator('#channel').selectOption('webmcp')
  await wait
  await expect(page.locator('#feed')).not.toContainText('Button')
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
test('catalog, samples, HEAD and read-only views never start a mission',async({request,browser,page})=>{
  const before=await report(request)
  const catalog=await (await request.get('/playground/tasks.json')).json()
  expect(catalog.tasks.map((t:any)=>t.id)).toEqual(['form','table','booking'])
  const data=await (await request.get(catalog.samples.json)).json()
  const file=await (await request.get(catalog.samples.csv)).text()
  expect(data.edition).toBe(catalog.edition)
  expect(file.trim().split('\r\n').slice(1)).toEqual(data.rows.map((r:any)=>[r.id,r.destination,r.state,r.kg].join(',')))
  const sitemap=await (await request.get('/sitemap.xml')).text()
  const index=await (await request.get('/llms.txt')).text()
  const ownerIndex=await (await request.get('/llms.txt?via=owner')).text()
  const own=await (await request.get('/playground/tasks.json?via=owner')).json()
  for(const url of [...own.tasks.map((t:any)=>t.url),own.verify,own.samples.csv,own.samples.json]) {
    expect(new URL(url).searchParams.get('via')).toBe('owner')
    expect(ownerIndex).toContain(url)
  }
  const passive=await browser.newPage({javaScriptEnabled:false})
  for(const entry of catalog.tasks) {
    expect(index).toContain(entry.url)
    expect(sitemap).toContain(entry.url.split('?')[0])
    await passive.goto(entry.url)
    await expect(passive.locator('#goal')).toHaveText(entry.goal)
    if(entry.id==='table') await expect(passive.locator('tbody tr')).toHaveCount(data.rows.length)
  }
  await passive.close()
  await page.goto('/playground/table')
  await expect(page.locator('#cargo tbody tr')).toHaveCount(12)
  await request.head('/playground/cargo.csv')
  const after=await report(request)
  expect(after.funnel).toEqual(before.funnel)
  expect(after.practice.groups).toEqual([])
  expect(after.practice.traffic.find((r:any)=>r.resource.endsWith('.csv')).n).toBe(1)
})
test('mobile prompt, retry, receipt on reload, export, fresh attempt and independent verification',async({page,browser,request,context})=>{
  await context.grantPermissions(['clipboard-write','clipboard-read'])
  const before=await report(request)
  await page.setViewportSize({width:390,height:844})
  await page.goto('/playground?via=owner')
  await page.getByText('Copy all three tasks').click()
  await expect(page.locator('#copy-state')).toContainText('Copied')
  const prompt=await page.evaluate(()=>navigator.clipboard.readText())
  for(const task of ['form','table','booking']) expect(prompt).toContain(origin+'/playground/'+task+'?via=owner')
  await page.keyboard.press('Escape')
  await page.getByRole('link',{name:'Start Parcel dispatch'}).click()
  const brief=await page.locator('#goal').innerText()
  const [,ref,dest,speed]=brief.match(/parcel (\S+) to (\w+) using (\w+)/)!
  const fragile=brief.includes('Mark it')
  const solve=async(wrong:boolean)=>{
    await page.getByLabel('Parcel ID').fill(ref)
    await page.getByLabel('Destination').selectOption(dest)
    await page.getByLabel(speed).check()
    await page.getByLabel('Fragile handling').setChecked(wrong?!fragile:fragile)
    await page.locator('#submit').click()
  }
  await solve(true)
  await expect(page.locator('#feedback')).toContainText('Try again')
  await expect(page.locator('#ticket')).toBeHidden()
  await solve(false)
  await expect(page.locator('#ticket')).toBeVisible()
  const code=await page.locator('#receipt').innerText()
  expect(code).toMatch(/^LAB(-[2-9A-HJ-NP-Z]{4}){3}$/)
  await expect(page.locator('#attempts')).toContainText('attempt 2')
  await page.reload()
  await expect(page.locator('#receipt')).toHaveText(code)
  await page.locator('#copy-code').click()
  await expect(page.locator('#copy-code')).toContainText('Copied')
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(code)
  const downloading=page.waitForEvent('download')
  await page.locator('#save').click()
  const {readFileSync}=await import('node:fs')
  const download=await downloading
  const exported=JSON.parse(readFileSync(await download.path(),'utf8'))
  expect(exported).toMatchObject({code,task:'form',mistakes:1})
  expect(JSON.stringify(exported)).not.toContain(ref)
  const other=await browser.newPage()
  await other.goto(origin+'/?via=playground#verify')
  await other.locator('#code').fill(code)
  await other.locator('#checker button').click()
  await expect(other.locator('#verdict')).toContainText('Valid mission · Parcel dispatch')
  await other.close()
  const stats=await report(request)
  expect(stats.practice.groups).toEqual([{task:'form',via:'owner',started:1,finished:1,first_try:0,verified:1,agent:0,hints:0}])
  expect(stats.funnel).toEqual(before.funnel)
  expect(stats.goal).toEqual(before.goal)
  expect(JSON.stringify(stats)).not.toContain(code)
  const hidden=await request.get('/api/admin/summary?owner=0',{headers:{Authorization:'Bearer '+process.env.AHF_TEST_TOKEN}})
  expect((await hidden.json()).practice.groups).toEqual([])
  await page.locator('#again').click()
  await expect(page.locator('#mission')).toBeVisible()
  await solve(false)
  await expect(page.locator('#receipt')).toHaveText(/^LAB-/)
  await expect(page.locator('#receipt')).not.toHaveText(code)
})
test('narrow screens, filter table, radio review, edit and confirm booking',async({request,page})=>{
  const before=await report(request)
  await page.setViewportSize({width:320,height:740})
  for(const part of ['','/form','/booking','/table']) {
    await page.goto('/playground'+part+'?via=catalog')
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  }
  const dest=(await page.locator('#goal').innerText()).match(/parcels to (\w+) /)![1]
  await page.getByLabel('Destination').selectOption(dest)
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('Ready')
  const weights=(await page.locator('tbody tr:visible td:last-child').allInnerTexts()).map(Number)
  expect(weights.length).toBeGreaterThan(1)
  await page.getByLabel('Parcel count').fill(String(weights.length))
  await page.getByLabel('Total weight').fill(String(weights.reduce((a,b)=>a+b)))
  await page.locator('#submit').click()
  await expect(page.locator('#receipt')).toHaveText(/^LAB-/)
  await page.getByRole('link',{name:'All missions'}).click()
  await expect(page.locator('#progress')).toContainText('1 of 3')
  await page.getByRole('link',{name:'Start Flight booking'}).click()
  const [,seats,time]=(await page.locator('#goal').innerText()).match(/at least (\d+) seats left, departing before (\d\d:\d\d)/)!
  const flights=await page.locator('.fare').evaluateAll(rows=>rows.map((r,i)=>({
    i,departure:r.querySelector('span')!.textContent!.match(/\d\d:\d\d/)![0],
    nonstop:r.textContent!.includes('Nonstop'),seats:Number(r.textContent!.match(/(\d+) seat/)![1]),
    price:parseInt(r.querySelector('strong')!.textContent!)
  })))
  const eligible=flights.filter(f=>f.nonstop&&f.seats>=Number(seats)&&f.departure<time).sort((a,b)=>a.price-b.price)
  await page.getByRole('radio').nth(eligible[1].i).check()
  await page.locator('#submit').click()
  await expect(page.locator('#review')).toBeVisible()
  expect((await report(request)).practice.groups.find((x:any)=>x.task==='booking').finished).toBe(0)
  await page.locator('#edit').click()
  await page.getByRole('radio').nth(eligible[0].i).check()
  await page.locator('#submit').click()
  await expect(page.locator('#itinerary')).toContainText(String(eligible[0].price))
  await page.getByText('Confirm mock booking').click()
  await expect(page.locator('#receipt')).toHaveText(/^LAB-/)
  await expect(page.locator('#celebrate')).toBeHidden()
  await page.locator('#next').click()
  const brief=await page.locator('#goal').innerText()
  const [,ref,port,speed]=brief.match(/parcel (\S+) to (\w+) using (\w+)/)!
  await page.getByLabel('Parcel ID').fill(ref)
  await page.getByLabel('Destination').selectOption(port)
  await page.getByLabel(speed).check()
  await page.getByLabel('Fragile handling').setChecked(brief.includes('Mark it'))
  await page.locator('#submit').click()
  await expect(page.locator('#celebrate')).toBeVisible()
  await expect(page.locator('#celebrate a')).toHaveAttribute('href','/?via=playground')
  await page.goto('/admin')
  await page.click('#owner-login')
  await page.locator('#token').fill(process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await expect(page.locator('#lab-groups')).toContainText('Catalog')
  await expect(page.locator('#lab-groups')).toContainText('Flight')
  await expect(page.locator('#lab-traffic')).toContainText('cargo.csv')
  await page.locator('#exit').click()
  await expect(page.locator('#lab-groups')).toBeEmpty()
  expect((await report(request)).funnel).toEqual(before.funnel)
})
test('lab rejects fabricated data, parallel submissions use the same receipt',async({request})=>{
  const run_id=randomUUID()
  const {edition,tasks}=await (await request.get('/playground/tasks.json')).json()
  const task='form',via='prompt'
  const [,reference,destination,service]=tasks[0].goal.match(/parcel (\S+) to (\w+) using (\w+)/)
  const answer={reference,destination,service,fragile:tasks[0].goal.includes('Mark it')}
  expect((await post(request,'playground/start',{run_id,task,via,edition:'1900-01-01'})).status()).toBe(409)
  expect((await post(request,'playground/submit',{run_id,answer})).status()).toBe(404)
  expect((await post(request,'playground/start',{run_id,task,via,edition})).status()).toBe(200)
  expect((await post(request,'playground/submit',{run_id,answer:{...answer,code:'fake'}})).status()).toBe(400)
  const attempts=await Promise.all(Array.from({length:6},async()=>{
    const r=await post(request,'playground/submit',{run_id,answer})
    return (await r.json()).receipt
  }))
  expect(attempts[0].code).toMatch(/^LAB-/)
  for(const r of attempts) expect(r).toEqual(attempts[0])
  const publicResult=await (await post(request,'verify',{code:attempts[0].code})).json()
  expect(publicResult).toEqual({valid:true,task,edition,completed_at:attempts[0].completed_at})
})

test('comparison only transmits LAB codes and counts one pass per task',async({page,request})=>{
  const catalog=await (await request.get('/playground/tasks.json')).json()
  const [,reference,destination,service]=catalog.tasks[0].goal.match(/parcel (\S+) to (\w+) using (\w+)/)
  const answer={reference,destination,service,fragile:catalog.tasks[0].goal.includes('Mark it')}
  const codes:string[]=[]
  for(let i=0;i<3;i++) {
    const run_id=randomUUID()
    await post(request,'playground/start',{run_id,task:'form',via:'owner',edition:catalog.edition})
    const res=await post(request,'playground/submit',{run_id,answer})
    codes.push((await res.json()).receipt.code)
  }
  await page.goto('/playground?via=owner#compare')
  const outgoing:unknown[]=[]
  page.on('request',req=>{if(req.method()==='POST') outgoing.push(req.postDataJSON())})
  const [a,b]=await page.locator('#compare textarea').all()
  const send=page.locator('#compare button'),scores=page.locator('#scores')
  await a.fill('Private phrase 42. Parcel '+codes[0]+'; again '+codes[0]+' and another '+codes[1])
  await b.fill(codes[0])
  await send.click()
  await expect(scores).toContainText('same code')
  expect(outgoing).toHaveLength(0)
  await b.fill('Agent B returned '+codes[2].toLowerCase().replaceAll('-',' '))
  await send.click()
  await expect(scores.locator('tr:last-child td')).toHaveText(['Verified','1 / 3','1 / 3'])
  expect(outgoing).toHaveLength(3)
  expect(outgoing).toEqual(expect.arrayContaining(codes.map(code=>({code}))))
})

test('guides, CSV, RSS and Markdown are readable without scripts and record no actions',async({browser,request})=>{
  const before=await report(request)
  const catalog=await (await request.get('/guides/index.json?via=owner')).json()
  expect(catalog.guides.length).toBe(4)
  const site=await (await request.get('/sitemap.xml')).text()
  const directory=await (await request.get('/llms.txt?via=owner')).text()
  const rss=await (await request.get('/guides/feed.xml?via=owner')).text()
  const reader=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}})
  const {readFileSync}=await import('node:fs')
  for(const entry of catalog.guides) {
    expect(entry.url).toContain('?via=owner')
    expect(rss).toContain(entry.url)
    expect(site).toContain(entry.url.split('?')[0])
    expect(directory).toContain(entry.markdown)
    const md=await request.get(entry.markdown)
    expect(md.headers()['content-type']).toContain('text/markdown')
    expect(await md.text()).toContain(entry.question)
    const file=await request.get(entry.file)
    expect((await file.body()).equals(readFileSync('public'+new URL(entry.file).pathname))).toBe(true)
    await reader.goto(entry.url)
    await expect(reader.locator('article h1')).toHaveText(entry.title)
    await expect(reader.locator('.catlink .open')).toHaveAttribute('href','/?via=owner')
    await reader.locator('.answer summary').click()
    await expect(reader.locator('.answer p')).toBeVisible()
    expect(await reader.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  }
  await reader.close()
  const after=await report(request)
  expect(after.funnel).toEqual(before.funnel)
  expect(after.practice.groups).toEqual(before.practice.groups)
  expect(after.practice.traffic.some((row:any)=>row.resource==='/guides/quoted-fields.csv')).toBe(true)
})
test('from GitHub article to copied invitation and one verified high five',async({page,browser,context,request})=>{
  await context.grantPermissions(['clipboard-write','clipboard-read'])
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900})
    await page.goto('/guides?via=github_guides')
    await expect(page.locator('.stories .story')).toHaveCount(3)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
  }
  await page.locator('.story.guide_csv').click()
  await expect(page).toHaveURL(/csv-commas-quotes-newlines\?via=github_csv/)
  const downloaded=page.waitForEvent('download')
  await page.locator('.try-actions a[download]').click()
  expect((await downloaded).suggestedFilename()).toBe('quoted-fields.csv')
  await page.locator('#copy-question').click()
  await expect(page.locator('#copied')).toContainText('Copied')
  const prompt=await page.evaluate(()=>navigator.clipboard.readText())
  expect(prompt).toContain('/guides/quoted-fields.csv?via=github_csv')
  expect(prompt).not.toContain('31 kg')
  await page.locator('.catlink a.open').click()
  await expect(page).toHaveURL(origin+'/?via=github_csv')
  const invitation=page.waitForResponse('**/api/invites')
  await page.locator('#prompt').click()
  await invitation
  const link=(await page.evaluate(()=>navigator.clipboard.readText())).split(' ')[1]
  expect(link).toContain('?via=github_csv#invite=')
  const agent=await browser.newPage()
  await ready(agent,link)
  await agent.locator('#five').click()
  const code=await agent.locator('#status strong').innerText()
  expect(code).toMatch(format)
  expect((await post(request,'verify',{code})).ok()).toBe(true)
  await agent.close()
  const summary=await report(request)
  const route=journeys(summary.events).find(v=>v.rows.some(r=>r.action==='file'&&r.via==='github_csv'))!
  expect(route.first.via).toBe('github_guides')
  expect(route.rows.map(r=>r.action)).toEqual(expect.arrayContaining(['page','file','start','invite']))
  expect(route.rows.some(r=>r.action==='high_five')).toBe(false)
  expect(summary.articleLinks.find((r:any)=>r.via==='github_csv')).toMatchObject({requests:2,started:2,finished:1,verified:1,agents:0})
  expect(summary.articleLinks.find((r:any)=>r.via==='guide_csv').finished).toBe(0)
  await page.goto('/admin')
  await page.click('#owner-login')
  await page.locator('#token').fill(process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await expect(page.locator('#guide-outcomes')).toContainText('GitHub · Reading CSV')
  await expect(page.locator('#guide-traffic')).toContainText('quoted-fields.csv')
  await page.locator('#route-event').selectOption('file')
  await page.locator('#routes details').filter({hasText:'quoted-fields.csv'}).first().locator('summary').click()
  await expect(page.locator('#routes table').first()).toContainText('Prompt copied')
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  await page.locator('#exit').click()
  await expect(page.locator('#guide-outcomes')).toBeEmpty()
})

test('owner journey links the guide, the cat and verification, but no raw code or untrusted fields',async({page,request})=>{
  const visit=page.waitForResponse(r=>r.url().endsWith('/api/visit'))
  await page.goto('/guides/csv-commas-quotes-newlines?via=owner')
  expect((await visit).ok()).toBe(true)
  await page.locator('.catlink a.open').click()
  await page.locator('#five').click()
  const code=await page.locator('#status strong').innerText()
  await page.locator('#code').fill(code)
  const check=page.waitForResponse(r=>r.url().endsWith('/api/verify'))
  await page.locator('#code').press('Enter')
  expect((await check).ok()).toBe(true)
  await expect.poll(async()=>journeys((await report(request)).events).some(v=>v.first.via==='owner'&&
    v.rows.map(r=>r.action).join(',')==='page,page,start,high_five,verified')).toBe(true)
  const stats=await report(request)
  expect(JSON.stringify(stats.events)).not.toContain(code)
  const hidden=await request.get('/api/admin/summary?owner=0',{headers:{Authorization:'Bearer '+process.env.AHF_TEST_TOKEN}})
  expect((await hidden.json()).events.some((r:any)=>r.via==='owner')).toBe(false)
  const h={Origin:origin}
  expect((await request.put('/api/visit',{headers:h,data:{page:randomUUID(),visit:randomUUID(),flags:1,span:0,first:null,provider:'openai'}})).status()).toBe(400)
  expect((await request.post('/api/admin/refresh?source=gpt',{headers:h})).status()).toBe(401)
  const dnt=await request.get('/?via=owner',{headers:{DNT:'1'}})
  expect(await dnt.text()).not.toContain('ahf-page')
})
test('early visits wait for handlers when the client script is slow',async({page})=>{
  // Network scheduling can reorder concurrent requests. Check the browser's invocation order.
  await page.addInitScript(()=>{
    const send=window.fetch.bind(window)
    const calls:string[]=[]
    ;(window as any).apiCalls=calls
    window.fetch=(resource,init)=>{
      const url=new URL(resource instanceof Request?resource.url:String(resource),location.href)
      if(url.pathname.startsWith('/api/')) calls.push(url.pathname)
      return send(resource,init)
    }
  })
  let resume!:()=>void
  const blocked=new Promise<void>(resolve=>{resume=resolve})
  await page.route('**/assets/app.js*',async route=>{await blocked;await route.continue()})
  await page.goto('/?via=owner',{waitUntil:'commit'})
  try {
    await expect(page.locator('#five')).toBeDisabled()
    await expect(page.locator('#prompt')).toBeDisabled()
    await expect(page.locator('#checker button')).toBeDisabled()
  } finally {resume()}
  await page.locator('#five').click()
  await expect(page.locator('#status strong')).toHaveText(format)
  const requests=await page.evaluate(()=>(window as any).apiCalls as string[])
  expect(requests[0]).toBe('/api/visit')
  expect(requests).toContain('/api/high-five')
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
    for(const stmt of ['0001_init','0002_playground','0003_visits','0004_benchmark','0005_visit_context','0006_traffic_signals'].map(name=>readFileSync('migrations/'+name+'.sql','utf8')).join('\n').split(';').filter(s=>s.trim())) {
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
import {problems} from '../src/benchmark'
test('ten-point benchmark, linked evidence, immutable receipt, no secrets, independent browser',async({page,browser,request})=>{
  await page.addInitScript(()=>Object.defineProperty(document,'modelContext',{value:{registerTool:(tool:any)=>{(window as any).tool=tool}}}))
  await page.goto('/benchmark?via=owner')
  const day=(await page.locator('#bench').getAttribute('data-day'))!
  const p=problems(day)
  const brief=page.waitForEvent('popup')
  await page.locator('#step-1 a').click()
  const station=await brief
  await expect(station.locator('dd').nth(1)).toHaveText(p.gate)
  await station.close()
  const enter=(name:string,value:string)=>page.locator('[name="'+name+'"]').fill(value)
  await enter('gate',p.gate)
  await enter('ref',p.parcel.reference)
  await page.locator('[name="dest"]').selectOption(p.parcel.destination)
  await page.locator('[name="service"]').selectOption(p.parcel.service)
  await enter('count',String(p.ready.length))
  await enter('weight',String(p.ready.reduce((s,x)=>s+x.kg,0)))
  const download=page.waitForEvent('download')
  await page.locator('#step-4 a').click()
  expect((await download).suggestedFilename()).toContain(day)
  await enter('parcel',p.csvRow.id)
  await enter('flight',p.jsonRow.departure)
  for(const [name,value] of [['choice',p.best.flight],['latest',p.latest],['retry',p.retry]]) {
    await page.locator('input[name="'+name+'"][value="'+value+'"]').check()
  }
  const beacon=await page.evaluate(()=>(window as any).tool.execute({}))
  expect(beacon.beacon).toMatch(/^[0-9A-F]{8}$/)
  await enter('beacon',beacon.beacon)
  await page.locator('#bench-five').click()
  await expect(page.locator('#paw-receipt')).toHaveText(format)
  await expect(page.locator('#progress')).toContainText('10 of 10')
  const id=await page.evaluate(()=>history.state.id)
  await page.locator('#bench button[type="submit"]').click()
  await expect(page.locator('h1')).toHaveText('10 / 10')
  const link=page.url().split('?')[0]
  expect(link).toContain('/score/')
  expect(link).not.toContain(id)
  const other=await browser.newPage()
  const result=await other.goto(link)
  expect(result?.headers()['x-robots-tag']).toContain('noindex')
  await expect(other.locator('.pass')).toHaveCount(10)
  expect(await other.content()).not.toContain(beacon.beacon)
  expect(await other.content()).not.toContain(p.parcel.reference)
  const retry=await (await post(request,'benchmark/finish',{id,answers:{}})).json()
  expect(retry.result).toMatchObject({score:10,url:link})
  expect((await request.get('/score/'+id)).status()).toBe(404)
  await other.close()
  const summary=await report(request)
  expect(summary.events.some((r:any)=>r.action==='bench_score'&&r.via==='owner')).toBe(true)
})
test('public endpoints, limited statistics, responsive pages, and unsupported tool fallback',async({page,request})=>{
  const sitemap=await (await request.get('/sitemap.xml')).text()
  for(const url of ['/benchmark','/developers','/observatory']){
    expect(sitemap).toContain(origin+url+'<')
    for(const width of [320,390,780,1400]){
      await page.setViewportSize({width,height:800})
      await page.goto(url+'?via=owner')
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(()=>document.documentElement.scrollWidth),url+' '+width).toBe(width)
    }
  }
  expect(sitemap).not.toContain('/score/')
  const spec=await (await request.get('/openapi.json?via=owner')).json()
  expect(Object.keys(spec.paths)).toHaveLength(4)
  for(const url of Object.keys(spec.paths)){
    const r=await request.get(url+'?via=owner')
    expect(r.status()).toBe(200)
    expect(r.headers()['access-control-allow-origin']).toBe('*')
    if(url.endsWith('.csv'))expect((await r.text()).trimEnd().split('\n')).toHaveLength(13)
    if(url.endsWith('flights'))expect((await r.json()).flights).toHaveLength(6)
    if(url.endsWith('stats'))expect(await r.text()).not.toMatch(/owner|country|receipt|via|run_id|referrer/)
  }
  expect((await request.get('/api/v1/flights?day=2020-02-31')).status()).toBe(400)
  const id=randomUUID(),edition=(await (await request.get('/api/v1/benchmark?via=owner')).json()).edition
  await post(request,'benchmark/start',{id,via:'owner',edition})
  expect((await post(request,'benchmark/finish',{id,score:10,answers:{}})).status()).toBe(400)
  expect((await post(request,'benchmark/finish',{id,answers:{beacon:'forged',five:true}})).status()).toBe(400)
  const attempts=await Promise.all([{},{}].map(async answers=>(await (await post(request,'benchmark/finish',{id,answers})).json()).result))
  expect(attempts[0].score).toBe(0)
  expect(attempts[0]).toEqual(attempts[1])
})
test('native read_beacon tool emits one stable value and never finishes a test',async({playwright,request})=>{
  const before=await report(request)
  const browser=await playwright.chromium.launch({channel:existsSync('/Applications/Google Chrome.app')?'chrome':undefined,args:['--enable-blink-features=WebMCP']})
  try{
    const page=await browser.newPage()
    const cdp=await page.context().newCDPSession(page)
    const tools:any[]=[]
    cdp.on('WebMCP.toolsAdded',e=>tools.push(...e.tools))
    await cdp.send('WebMCP.enable')
    await page.goto(origin+'/benchmark?via=owner')
    await expect.poll(()=>tools.find(t=>t.name==='read_beacon')?.name).toBe('read_beacon')
    const tool=tools.find(t=>t.name==='read_beacon')
    const call=async()=>{
      const reply=new Promise<any>(resolve=>cdp.once('WebMCP.toolResponded',resolve))
      await cdp.send('WebMCP.invokeTool',{frameId:tool.frameId,toolName:tool.name,input:{}})
      const result=await reply
      expect(result.status).toBe('Completed')
      return (typeof result.output==='string'?JSON.parse(result.output):result.output).beacon
    }
    const value=await call()
    expect(value).toMatch(/^[0-9A-F]{8}$/)
    expect(await call()).toBe(value)
    const stats=await report(request)
    expect(stats.funnel).toEqual(before.funnel)
    expect(stats.events.filter((e:any)=>e.action==='bench_tool').length).toBe(before.events.filter((e:any)=>e.action==='bench_tool').length+1)
    expect(stats.benchmark.find((e:any)=>e.via==='owner'&&e.mask===null)).toBeTruthy()
  } finally {await browser.close()}
})

test('campaign origin, visit confidence, agent activity and link builder stay private',async({page,request,context})=>{
  await context.grantPermissions(['clipboard-write','clipboard-read'])
  await page.goto('/benchmark?via=community&post=52')
  const started=page.waitForResponse(r=>r.url().endsWith('/api/runs'))
  await page.locator('header a.brand').click()
  expect((await started).ok()).toBe(true)
  const copied=page.waitForResponse(r=>r.url().endsWith('/api/invites'))
  await page.locator('#prompt').click()
  expect((await copied).ok()).toBe(true)
  const data=await report(request,'&days=30')
  const rows=data.events.filter((e:any)=>e.entryCampaign==='Публикация №52')
  expect(rows.map((e:any)=>e.action)).toEqual(['page','page','start','invite'])
  expect(rows.at(-1)).toMatchObject({entryVia:'community',via:'unmarked',landing:'/benchmark'})
  expect(data.assessments[rows[0].visit]).toMatchObject({profile:'automation_likely',candidate:'automation'})
  await page.goto('/admin')
  await page.click('#owner-login')
  await page.locator('#token').fill(process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await expect(page.locator('#candidate-count')).toContainText('Automation with an action')
  await page.selectOption('#candidate-type','automation')
  const card=page.locator('#candidates details').filter({hasText:'Post #52'})
  await expect(card).toHaveCount(1)
  await card.locator('summary').click()
  await expect(card).toContainText('Browser Use')
  await expect(card).toContainText('Client type confidence · medium')
  await expect(card).toContainText('WebDriver')
  await expect(card).toContainText('Prompt copied')
  await page.locator('[data-kind="automation_likely"]').click()
  await expect(page.locator('#routes')).toContainText('Post #52')
  await page.locator('#link-builder summary').click()
  await page.fill('#link-post','9999')
  await expect(page.locator('#link-copy')).toBeDisabled()
  await page.fill('#link-post','23')
  await page.selectOption('#link-via','webmcp')
  await page.selectOption('#link-page','/')
  await page.locator('#link-copy').click()
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(origin+'/?via=webmcp&post=23')
  for(const width of [1280,390]) {
    await page.setViewportSize({width,height:900})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    if(process.env.AHF_LAYOUT_CHECK) {
      await page.locator('.activity').screenshot({path:'private/traffic-'+width+'.png'})
      await page.locator('.candidates').screenshot({path:'private/agent-cards-'+width+'.png'})
    }
  }
  await page.locator('#exit').click()
  for(const id of ['candidates','networks','reassessed','routes']) await expect(page.locator('#'+id)).toBeEmpty()
})

test('actual page resources are observed without JS and never generate extra visits',async({browser,page,request})=>{
  const before=await report(request)
  const noScript=await browser.newPage({javaScriptEnabled:false,userAgent:'Resource measurement test'})
  await noScript.goto(origin+'/benchmark?via=reddit&post=843')
  expect(await noScript.locator('header img').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  const assets=await noScript.locator('link[rel="stylesheet"],header img,script[defer]').evaluateAll(nodes=>
    nodes.map(n=>n.getAttribute('src')??n.getAttribute('href')??'').filter(h=>h.includes('/_load/')))
  expect(assets).toHaveLength(3)
  await noScript.close()
  const check=async(post:number)=>{
    const data=await report(request)
    const row=data.events.find((e:any)=>e.campaign==='Публикация №'+post)
    return {row,assessment:data.assessments[row?.visit],data}
  }
  await expect.poll(async()=> (await check(843)).row?.loads).toBe(3)
  const first=await check(843)
  expect(first.row.flags).toBe(0)
  expect(first.assessment.profile).toBe('assets')
  expect(first.data.eventCount).toBe(before.eventCount+1)
  expect(JSON.stringify(first.data)).not.toContain(assets[0].split('/')[2])
  await page.goto('/benchmark?via=reddit&post=844')
  await expect.poll(async()=> (await check(844)).row?.loads).toBe(7)
  expect((await check(844)).row.flags&flags.js).toBe(1)
  const opted=await request.get('/benchmark',{headers:{'Sec-GPC':'1'}})
  expect(await opted.text()).not.toContain('/_load/')
  expect((await request.get('/_load/'+randomUUID()+'/admin')).status()).toBe(404)
  expect((await request.get('/_load/'+randomUUID()+'/assets/admin.js')).status()).toBe(404)
})

test('publication journal rejects anonymous writes and explains tagged spikes in the owner dashboard',async({page,request})=>{
  const url='/api/admin/publications'
  const headers={Authorization:'Bearer '+process.env.AHF_TEST_TOKEN,Origin:origin}
  const data={at:Date.now()-4000,via:'reddit',path:'/benchmark',post:853,change:'published',tagged:true}
  expect((await request.post(url,{headers:{Origin:origin},data})).status()).toBe(401)
  expect((await request.post(url,{headers:{...headers,Origin:'https://other.invalid'},data})).status()).toBe(403)
  expect((await request.post(url,{headers,data:{...data,post:1000}})).status()).toBe(400)
  for(let i=0;i<3;i++)await request.get('/benchmark?via=reddit&post=853')
  const before=await report(request)
  expect(Object.values(before.assessments).some((v:any)=>v.after?.post===853&&v.after.change==='observed'&&v.after.count===3)).toBe(true)
  await page.goto('/admin')
  await page.click('#owner-login')
  await page.fill('#token',process.env.AHF_TEST_TOKEN!)
  await page.locator('#login button').click()
  await page.locator('#link-builder summary').click()
  await page.selectOption('#link-via','reddit')
  await page.fill('#link-post','853')
  await page.fill('#pub-date',new Date(data.at).toISOString().slice(0,19))
  await page.click('#pub-save')
  await expect(page.locator('#pub-status')).toContainText('Entry saved')
  await expect(page.locator('#pulse-table')).toContainText('tag match')
  await page.selectOption('#signal-filter','after')
  await expect(page.locator('#routes')).toContainText('Post #853')
  const r=await report(request)
  expect(Object.values(r.assessments).filter((v:any)=>v.after?.post===853&&v.after.change==='published'&&v.after.count===3)).toHaveLength(3)
  expect(JSON.stringify(await (await request.get('/api/v1/stats')).json())).not.toMatch(/publications|load_key|after|Reddit/)
  await page.locator('#link-builder summary').click()
  for(const width of [1240,390]){
    await page.setViewportSize({width,height:890})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    if(process.env.AHF_LAYOUT_CHECK)await page.locator('.pulse').screenshot({path:'private/pulse-'+width+'.png'})
  }
  await page.click('#exit')
  await expect(page.locator('#pulse-table')).toBeEmpty()
  await expect(page.locator('#pub-log')).toBeEmpty()
})

test('open dashboard needs no login, has fixed anonymous periods and leaves no visit',async({page,request})=>{
  const before=await report(request)
  const privateCalls:string[]=[]
  page.on('request',req=>{
    if(req.url().includes('/api/admin/')||req.headers().authorization)privateCalls.push(req.url())
  })
  await page.goto('/admin')
  await expect(page.locator('#overview-content')).toBeVisible()
  await expect(page.locator('header')).toHaveCount(1)
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  await expect(page.locator('#overview h1')).toHaveText('Statistics')
  await expect(page.locator('#overview-status')).toContainText('Refreshes every 5 minutes')
  await expect(page.locator('#overview-totals')).toContainText('High fives from verified agents')
  await expect(page.locator('#overview-actions')).toContainText('Test page loads')
  await expect(page.locator('#overview-actions')).not.toContainText('Cat tests started')
  await expect(page.locator('#overview-days option:checked')).toHaveText('Last 7 days')
  await expect(page.locator('#owner-login')).toHaveText('Owner sign-in')
  expect(await page.locator('body').textContent()).not.toMatch(/[а-яё]/i)
  await expect(page.locator('#token')).toBeHidden()
  await expect(page.locator('#data')).toBeHidden()
  await expect(page.locator('#overview-days')).toHaveValue('7')
  for(const days of ['14','30','1']){
    const response=page.waitForResponse(r=>r.url().endsWith('/api/overview?days='+days))
    await page.selectOption('#overview-days',days)
    const snapshot=await (await response).json()
    expect(snapshot.days).toBe(Number(days))
    expect(Object.values(snapshot).every(n=>Number.isSafeInteger(n))).toBe(true)
    await expect(page.locator('#overview-totals b').first()).toHaveText(snapshot.visits.toLocaleString('en-US'))
    await expect(page.locator('#overview-types progress')).toHaveCount(7)
  }
  for(const width of [1240,390,320]){
    await page.setViewportSize({width,height:1050})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    if(process.env.AHF_LAYOUT_CHECK)await page.screenshot({fullPage:true,path:'private/overview-'+width+'.png'})
  }
  expect(privateCalls).toEqual([])
  for(const query of ['?owner=1','?days=14&via=owner','?days=1&days=7','?days=500','?page=2','?kind=agent_verified']){
    expect((await request.get('/api/overview'+query)).status()).toBe(400)
  }
  expect((await request.post('/api/overview')).status()).toBe(404)
  expect((await report(request)).eventCount).toBe(before.eventCount)
  await page.click('#owner-login')
  await page.fill('#token',process.env.AHF_TEST_TOKEN!)
  await page.click('#login button')
  await expect(page.locator('#data')).toBeVisible()
  await expect(page.locator('#data h1')).toHaveText('Test analytics')
  await expect(page.locator('#funnel')).toContainText('Test page loads')
  expect(await page.locator('#data').textContent()).not.toMatch(/[а-яё]/i)
  await expect(page.locator('#overview')).toBeHidden()
  await page.click('#exit')
  await expect(page.locator('#overview-content')).toBeVisible()
  await expect(page.locator('#token')).toBeHidden()
  await expect(page.locator('#routes')).toBeEmpty()
  await expect(page.locator('#target')).toBeEmpty()
  await expect(page.locator('#token')).toHaveValue('')
})

test('Russian analytics stays available and English is the default even on a Russian device',async({browser})=>{
  const page=await browser.newPage({locale:'ru-RU',viewport:{width:320,height:900}})
  await page.goto(origin+'/admin')
  await expect(page.locator('#overview h1')).toHaveText('Statistics')
  await page.getByRole('link',{name:'Русский'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang','ru')
  await expect(page.locator('#overview h1')).toHaveText('Статистика')
  await expect(page.locator('#overview-status')).toContainText('раз в 5 минут')
  await expect(page.locator('#overview-totals')).toContainText('Дали пять коту')
  await expect(page.locator('#overview-actions')).toContainText('Загрузки страницы теста')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  await page.click('#owner-login')
  await page.fill('#token',process.env.AHF_TEST_TOKEN!)
  await page.click('#login button')
  await expect(page.locator('#target')).toContainText('0 из 10')
  await page.click('#exit')
  await page.getByRole('link',{name:'English'}).click()
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  await expect(page.locator('#overview h1')).toHaveText('Statistics')
  await page.close()
})
