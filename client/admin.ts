import {translator,sourceLabel,englishProfiles,guideTitle,networkLabel} from '../src/analytics-language'
import {skills,countPassed} from '../src/bench-model'
import {journeys,profiles as russianProfiles,type Profile} from '../src/journeys'
import { loadBits, type Publication, flags,guideIds,guideFiles,type VisitEvent,vias,HOUR, type Kind, type Report, type Via, type Overview } from '../src/model'

const lang=document.documentElement.lang==='ru'?'ru':'en'
const locale=lang==='ru'?'ru-RU':'en-US'
const tr=translator(lang)
const testPageLoads=tr('Test page loads','Загрузки страницы теста')
const profiles=lang==='ru'?russianProfiles:englishProfiles
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const value=(id:string)=>el<HTMLSelectElement>(id).value
const checked=(id:string)=>el<HTMLInputElement>(id).checked
const text=(id:string,s:string)=>{el(id).textContent=s}
const stamp=(time:number)=>new Date(time).toISOString().slice(0,19).replace('T',' ')
const fmt=(n:number)=>n.toLocaleString(locale,{maximumFractionDigits:1})
const rate=(n:number,d:number)=>d?fmt(100*n/d)+'%':'—'
const sources=Object.fromEntries(vias.map(t=>[t,sourceLabel(t,lang)])) as Record<Via,string>
const labels:Record<Kind,string>={human_likely:tr('Likely human','Вероятно человек'),automation_likely:tr('Automation','Автоматизация'),unknown:tr('Unclassified request','Не распознан по запросу'),agent_hint:tr('Possible agent','Возможный агент'),agent_verified:tr('Verified agent','Агент подтверждён'),crawler:tr('Crawler','Краулер'),fetcher:tr('Fetcher','Загрузчик')}
const buttons={ui:tr('Button','Кнопка'),webmcp:'WebMCP'}
function node(tag:string,label:string|number) {
  const x=document.createElement(tag)
  x.textContent=String(label)
  return x
}
function metrics(id:string,values:Record<string,string|number>) {
  el(id).replaceChildren(...Object.entries(values).map(([label,n])=>{
    const col=document.createElement('div')
    col.append(node('b',n),node('span',label))
    return col
  }))
}
function table(id:string|HTMLElement,columns:string[],rows:(string|number)[][]) {
  const root=typeof id==='string'?el(id):id
  if(!rows.length) {root.replaceChildren(node('p',tr('No records for this period.','За выбранный период записей нет.')));return}
  const t=document.createElement('table')
  const h=t.createTHead().insertRow()
  for(const col of columns) h.append(node('th',col))
  const body=t.createTBody()
  for(const row of rows) {
    const tr=body.insertRow()
    for(const cell of row) tr.append(node('td',cell))
  }
  root.replaceChildren(t)
}
function render(data:Report) {
  const {at,from,observation:obs,funnel:f,invites:i,goal,breakdown,pages,feed}=data
  text('time',tr('Updated at ','Обновлено в ')+stamp(at).slice(11)+' UTC')
  const status=data.local?tr('Local database. External actions do not count.','Локальная база. Внешние действия не засчитываются.'):data.invalid?tr('Invalid observation settings.','Ошибка настроек наблюдения.'):
    !obs || at<obs.start?tr('Observation has not started.','Наблюдение не начато.'):at>=obs.end?tr('Observation ended.','Наблюдение завершено.'):tr('Observation in progress.','Идёт наблюдение.')
  const summary=goal.reduce((sum,row)=>sum+row.n,0)
  const target=el('target')
  target.replaceChildren(node('div',tr('High fives from verified external agents','Внешние действия с подтверждённым источником')),node('h2',summary+tr(' of 10',' из 10')),node('p',status))
  if(obs) target.append(node('p',stamp(obs.start)+' — '+stamp(obs.end)+tr(' UTC · excluded ',' UTC · исключено ')+fmt(data.excluded/60000)+tr(' min',' мин')))
  target.append(node('p',goal.map(row=>sources[row.via]+' '+row.n).join('  ·  ')))
  renderVisits(data)
  text('period',stamp(from)+' — '+stamp(at)+tr(' UTC · by event time or test start time',' UTC · по времени событий или начала теста'))
  metrics('funnel',{[testPageLoads]:f.started,[tr('High fives','Дали пять')]:f.completed,[tr('Codes checked','Код проверили')]:f.verified,[tr('Completion rate','В действие')]:rate(f.completed,f.started),[tr('Verification rate','В проверку')]:rate(f.verified,f.completed)})
  metrics('invites',{[tr('Copied','Скопировали')]:i.sent,[tr('Opened','Открыли')]:i.opened,[tr('High fives','Дали пять')]:i.completed,[tr('Codes checked','Код проверили')]:i.verified})
  const sum=(c:string)=>breakdown.reduce((n,r)=>n+(r.channel===c?r.n:0),0)
  text('breakdown',`${buttons.ui} · ${sum('ui')}    WebMCP · ${sum('webmcp')}    ${tr('Latest 50 actions. Client and method filters apply only here.','Последние 50 действий. Фильтры клиента и способа применяются только здесь.')}`)

  table('feed',[tr('Time (UTC)','Время UTC'),tr('Action tag / referrer','Метка действия / реферер'),tr('Request client','Клиент на запросе'),tr('Evidence','Основание'),tr('Method','Способ'),tr('Seconds','Секунд'),tr('Code','Код'),tr('Verification','Проверка')],feed.map(r=>[
    stamp(r.completed_at),sources[r.via]+(r.referrer_group==='none'?'':' / '+r.referrer_group),
    (r.provider==='anthropic'?'Claude · ':r.provider==='openai'?'ChatGPT · ':'')+labels[r.action_class],
    evidence[r.evidence]??'—',buttons[r.channel],fmt((r.completed_at-r.started_at)/1000),'…'+r.suffix,
    r.first_verified_at?stamp(r.first_verified_at)+' UTC':tr('No','Нет')
  ]))
  table('split',[tr('Source','Вход'),tr('Client','Клиент'),tr('Method','Способ'),tr('Actions','Действий')],breakdown.map(r=>[sources[r.via],labels[r.action_class],buttons[r.channel],r.n]))
  const {groups,traffic}=data.practice
  const mission={form:tr('Parcel','Посылка'),table:tr('Table','Таблица'),booking:tr('Flight','Рейс')}
  const entries={...sources,home:tr('Home','Главная'),catalog:tr('Catalog','Каталог')}
  const bench=data.benchmark
  const started=bench.reduce((n,r)=>n+r.n,0)
  const scored=bench.reduce((n,r)=>n+(r.mask===null?0:r.n),0)
  const points=bench.reduce((n,r)=>n+countPassed(r.mask??0)*r.n,0)
  metrics('bench-metrics',{[tr('Started','Начали')]:started,[tr('Scored','Получили баллы')]:scored,[tr('Average score','Средний балл')]:scored?fmt(points/scored)+' / 10':'—',
    [tr('Perfect scores','Все 10 баллов')]:bench.reduce((n,r)=>n+(r.mask===1023?r.n:0),0)})
  table('bench-skills',[tr('Skill','Навык'),tr('Passed','Прошли'),tr('Failed or skipped','Не прошли или пропустили'),tr('Pass rate','Успех')],scored?skills.map((title,i)=>{
    const passed=bench.reduce((n,r)=>n+((r.mask??0)&(1<<i)?r.n:0),0)
    return [title,passed,scored-passed,rate(passed,scored)]
  }):[])
  table('bench-via',[tr('Entry tag','Метка входа'),tr('Started','Начали'),tr('Scored','С результатом'),tr('Average score','Средний балл')],Array.from(new Set(bench.map(b=>b.via)),via=>{
    const rows=bench.filter(r=>r.via===via)
    const done=rows.reduce((n,r)=>n+(r.mask===null?0:r.n),0)
    return [entries[via],rows.reduce((n,r)=>n+r.n,0),done,done?fmt(rows.reduce((n,r)=>n+countPassed(r.mask??0)*r.n,0)/done):'—']
  }))
  const totalBy=(key:'started'|'finished'|'verified'|'agent')=>groups.reduce((sum,row)=>sum+row[key],0)
  metrics('lab-metrics',{[tr('Started','Запустили')]:totalBy('started'),[tr('Solved','Решили')]:totalBy('finished'),[tr('Solve rate','Доля решений')]:rate(totalBy('finished'),totalBy('started')),[tr('Verified source','Источник подтверждён')]:totalBy('agent'),[tr('Codes checked','Код проверили')]:totalBy('verified')})
  table('lab-groups',[tr('Task','Задание'),tr('Source','Вход'),tr('Starts','Старт'),tr('Solved','Решили'),tr('First try','Сразу'),tr('Code checks','Проверка кода'),tr('Verified agents','Подтв. агенты'),tr('Possible agents','Возможные')],groups.map(g=>[
    mission[g.task],entries[g.via],g.started,g.finished,g.first_try,g.verified,g.agent,g.hints]))
  table('guide-outcomes',[tr('Cat test link tag','Метка ссылки на кота'),tr('HTML requests','Запросы HTML'),testPageLoads,tr('High fives','Дали пять'),tr('Codes checked','Проверили код'),tr('Verified agents','Подтв. агенты')],
    data.articleLinks.map(row=>[sources[row.via],row.requests,row.started,row.finished,row.verified,row.agents]))
  table('guide-traffic',[tr('Resource','Ресурс'),tr('Client','Клиент'),tr('Requests','Запросы')],traffic.filter(t=>t.resource.startsWith('/guides')).map(t=>[t.resource,labels[t.request_class],t.n]))
  table('lab-traffic',[tr('Resource','Ресурс'),tr('Client','Клиент'),tr('Requests','Запросы')],traffic.filter(t=>!t.resource.startsWith('/guides')).map(t=>[t.resource,labels[t.request_class],t.n]))
  const last=new Map<Kind,{n:number;time:number}>()
  let total=0
  for(const row of pages) {
    total+=row.n
    if(!last.has(row.request_class)) last.set(row.request_class,{time:row.last_seen_at,n:row.hour_utc===data.hour?row.n:0})
  }
  text('page-total',`${total}${tr(' HTML requests since ',' запросов HTML с ')}${stamp(Math.floor(from/HOUR)*HOUR)}${tr(' UTC. The current hour is incomplete.',' UTC. Текущий час неполный.')}`)
  table('visits',[tr('Client','Клиент'),tr('Last request (UTC)','Последний запрос UTC'),tr('This hour','За текущий час')],Array.from(last,([k,v])=>[labels[k],stamp(v.time),v.n]))
  table('hours',[tr('Hour (UTC)','Час UTC'),tr('Client','Клиент'),tr('Requests','Запросы')],pages.map(r=>[stamp(r.hour_utc).slice(0,16)+(r.hour_utc===data.hour?tr(' · current',' · текущий'):''),labels[r.request_class],r.n]))
}
function showOverview(r:Overview) {
  metrics('overview-totals',{[tr('Visits','Визитов')]:fmt(r.visits),[tr('Visits by verified agents','Визитов подтверждённых агентов')]:fmt(r.agents),
    [tr('High fives for the cat','Дали пять коту')]:fmt(r.fives),[tr('High fives from verified agents','Из них подтверждённые агенты')]:fmt(r.confirmed)})
  text('overview-visits',tr('Total · ','Всего · ')+fmt(r.visits))
  const groups:[string,number][]=[
    [tr('Verified agents','Подтверждённые агенты'),r.agents],[tr('Possible agents','Возможные агенты'),r.possible],[tr('Likely human','Вероятно люди'),r.humans],
    [tr('Crawlers','Краулеры'),r.crawlers],[tr('Fetchers','Загрузчики'),r.fetchers],[tr('Automation','Автоматизация'),r.automation],[tr('Unclassified','Мало данных'),r.unknown]]
  el('overview-types').replaceChildren(...groups.map(([label,count])=>{
    const row=document.createElement('div')
    const bar=document.createElement('progress')
    bar.max=r.visits||1
    bar.value=count
    bar.setAttribute('aria-hidden','true')
    row.append(node('span',label),bar,node('b',fmt(count)))
    return row
  }))
  const actions:Record<string,number>={[tr('Events recorded','Записано событий')]:r.events,[testPageLoads]:r.starts,
    [tr('High fives','Хай-файвов')]:r.fives,[tr('Codes checked','Проверенных кодов')]:r.checked,[tr('Playground tasks solved','Решённых заданий в тренажёре')]:r.solved,[tr('Benchmarks completed','Завершённых бенчмарков')]:r.scored}
  el('overview-actions').replaceChildren(...Object.entries(actions).map(([label,count])=>{
    const row=document.createElement('div')
    row.append(node('span',label),node('b',fmt(count)))
    return row
  }))
  text('overview-status',tr('Updated ','Данные на ')+new Date(r.at).toLocaleString(locale,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+tr(' local time. Refreshes every 5 minutes.',' по местному времени. Сводка обновляется раз в 5 минут.'))
  el('overview-content').hidden=false
}
let loading:AbortController|undefined,loadedAt=0
async function loadOverview() {
  if(el('overview').hidden)return
  loading?.abort()
  const controller=loading=new AbortController()
  const button=el<HTMLButtonElement>('overview-reload')
  button.disabled=true
  text('overview-status',tr('Loading statistics…','Загружаем сводку…'))
  try {
    const res=await fetch('/api/overview?days='+value('overview-days'),{credentials:'omit',signal:controller.signal})
    if(!res.ok) throw Error()
    const data:Overview=await res.json()
    if(!controller.signal.aborted) {showOverview(data);loadedAt=Date.now()}
  } catch {
    if(!controller.signal.aborted) text('overview-status',tr('Could not load statistics. ','Не удалось загрузить сводку. ')+(el('overview-content').hidden?tr('Select Refresh to try again.','Нажмите «Обновить», чтобы попробовать снова.'):tr('Showing the last available data.','Показаны данные последней успешной загрузки.')))
  } finally {if(loading===controller){button.disabled=false;loading=undefined}}
}
el('overview-days').onchange=()=>{
  el('overview-content').hidden=true
  void loadOverview()
}
el('overview-reload').onclick=loadOverview
addEventListener('pageshow',()=>void loadOverview())
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!loading&&Date.now()-loadedAt>=300000)void loadOverview()
})
setInterval(()=>{if(!document.hidden&&!loading) void loadOverview()},300000)
function toggleLogin(open:boolean) {
  el('login').hidden=!open
  el('owner-login').setAttribute('aria-expanded',String(open))
  el<HTMLInputElement>('token').value=''
  if(open) el('token').focus()
}
el('owner-login').onclick=()=>toggleLogin(el('login').hidden)
let eventPage=0,token='',current:AbortController|undefined
function logout() {
  current?.abort()
  token=''
  eventPage=0
  cached=undefined
  text('link-status','')
  el<HTMLDetailsElement>('link-builder').open=false
  selected=''
  el<HTMLSelectElement>('route-event').value=''
  el<HTMLSelectElement>('candidate-type').value=''
  el<HTMLSelectElement>('signal-filter').value=''
  el<HTMLInputElement>('pub-date').value=''
  text('pub-status','')
  el('data').hidden=el('exit').hidden=true
  el('guest-tools').hidden=el('overview').hidden=false
  toggleLogin(false)
  text('error','')
  for(const id of ['pulse-stats','pulse-table','pub-log','load-table','networks','reassessed','candidates','candidate-count','bench-metrics','bench-skills','bench-via','coverage','classes','route-total','routes','web-metrics','origins','signals','directory-list','time','target','period','funnel','invites','breakdown','feed','split','page-total','visits','hours','lab-metrics','lab-groups','lab-traffic','guide-outcomes','guide-traffic']) el(id).replaceChildren()
}
async function refresh() {
  if(!token) return
  current?.abort()
  const controller=current=new AbortController()
  const params=new URLSearchParams({page:String(eventPage),days:value('days'),via:value('via'),kind:value('kind'),channel:value('channel'),owner:checked('owner')?'1':'0'})
  try {
    const response=await fetch('/api/admin/summary?'+params,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:controller.signal})
    if(controller.signal.aborted)return
    if(response.status===401) {logout();toggleLogin(true);text('error',tr('Check your token and server settings.','Проверьте токен и настройки сервера.'));return}
    if(response.status===429) {text('error',tr('Too many attempts. Try again in a minute.','Слишком много попыток. Повторите через минуту.'));return}
    if(!response.ok) throw Error()
    const result=await response.json() as Report
    if(controller.signal.aborted) return
    render(result)
    loading?.abort()
    toggleLogin(false)
    el('guest-tools').hidden=el('overview').hidden=true
    el('data').hidden=el('exit').hidden=false
    text('error','')
  } catch {
    if(!controller.signal.aborted) text('error',tr('Refresh failed. ','Обновление не удалось. ')+(el('data').hidden?tr('Please sign in again.','Повторите вход.'):tr('Showing the last available data.','Показаны данные последней успешной загрузки.')))
  } finally {if(current===controller) current=undefined}
}
el('login').onsubmit=e=>{
  e.preventDefault()
  const field=el<HTMLInputElement>('token')
  token=field.value.trim()
  field.value=''
  void refresh()
}
el('exit').onclick=()=>{logout();void loadOverview();el('owner-login').focus()}
el('reload').onclick=refresh
el('newer').onclick=()=>{eventPage=Math.max(0,eventPage-1);void refresh()}
el('older').onclick=()=>{eventPage++;void refresh()}
for(const id of ['days','via','kind','channel','owner']) el(id).onchange=()=>{
  if(['days','owner','via'].includes(id)) eventPage=0
  if(id==='via'&&value('via')==='owner') el<HTMLInputElement>('owner').checked=true
  if(id==='owner'&&!checked('owner')&&value('via')==='owner') el<HTMLSelectElement>('via').value=''
  void refresh()
}
function poll() {if(!eventPage&&token&&!current&&checked('auto')&&!document.hidden&&!el('data').hidden) void refresh()}
document.addEventListener('visibilitychange',poll)
addEventListener('pagehide',logout)
setInterval(poll,15000)
const evidence:Record<string,string>={
  asset_fetch:tr('Assets requested without a JS execution signal','Запрошены ресурсы без сигнала запуска JS'),rapid_group:tr('Near-simultaneous requests','Запросы почти одновременно'),
  tagged_wave:tr('Spike after a tagged post','Всплеск по метке публикации'),timing_only:tr('Only the time and page matched','Совпало только время и страница'),new_link:tr('Spike on a new link','Всплеск по новой ссылке'),
  claude_ua_sail:tr('Client name and SAIL network','Имя и сеть SAIL'),none:tr('No service identifier','Нет идентификатора сервиса'),header_only:tr('Header only','Только заголовок'),verified_ip:tr('Client name and official network','Имя и официальная сеть'),
  ip_mismatch:tr('Network mismatch','Сеть не совпала'),no_directory:tr('No current directory','Нет свежего списка'),check_unavailable:tr('Verification failed','Сбой проверки'),conflict:tr('Conflicting signals','Противоречие'),
  signed_host:tr('Only the domain is signed','Подписан только домен'),verified_signature:tr('Verified signature','Подпись проверена'),signature_seen:tr('Reused signature','Повтор подписи'),
  unverified_signature:tr('Unverified signature','Подпись не подтверждена'),automation_ua:tr('Automation client','Клиент автоматизации'),webdriver:'WebDriver',
  metadata:tr('Sitemap, rules or site description requested','Запрос карты, правил или описания сайта'),file_only:tr('Data requested','Запрошены данные'),http_only:tr('No JavaScript signal','Нет сигнала JavaScript'),
  task_activity:tr('Test action recorded','Есть действие в тесте'),brief_input:tr('Input or scrolling','Ввод или прокрутка'),visible:tr('Tab visible for at least 5 seconds','Вкладка видна от 5 с'),js_only:tr('JavaScript without input','JavaScript без сигнала ввода'),
  preview_ua:tr('Preview header','Предпросмотр по заголовку'),prefetch:tr('Prefetch','Предзагрузка'),tool:tr('Reported WebMCP use','Заявлен WebMCP'),input:tr('Scrolling and input with a pause','Прокрутка и ввод с паузой')
}
const names:Record<string,string>={anthropic:'Claude-Agent',claudebot:'ClaudeBot',claudesearch:'Claude-SearchBot',
  claudeuser:'Claude-User',openai:tr('ChatGPT · keys','ChatGPT · ключи'),gpt:'GPTBot',search:'OAI-SearchBot',user:'ChatGPT-User',
  apple:'Applebot',commoncrawl:'CCBot',perplexity:'PerplexityBot',perplexityuser:'Perplexity-User',
  ads:'OAI-AdsBot',google:'Googlebot',bing:'Bingbot'}
const actionNames:Record<string,string>={bench_start:tr('Benchmark started','Начали бенчмарк'),bench_tool:tr('Beacon request','Запрос маяка'),bench_score:tr('Scored','Получили баллы'),page:tr('Page','Страница'),file:tr('File request','Запрос файла'),start:tr('Test initialized','Тест загружен'),high_five:tr('High fives','Дали пять'),
  practice_start:tr('Task started','Начали задание'),practice_pass:tr('Task solved','Решили задание'),practice_miss:tr('Task error','Ошибка в задании'),
  verified:tr('Code verified','Код проверен'),invalid:tr('Code not found','Код не найден'),invite:tr('Prompt copied','Скопировали задачу')}
const pathNames:Record<string,string>={'/benchmark':tr('Benchmark','Бенчмарк'),'/benchmark/brief':tr('Brief','Справка'),'/developers':'API','/observatory':tr('Observatory','Статистика'),'/':tr('Cat','Кот'),'/guides':tr('Guides','Статьи'),'/playground':tr('Playground','Тренажёр'),'/playground/booking':tr('Flight','Рейс'),
  '/playground/form':tr('Parcel','Посылка'),'/playground/table':tr('Table','Таблица')}
for(const id of guideIds) pathNames['/guides/'+guideFiles[id].slug]=guideTitle(id,lang)
const linkNames={...sources,home:tr('Home','Главная'),catalog:tr('Catalog','Каталог')}
const navigation:Record<string,string>={'cross-site':tr('External link','Внешний переход'),'same-origin':tr('Same origin','Внутри сайта'),'same-site':tr('Related site','Связанный сайт'),none:tr('No referring page','Без страницы-источника')}
const confidence={high:tr('High','Высокая'),medium:tr('Medium','Средняя'),low:tr('Low','Низкая')}
const sourceParts=(e:VisitEvent)=>{
  const via=e.entryVia??e.via, ref=e.entryRef??e.ref
  const tag=via==='unmarked'?'':linkNames[via], nav=navigation[e.entryNav??'']??''
  const utm=(e.entryCampaign||'').replace('Публикация №',tr('Post #','Публикация №'))
  const host=ref==='none'?'':ref==='other'?tr('Other site','Другой сайт'):ref
  return {tag,utm,nav,host,headline:[tag,utm,host||nav].filter(Boolean).join(' · ')||tr('No source provided','Источник не передан')}
}
const stage=(r:VisitEvent)=>r.action==='page'||r.action==='file'?pathNames[r.resource]??r.resource.split('/').pop()!:actionNames[r.action]
const trace=(r:VisitEvent)=>{
  const list=[]
  if(r.action==='page') list.push(loadLabel(r.loads))
  for(const [key,name] of Object.entries({js:'JS',visible:tr('Tab visible ≥5 s','Вкладка видна ≥5 с'),edit:tr('Form input','Ввод в форму'),touch:tr('Touchscreen','Сенсорный экран'),spaced:tr('Pause ≥2.5 s','Пауза ≥2,5 с'),pointer:tr('touch / mouse','касание / мышь'),keyboard:tr('keyboard','клавиатура'),scroll:tr('scroll','прокрутка'),
    webdriver:'WebDriver',registered:tr('WebMCP ready','WebMCP готов'),failed:tr('WebMCP error','ошибка WebMCP'),invoked:tr('WebMCP call','вызов WebMCP')})) {
    if(r.flags&flags[key as keyof typeof flags]) list.push(name)
  }
  if(r.first_input!==null) list.push(tr('first activity after ','первая активность через ')+fmt(r.first_input/1000)+tr(' s',' с'))
  if(r.channel) list.push(r.channel==='webmcp'?'WebMCP':tr('Button','Кнопка'))
  return list.join(' · ')||'—'
}
let cached:Report|undefined,selected:Profile|''=''
el('all-visits').onclick=()=>{selected='';el<HTMLSelectElement>('signal-filter').value='';if(cached) renderVisits(cached)}
el('signal-filter').onchange=el('candidate-type').onchange=el('route-event').onchange=()=>{if(cached) renderVisits(cached)}
function renderVisits(data:Report) {
  cached=data
  const filter=value('via')
  const visits=journeys(data.events,data.assessments).filter(v=>!filter||(v.first.entryVia??v.first.via)===filter)
  table('signals',[tr('Client','Клиент'),tr('Service','Сервис'),tr('Evidence','Основание'),tr('Total','Всего'),tr('Pages','Страницы'),tr('Files','Файлы'),tr('High fives','Дали пять')],
    data.evidenceCounts.map(r=>[labels[r.kind],r.service||'—',evidence[r.evidence]||'—',r.n,r.pages,r.files,r.fives]))
  el('paging').hidden=data.eventCount<=500&&data.eventPage===0
  el<HTMLButtonElement>('newer').disabled=data.eventPage===0
  el<HTMLButtonElement>('older').disabled=data.eventCount<=(data.eventPage+1)*500
  text('coverage',`${tr('Visits by entry tag · ','Визиты по первой метке — ')}${visits.length}${tr('. Events in this period · ','. События за период — ')}${data.events.length}${tr(' of ',' из ')}${data.eventCount}. ${data.eventCount>500?tr('Page ','Страница ')+(data.eventPage+1)+tr(' of ',' из ')+Math.ceil(data.eventCount/500)+tr('. A visit can span two pages. ','. На границе страниц маршрут может разделиться. '):''}${data.eventPage?tr('Auto-refresh paused. ','Автообновление приостановлено. '):''}${tr('A visit can include multiple requests.','Один визит может включать несколько запросов.')}${checked('owner')?tr(' Owner tests included.',' Свои тесты включены.'):''}`)
  table('directory-list',[tr('Service','Сервис'),tr('Directory','Справочник'),tr('Valid until (UTC)','Актуален до, UTC')],Object.entries(names).map(([k,name])=>{
    const row=data.directories.find(item=>item.provider===k)
    return [name,k==='openai'?'Ed25519':'IP',data.local?tr('Local mode','Локальный режим'):row?stamp(row.expires):tr('Verification unavailable','Проверка недоступна')]
  }))
  const old=visits.filter(v=>v.rows.some(e=>e.network===null)).length
  text('reassessed',old?tr('Visits reassessed from older events · ','По прежним данным пересчитано визитов — ')+old+tr('. Network and browser details are unavailable for these visits.','. Для них новые сведения о сети и браузере отсутствуют.'):tr('We reassess visits from recorded events on each refresh.','Оценки пересчитываются по событиям при каждом обновлении.'))
  const order=Object.keys(profiles) as Profile[]
  const shown=order.filter(k=>k===selected||k.startsWith('agent_')||visits.some(v=>v.profile===k))
  el('classes').replaceChildren(...shown.map(k=>{
    const button=node('button','')
    button.append(node('b',visits.filter(v=>v.profile===k).length),node('span',profiles[k]))
    button.dataset.kind=k
    button.setAttribute('aria-pressed',String(selected===k))
    button.onclick=()=>{selected=selected===k?'':k;renderVisits(data)}
    return button
  }))
  const chosen=visits.filter(v=>!selected||v.profile===selected)
  renderPulses(chosen,data.publications??[])
  const candidates=visits.filter(v=>v.candidate)
  const count=(which:string)=>candidates.filter(v=>v.candidate===which).length
  text('candidate-count',tr('Verified · ','Подтверждённые — ')+count('confirmed')+tr(' · Possible · ',' · Возможные — ')+count('possible')+
    tr(' · Automation with an action · ',' · Автоматизация с действием — ')+count('automation')+tr('. Counts cover the selected source on this page across all categories.','. По выбранному входу на этой странице, независимо от категории.'))
  showRoutes('candidates',candidates.filter(v=>!value('candidate-type')||v.candidate===value('candidate-type')))
  const events=chosen.flatMap(v=>v.rows)
  const total=(flag:number)=>events.filter(e=>e.flags&flag).length
  metrics('web-metrics',{[tr('Supported','Поддержка')]:total(flags.supported),[tr('Registered','Регистрация')]:total(flags.registered),
    [tr('Registration failed','Ошибка регистрации')]:total(flags.failed),[tr('Invoked','Был вызов')]:total(flags.invoked),
    [tr('High fives','Дали пять')]:events.filter(e=>e.action==='high_five'&&e.channel==='webmcp').length})
  const origins=new Map<string,{labels:string[];totals:number[]}>()
  const networks=new Map<string,{labels:string[];n:number}>()
  for(const {first,rows} of chosen) {
    const {tag,utm,nav,host}=sourceParts(first)
    const labels=[tag,utm,host,nav].map(x=>x||'—'),key=JSON.stringify(labels)
    const row=origins.get(key)??{labels,totals:[0,0,0,0,0,0]}
    row.totals[0]++
    ;['file','practice_pass','high_five','verified','bench_score'].forEach((a,i)=>{row.totals[i+1]+=rows.filter(r=>r.action===a).length})
    origins.set(key,row)
    const info=[first.network==null?tr('Before tracking','До обновления'):networkLabel(first.network,lang),first.client||'—',first.country||'—']
    const nk=JSON.stringify(info),group=networks.get(nk)??{labels:info,n:0}
    group.n++
    networks.set(nk,group)
  }
  table('origins',[tr('Link tag','Метка ссылки'),tr('Campaign','Кампания'),tr('Referrer','Реферер'),tr('Navigation','Переход'),tr('Visits','Визиты'),tr('Files','Файлы'),tr('Tasks solved','Задания решены'),tr('High fives','Дали пять'),tr('Code checks','Проверки кода'),tr('Benchmarks scored','Баллы получены')],
    [...origins.values()].sort((a,b)=>b.totals[0]-a.totals[0]).map(r=>[...r.labels,...r.totals]))
  table('networks',[tr('Entry network','Сеть на входе'),tr('Browser family','Семейство браузера'),tr('Network country','Страна сети'),tr('Visits','Визиты')],
    [...networks.values()].sort((a,b)=>b.n-a.n).map(r=>[r.labels[0]||tr('No data','Нет данных'),...r.labels.slice(1),r.n]))
  const event=value('route-event')
  const matches=chosen.filter(matchesSignal).filter(v=>!event||v.rows.some(e=>event==='tool'?e.flags&flags.invoked:e.action===event))
  text('route-total',`${selected?profiles[selected]:tr('All categories','Все категории')}${tr(' · Visits · ',' · визиты — ')}${matches.length}${tr('. Expand a visit to see its events and the evidence behind the classification.','. Раскройте визит для просмотра событий и оснований оценки.')}`)
  showRoutes('routes',matches)
}
const seconds=(ms:number)=>ms>0&&ms<50?tr('<0.1 s','<0,1 с'):fmt(ms/1000)+tr(' s',' с')
const unique=(values:(string|null)[])=>Array.from(new Set(values.filter(Boolean))).join(', ')
function showRoutes(id:string,visits:ReturnType<typeof journeys>) {
  const root=el(id)
  const opened=new Set(Array.from(root.querySelectorAll('details[open]'),item=>item.id))
  const list=visits.map(v=>{
    const {first,rows,profile,reason}=v
    const item=document.createElement('details')
    item.id=id+'-'+first.at+'-'+first.visit
    const services=unique(rows.map(r=>r.service).filter(service=>service!=='HeadlessChrome'))
    const {headline,nav,host}=sourceParts(first)
    const summary=node('summary','')
    const badge=node('span',profiles[profile])
    badge.className='visit-badge '+v.confidence
    badge.title=tr('Client type confidence · ','Уверенность в типе клиента — ')+confidence[v.confidence].toLowerCase()
    const time=node('time',stamp(first.at)+' UTC')
    summary.append(badge,time,node('b',[services,headline].filter(Boolean).join(' · ')))
    const description=[evidence[reason],unique(rows.map(r=>networkLabel(r.network??'',lang))),unique(rows.map(r=>r.client)),first.country,
      v.elapsed>0?tr('Observed for ','Наблюдали ')+seconds(v.elapsed):'',v.firstInput!==null?tr('First activity after ','Первая активность через ')+seconds(v.firstInput):'']
    summary.append(node('small',description.filter(Boolean).join(' · ')))
    const details=signalDescription(v)
    if(details) summary.append(node('small',details))
    const steps=rows.slice(0,8).map(stage).join(' → ')+(rows.length>8?' … +'+(rows.length-8):'')
    const trail=node('small',steps)
    trail.className='steps'
    summary.append(trail)
    const box=node('div','')
    function fill(){
      if(box.childElementCount) return
      const facts=[tr('Client type confidence · ','Уверенность в типе клиента — ')+confidence[v.confidence].toLowerCase(),
        v.pages+tr(' pages',' стр.'),v.dataReads+tr(' data requests',' запросов данных'),v.completion!==null?tr('Time to result · ','До результата ')+seconds(v.completion):'',
        v.bits&flags.webdriver?'WebDriver':'',v.bits&flags.invoked?tr('WebMCP invoked','Вызван WebMCP'):'',
        rows.some(r=>r.kind==='agent_verified'&&r.action==='high_five')?tr('High five from a verified agent','Источник пятюни подтверждён'):'']
      box.append(node('p',facts.filter(Boolean).join(' · ')))
      const entry=[tr('Entry via ','Вход через ')+(first.landing??first.resource),host&&nav?nav:'',
        first.entryAt<first.at?tr('Visit began before this sample. Times cover visible events only.','Начало за границей выборки, время рассчитано по видимой части'):'',
        first.network===null?tr('Older visit without network or browser data','Исторические данные, сведения о сети и браузере не собирались'):'']
      box.append(node('p',entry.filter(Boolean).join(' · ')))
      const detail=node('div','')
      detail.className='scroll'
      table(detail,[tr('Elapsed','От начала'),tr('Event','Событие'),tr('Resource','Ресурс'),tr('Tag','Метка'),tr('Server signal','Сигнал сервера'),tr('Browser and activity','Браузер и действия')],rows.map(r=>[
        '+'+seconds(r.at-first.at),actionNames[r.action]??r.action,r.resource,linkNames[r.via],
        [r.service,r.kind==='unknown'?'':labels[r.kind],evidence[r.evidence]].filter(Boolean).join(' · '),trace(r)]))
      box.append(detail)
    }
    item.ontoggle=()=>{if(item.open) fill()}
    item.append(summary,box)
    if(opened.has(item.id)) {item.open=true;fill()}
    return item
  })
  root.replaceChildren(...(list.length?list:[node('p',id==='candidates'?tr('No matching visits in this sample.','Подходящих визитов в этой выборке пока нет.'):tr('No matching visits for this period.','За выбранный период таких визитов нет.'))]))
}

function publicationLink() {
  const post=value('link-post')
  const valid=/^[1-9]\d{0,2}$/.test(post)
  const url=new URL(value('link-page'),location.origin)
  url.searchParams.set('via',value('link-via'))
  url.searchParams.set('post',post)
  el<HTMLInputElement>('link-url').value=valid?url.href:''
  el<HTMLButtonElement>('link-copy').disabled=!valid
  el<HTMLButtonElement>('pub-save').disabled=!valid
  text('pub-status','')
  text('link-status',valid?'':tr('Enter a whole number from 1 to 999.','Введите целое число от 1 до 999.'))
}
for(const field of ['link-via','link-page','link-post']) el(field).oninput=publicationLink
el('link-copy').onclick=async()=>{
  const link=el<HTMLInputElement>('link-url')
  if(!link.value) return
  try {await navigator.clipboard.writeText(link.value);text('link-status',tr('Link copied.','Ссылка скопирована.'))}
  catch {link.select();text('link-status',tr('Copy the selected link.','Скопируйте выделенную ссылку.'))}
}
publicationLink()

type Visit=ReturnType<typeof journeys>[number]
function loadLabel(mask:number|null) {
  if(mask==null)return tr('Assets not tracked','Ресурсы не измерялись')
  const names=[mask&loadBits.css?'CSS':'',mask&loadBits.image?tr('Logo','Логотип'):'',mask&loadBits.script?tr('Script','Скрипт'):''].filter(Boolean)
  return names.length?names.join(' + '):tr('No asset requests','Нет запросов ресурсов')
}
const changeNames={published:tr('Published','Публикация'),edited:tr('Edited','Правка'),observed:tr('First seen','Первое наблюдение')}
const pubName=(p:Publication)=>linkNames[p.via]+(p.post?tr(' #',' №')+p.post:'')
const postDetail=(p:Publication)=>p.change==='observed'?tr('first request','по первому запросу'):p.tagged?tr('tag match','по метке'):tr('timing only','только по времени')
function signalDescription(v:Visit) {
  const b=v.burst,p=v.after
  const lines=[]
  if(b) lines.push(tr('Burst of ','Серия из ')+b.count+tr(' in ',' за ')+b.span+tr(' ms',' мс'),...b.countries,...b.networks.map(n=>networkLabel(n,lang)))
  if(p) lines.push(pubName(p),changeNames[p.change]+' +'+seconds(p.delay),postDetail(p))
  if(v.loads) lines.push(loadLabel(v.loads),v.bits&flags.js?tr('JS executed','JS запущен'):tr('No JS signal','Нет сигнала JS'))
  return lines.join(' · ')
}
function matchesSignal(v:Visit) {
  switch(value('signal-filter')){
    case 'burst':return !!v.burst
    case 'after':return !!v.after&&v.after.change!=='observed'
    case 'observed':return v.after?.change==='observed'
    case 'assets':return !!v.loads&&!(v.bits&flags.js)
    case 'bare':return v.loads===0&&!(v.bits&flags.js)
    case 'legacy':return v.rows.some(e=>e.action==='page'&&e.loads==null)
    default:return true
  }
}
function renderPulses(visits:Visit[],posts:Publication[]) {
  const series=new Map<string,(string|number)[]>(),windows=new Map<string,(string|number)[]>()
  const resources=new Map<string,{n:number;js:number}>()
  let correlated=0,unexecuted=0
  for(const v of visits) {
    const b=v.burst,p=v.after
    if(b) {
      const row=v.rows.find(r=>r.action==='page'&&r.at>=b.start&&r.at<=b.start+b.span)??v.first
      series.set(JSON.stringify([b.start,row.resource,row.via,row.campaign]),[stamp(b.start),tr('Burst','Серия'),row.resource,
        b.count,b.span+tr(' ms',' мс'),[...b.countries,...b.networks.map(n=>networkLabel(n,lang))].join(' · ')||'—'])
    }
    if(p&&p.count>=3) {
      correlated++
      windows.set(JSON.stringify([p.at,p.via,p.path,p.post]),[stamp(p.at),changeNames[p.change],pubName(p)+' · '+p.path,
        p.count,tr('up to 60 s','до 60 с'),postDetail(p)])
    }
    for(const r of v.rows) if(r.action==='page') {
      const key=loadLabel(r.loads),stats=resources.get(key)??{n:0,js:0}
      stats.n++
      if(r.flags&flags.js) stats.js++
      else if(r.loads) unexecuted++
      resources.set(key,stats)
    }
  }
  metrics('pulse-stats',{[tr('Bursts','Серий')]:series.size,[tr('Link spikes','Всплесков по ссылке')]:windows.size,[tr('Visits in spikes','Визитов во всплесках')]:correlated,[tr('Pages with assets but no JS signal','Страниц с ресурсами без сигнала JS')]:unexecuted})
  table('pulse-table',[tr('Start (UTC)','Начало UTC'),tr('Event','Событие'),tr('Link','Ссылка'),tr('Visits','Визиты'),tr('Interval','Интервал'),tr('Signals','Признаки')],
    [...series.values(),...windows.values()].sort((a,b)=>String(b[0]).localeCompare(String(a[0]))))
  table('pub-log',[tr('Time (UTC)','Время UTC'),tr('Event','Событие'),tr('Source','Источник'),tr('Page','Страница'),tr('Match','Сопоставление')],
    posts.map(p=>[stamp(p.at),changeNames[p.change],pubName(p),p.path,postDetail(p)]))
  table('load-table',[tr('Requests','Запросы'),tr('Pages','Страницы'),tr('JS signal','Сигнал JS'),tr('No JS signal','Без сигнала JS')],[...resources].map(([label,r])=>[label,r.n,r.js,r.n-r.js]))
}
el('pub-save').onclick=async()=>{
  const field=el<HTMLInputElement>('pub-date')
  const at=field.value?Date.parse(field.value+'Z'):Date.now()
  if(!token||!field.validity.valid||!Number.isFinite(at)||at>Date.now()||Date.now()-at>30*86400000) {
    text('pub-status',tr('Enter a UTC time within the past 30 days.','Укажите время за последние 30 дней в UTC.'));return
  }
  const button=el<HTMLButtonElement>('pub-save')
  button.disabled=true
  try {
    const response=await fetch('/api/admin/publications',{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({at:Math.floor(at/1000)*1000,post:Number(value('link-post')),via:value('link-via'),
        path:value('link-page'),change:value('pub-change'),tagged:true})})
    if(!response.ok)throw Error()
    if(!token)return
    text('pub-status',tr('Entry saved for ','Запись сохранена за ')+stamp(at)+' UTC.')
    await refresh()
  } catch {if(token)text('pub-status',tr('Could not save. Check the UTC time and your sign-in.','Не удалось сохранить. Проверьте время UTC и авторизацию.'))}
  finally {button.disabled=!value('link-url')}
}
