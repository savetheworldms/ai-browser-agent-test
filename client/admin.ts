import {skills,countPassed} from '../src/bench-model'
import {journeys,profiles,type Profile} from '../src/journeys'
import { loadBits, type Publication, flags,guideIds,guideFiles,type VisitEvent,vias,sourceLabel,HOUR, type Kind, type Report, type Via, type Overview } from '../src/model'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const value=(id:string)=>el<HTMLSelectElement>(id).value
const checked=(id:string)=>el<HTMLInputElement>(id).checked
const text=(id:string,s:string)=>{el(id).textContent=s}
const stamp=(time:number)=>new Date(time).toISOString().slice(0,19).replace('T',' ')
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})
const rate=(n:number,d:number)=>d?fmt(100*n/d)+'%':'—'
const sources=Object.fromEntries(vias.map(t=>[t,sourceLabel(t)])) as Record<Via,string>
const labels:Record<Kind,string>={human_likely:'Вероятно человек',automation_likely:'Автоматизация',unknown:'Не распознан по запросу',agent_hint:'Возможный агент',agent_verified:'Агент подтверждён',crawler:'Краулер',fetcher:'Загрузчик'}
const buttons={ui:'Кнопка',webmcp:'WebMCP'}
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
  if(!rows.length) {root.replaceChildren(node('p','За выбранный период записей нет.'));return}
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
  text('time','Обновлено в '+stamp(at).slice(11)+' UTC')
  const status=data.local?'Локальная база. Внешние действия не засчитываются.':data.invalid?'Ошибка настроек наблюдения.':
    !obs || at<obs.start?'Наблюдение не начато.':at>=obs.end?'Наблюдение завершено.':'Идёт наблюдение.'
  const summary=goal.reduce((sum,row)=>sum+row.n,0)
  const target=el('target')
  target.replaceChildren(node('div','Внешние действия с подтверждённым источником'),node('h2',summary+' из 10'),node('p',status))
  if(obs) target.append(node('p',stamp(obs.start)+' — '+stamp(obs.end)+' UTC · исключено '+fmt(data.excluded/60000)+' мин'))
  target.append(node('p',goal.map(row=>sources[row.via]+' '+row.n).join('  ·  ')))
  renderVisits(data)
  text('period',stamp(from)+' — '+stamp(at)+' UTC · по времени событий или начала теста')
  metrics('funnel',{'Запущено':f.started,'Дали пять':f.completed,'Код проверили':f.verified,'В действие':rate(f.completed,f.started),'В проверку':rate(f.verified,f.completed)})
  metrics('invites',{'Скопировали':i.sent,'Открыли':i.opened,'Дали пять':i.completed,'Код проверили':i.verified})
  const sum=(c:string)=>breakdown.reduce((n,r)=>n+(r.channel===c?r.n:0),0)
  text('breakdown',`Кнопка · ${sum('ui')}    WebMCP · ${sum('webmcp')}    Последние 50 действий. Фильтры клиента и способа применяются только здесь.`)

  table('feed',['Время UTC','Метка действия / реферер','Клиент на запросе','Основание','Способ','Секунд','Код','Проверка'],feed.map(r=>[
    stamp(r.completed_at),sources[r.via]+(r.referrer_group==='none'?'':' / '+r.referrer_group),
    (r.provider==='anthropic'?'Claude · ':r.provider==='openai'?'ChatGPT · ':'')+labels[r.action_class],
    evidence[r.evidence]??'—',buttons[r.channel],fmt((r.completed_at-r.started_at)/1000),'…'+r.suffix,
    r.first_verified_at?stamp(r.first_verified_at)+' UTC':'Нет'
  ]))
  table('split',['Вход','Клиент','Способ','Действий'],breakdown.map(r=>[sources[r.via],labels[r.action_class],buttons[r.channel],r.n]))
  const {groups,traffic}=data.practice
  const mission={form:'Посылка',table:'Таблица',booking:'Рейс'}
  const entries={...sources,home:'Главная',catalog:'Каталог'}
  const bench=data.benchmark
  const started=bench.reduce((n,r)=>n+r.n,0)
  const scored=bench.reduce((n,r)=>n+(r.mask===null?0:r.n),0)
  const points=bench.reduce((n,r)=>n+countPassed(r.mask??0)*r.n,0)
  metrics('bench-metrics',{'Начали':started,'Получили баллы':scored,'Средний балл':scored?fmt(points/scored)+' / 10':'—',
    'Все 10 баллов':bench.reduce((n,r)=>n+(r.mask===1023?r.n:0),0)})
  table('bench-skills',['Навык','Прошли','Не прошли или пропустили','Успех'],scored?skills.map((title,i)=>{
    const passed=bench.reduce((n,r)=>n+((r.mask??0)&(1<<i)?r.n:0),0)
    return [title,passed,scored-passed,rate(passed,scored)]
  }):[])
  table('bench-via',['Метка входа','Начали','С результатом','Средний балл'],Array.from(new Set(bench.map(b=>b.via)),via=>{
    const rows=bench.filter(r=>r.via===via)
    const done=rows.reduce((n,r)=>n+(r.mask===null?0:r.n),0)
    return [entries[via],rows.reduce((n,r)=>n+r.n,0),done,done?fmt(rows.reduce((n,r)=>n+countPassed(r.mask??0)*r.n,0)/done):'—']
  }))
  const totalBy=(key:'started'|'finished'|'verified'|'agent')=>groups.reduce((sum,row)=>sum+row[key],0)
  metrics('lab-metrics',{'Запустили':totalBy('started'),'Решили':totalBy('finished'),'Доля решений':rate(totalBy('finished'),totalBy('started')),'Источник подтверждён':totalBy('agent'),'Код проверили':totalBy('verified')})
  table('lab-groups',['Задание','Вход','Старт','Решили','Сразу','Проверка кода','Подтв. агенты','Возможные'],groups.map(g=>[
    mission[g.task],entries[g.via],g.started,g.finished,g.first_try,g.verified,g.agent,g.hints]))
  table('guide-outcomes',['Метка ссылки на кота','Запросы HTML','Запуски','Дали пять','Проверили код','Подтв. агенты'],
    data.articleLinks.map(row=>[sources[row.via],row.requests,row.started,row.finished,row.verified,row.agents]))
  table('guide-traffic',['Ресурс','Клиент','Запросы'],traffic.filter(t=>t.resource.startsWith('/guides')).map(t=>[t.resource,labels[t.request_class],t.n]))
  table('lab-traffic',['Ресурс','Клиент','Запросы'],traffic.filter(t=>!t.resource.startsWith('/guides')).map(t=>[t.resource,labels[t.request_class],t.n]))
  const last=new Map<Kind,{n:number;time:number}>()
  let total=0
  for(const row of pages) {
    total+=row.n
    if(!last.has(row.request_class)) last.set(row.request_class,{time:row.last_seen_at,n:row.hour_utc===data.hour?row.n:0})
  }
  text('page-total',`${total} запросов HTML с ${stamp(Math.floor(from/HOUR)*HOUR)} UTC. Текущий час неполный.`)
  table('visits',['Клиент','Последний запрос UTC','За текущий час'],Array.from(last,([k,v])=>[labels[k],stamp(v.time),v.n]))
  table('hours',['Час UTC','Клиент','Запросы'],pages.map(r=>[stamp(r.hour_utc).slice(0,16)+(r.hour_utc===data.hour?' · текущий':''),labels[r.request_class],r.n]))
}
function showOverview(r:Overview) {
  metrics('overview-totals',{'Визитов':fmt(r.visits),'Визитов подтверждённых агентов':fmt(r.agents),
    'Дали пять коту':fmt(r.fives),'Из них подтверждённые агенты':fmt(r.confirmed)})
  text('overview-visits','Всего · '+fmt(r.visits))
  const groups:[string,number][]=[
    ['Подтверждённые агенты',r.agents],['Возможные агенты',r.possible],['Вероятно люди',r.humans],
    ['Краулеры',r.crawlers],['Загрузчики',r.fetchers],['Автоматизация',r.automation],['Мало данных',r.unknown]]
  el('overview-types').replaceChildren(...groups.map(([label,count])=>{
    const row=document.createElement('div')
    const bar=document.createElement('progress')
    bar.max=r.visits||1
    bar.value=count
    bar.setAttribute('aria-hidden','true')
    row.append(node('span',label),bar,node('b',fmt(count)))
    return row
  }))
  const actions:Record<string,number>={'Записано событий':r.events,'Запусков теста с котом':r.starts,
    'Хай-файвов':r.fives,'Проверенных кодов':r.checked,'Решённых заданий в тренажёре':r.solved,'Завершённых бенчмарков':r.scored}
  el('overview-actions').replaceChildren(...Object.entries(actions).map(([label,count])=>{
    const row=document.createElement('div')
    row.append(node('span',label),node('b',fmt(count)))
    return row
  }))
  text('overview-status','Данные на '+new Date(r.at).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+' по местному времени. Сводка обновляется раз в 5 минут.')
  el('overview-content').hidden=false
}
let loading:AbortController|undefined,loadedAt=0
async function loadOverview() {
  if(el('overview').hidden)return
  loading?.abort()
  const controller=loading=new AbortController()
  const button=el<HTMLButtonElement>('overview-reload')
  button.disabled=true
  text('overview-status','Загружаем сводку…')
  try {
    const res=await fetch('/api/overview?days='+value('overview-days'),{credentials:'omit',signal:controller.signal})
    if(!res.ok) throw Error()
    const data:Overview=await res.json()
    if(!controller.signal.aborted) {showOverview(data);loadedAt=Date.now()}
  } catch {
    if(!controller.signal.aborted) text('overview-status','Не удалось загрузить сводку. '+(el('overview-content').hidden?'Нажмите «Обновить», чтобы попробовать снова.':'Показаны данные последней успешной загрузки.'))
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
  el('owner-login').hidden=el('overview').hidden=false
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
    if(response.status===401) {logout();toggleLogin(true);text('error','Проверьте токен и настройки сервера.');return}
    if(response.status===429) {text('error','Слишком много попыток. Повторите через минуту.');return}
    if(!response.ok) throw Error()
    const result=await response.json() as Report
    if(controller.signal.aborted) return
    render(result)
    loading?.abort()
    toggleLogin(false)
    el('owner-login').hidden=el('overview').hidden=true
    el('data').hidden=el('exit').hidden=false
    text('error','')
  } catch {
    if(!controller.signal.aborted) text('error','Обновление не удалось. '+(el('data').hidden?'Повторите вход.':'Показаны данные последней успешной загрузки.'))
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
  asset_fetch:'Запрошены ресурсы без сигнала запуска JS',rapid_group:'Запросы почти одновременно',
  tagged_wave:'Всплеск по метке публикации',timing_only:'Совпало только время и страница',new_link:'Всплеск по новой ссылке',
  claude_ua_sail:'Имя и сеть SAIL',none:'Нет идентификатора сервиса',header_only:'Только заголовок',verified_ip:'Имя и официальная сеть',
  ip_mismatch:'Сеть не совпала',no_directory:'Нет свежего списка',check_unavailable:'Сбой проверки',conflict:'Противоречие',
  signed_host:'Подписан только домен',verified_signature:'Подпись проверена',signature_seen:'Повтор подписи',
  unverified_signature:'Подпись не подтверждена',automation_ua:'Клиент автоматизации',webdriver:'WebDriver',
  metadata:'Запрос карты, правил или описания сайта',file_only:'Запрошены данные',http_only:'Нет сигнала JavaScript',
  task_activity:'Есть действие в тесте',brief_input:'Ввод или прокрутка',visible:'Вкладка видна от 5 с',js_only:'JavaScript без сигнала ввода',
  preview_ua:'Предпросмотр по заголовку',prefetch:'Предзагрузка',tool:'Заявлен WebMCP',input:'Прокрутка и ввод с паузой'
}
const names:Record<string,string>={anthropic:'Claude-Agent',claudebot:'ClaudeBot',claudesearch:'Claude-SearchBot',
  claudeuser:'Claude-User',openai:'ChatGPT · ключи',gpt:'GPTBot',search:'OAI-SearchBot',user:'ChatGPT-User',
  apple:'Applebot',commoncrawl:'CCBot',perplexity:'PerplexityBot',perplexityuser:'Perplexity-User',
  ads:'OAI-AdsBot',google:'Googlebot',bing:'Bingbot'}
const actionNames:Record<string,string>={bench_start:'Начали бенчмарк',bench_tool:'Запрос маяка',bench_score:'Получили баллы',page:'Страница',file:'Запрос файла',start:'Запуск',high_five:'Дали пять',
  practice_start:'Начали задание',practice_pass:'Решили задание',practice_miss:'Ошибка в задании',
  verified:'Код проверен',invalid:'Код не найден',invite:'Скопировали задачу'}
const pathNames:Record<string,string>={'/benchmark':'Бенчмарк','/benchmark/brief':'Справка','/developers':'API','/observatory':'Статистика','/':'Кот','/guides':'Статьи','/playground':'Тренажёр','/playground/booking':'Рейс',
  '/playground/form':'Посылка','/playground/table':'Таблица'}
for(const id of guideIds) pathNames['/guides/'+guideFiles[id].slug]=guideFiles[id].label
const linkNames={...sources,home:'Главная',catalog:'Каталог'}
const navigation:Record<string,string>={'cross-site':'Внешний переход','same-origin':'Внутри сайта','same-site':'Связанный сайт',none:'Без страницы-источника'}
const confidence={high:'Высокая',medium:'Средняя',low:'Низкая'}
const sourceParts=(e:VisitEvent)=>{
  const via=e.entryVia??e.via, ref=e.entryRef??e.ref
  const tag=via==='unmarked'?'':linkNames[via], nav=navigation[e.entryNav??'']??''
  const utm=e.entryCampaign||''
  const host=ref==='none'?'':ref==='other'?'Другой сайт':ref
  return {tag,utm,nav,host,headline:[tag,utm,host||nav].filter(Boolean).join(' · ')||'Источник не передан'}
}
const stage=(r:VisitEvent)=>r.action==='page'||r.action==='file'?pathNames[r.resource]??r.resource.split('/').pop()!:actionNames[r.action]
const trace=(r:VisitEvent)=>{
  const list=[]
  if(r.action==='page') list.push(loadLabel(r.loads))
  for(const [key,name] of Object.entries({js:'JS',visible:'Вкладка видна ≥5 с',edit:'Ввод в форму',touch:'Сенсорный экран',spaced:'Пауза ≥2,5 с',pointer:'касание / мышь',keyboard:'клавиатура',scroll:'прокрутка',
    webdriver:'WebDriver',registered:'WebMCP готов',failed:'ошибка WebMCP',invoked:'вызов WebMCP'})) {
    if(r.flags&flags[key as keyof typeof flags]) list.push(name)
  }
  if(r.first_input!==null) list.push('первая активность через '+fmt(r.first_input/1000)+' с')
  if(r.channel) list.push(r.channel==='webmcp'?'WebMCP':'Кнопка')
  return list.join(' · ')||'—'
}
let cached:Report|undefined,selected:Profile|''=''
el('all-visits').onclick=()=>{selected='';el<HTMLSelectElement>('signal-filter').value='';if(cached) renderVisits(cached)}
el('signal-filter').onchange=el('candidate-type').onchange=el('route-event').onchange=()=>{if(cached) renderVisits(cached)}
function renderVisits(data:Report) {
  cached=data
  const filter=value('via')
  const visits=journeys(data.events,data.assessments).filter(v=>!filter||(v.first.entryVia??v.first.via)===filter)
  table('signals',['Клиент','Сервис','Основание','Всего','Страницы','Файлы','Дали пять'],
    data.evidenceCounts.map(r=>[labels[r.kind],r.service||'—',evidence[r.evidence]||'—',r.n,r.pages,r.files,r.fives]))
  el('paging').hidden=data.eventCount<=500&&data.eventPage===0
  el<HTMLButtonElement>('newer').disabled=data.eventPage===0
  el<HTMLButtonElement>('older').disabled=data.eventCount<=(data.eventPage+1)*500
  text('coverage',`Визиты по первой метке — ${visits.length}. События за период — ${data.events.length} из ${data.eventCount}. ${data.eventCount>500?'Страница '+(data.eventPage+1)+' из '+Math.ceil(data.eventCount/500)+'. На границе страниц маршрут может разделиться. ':''}${data.eventPage?'Автообновление приостановлено. ':''}Один визит может включать несколько запросов.${checked('owner')?' Свои тесты включены.':''}`)
  table('directory-list',['Сервис','Справочник','Актуален до, UTC'],Object.entries(names).map(([k,name])=>{
    const row=data.directories.find(item=>item.provider===k)
    return [name,k==='openai'?'Ed25519':'IP',data.local?'Локальный режим':row?stamp(row.expires):'Проверка недоступна']
  }))
  const old=visits.filter(v=>v.rows.some(e=>e.network===null)).length
  text('reassessed',old?'По прежним данным пересчитано визитов — '+old+'. Для них новые сведения о сети и браузере отсутствуют.':'Оценки пересчитываются по событиям при каждом обновлении.')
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
  text('candidate-count','Подтверждённые — '+count('confirmed')+' · Возможные — '+count('possible')+
    ' · Автоматизация с действием — '+count('automation')+'. По выбранному входу на этой странице, независимо от категории.')
  showRoutes('candidates',candidates.filter(v=>!value('candidate-type')||v.candidate===value('candidate-type')))
  const events=chosen.flatMap(v=>v.rows)
  const total=(flag:number)=>events.filter(e=>e.flags&flag).length
  metrics('web-metrics',{'Поддержка':total(flags.supported),'Регистрация':total(flags.registered),
    'Ошибка регистрации':total(flags.failed),'Был вызов':total(flags.invoked),
    'Дали пять':events.filter(e=>e.action==='high_five'&&e.channel==='webmcp').length})
  const origins=new Map<string,{labels:string[];totals:number[]}>()
  const networks=new Map<string,{labels:string[];n:number}>()
  for(const {first,rows} of chosen) {
    const {tag,utm,nav,host}=sourceParts(first)
    const labels=[tag,utm,host,nav].map(x=>x||'—'),key=JSON.stringify(labels)
    const row=origins.get(key)??{labels,totals:[0,0,0,0,0,0]}
    row.totals[0]++
    ;['file','practice_pass','high_five','verified','bench_score'].forEach((a,i)=>{row.totals[i+1]+=rows.filter(r=>r.action===a).length})
    origins.set(key,row)
    const info=[first.network??'До обновления',first.client||'—',first.country||'—']
    const nk=JSON.stringify(info),group=networks.get(nk)??{labels:info,n:0}
    group.n++
    networks.set(nk,group)
  }
  table('origins',['Метка ссылки','Кампания','Реферер','Переход','Визиты','Файлы','Задания решены','Дали пять','Проверки кода','Баллы получены'],
    [...origins.values()].sort((a,b)=>b.totals[0]-a.totals[0]).map(r=>[...r.labels,...r.totals]))
  table('networks',['Сеть на входе','Семейство браузера','Страна сети','Визиты'],
    [...networks.values()].sort((a,b)=>b.n-a.n).map(r=>[r.labels[0]||'Нет данных',...r.labels.slice(1),r.n]))
  const event=value('route-event')
  const matches=chosen.filter(matchesSignal).filter(v=>!event||v.rows.some(e=>event==='tool'?e.flags&flags.invoked:e.action===event))
  text('route-total',`${selected?profiles[selected]:'Все категории'} · визиты — ${matches.length}. Раскройте визит для просмотра событий и оснований оценки.`)
  showRoutes('routes',matches)
}
const seconds=(ms:number)=>ms>0&&ms<50?'<0,1 с':fmt(ms/1000)+' с'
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
    badge.title='Уверенность в типе клиента — '+confidence[v.confidence].toLowerCase()
    const time=node('time',stamp(first.at)+' UTC')
    summary.append(badge,time,node('b',[services,headline].filter(Boolean).join(' · ')))
    const description=[evidence[reason],unique(rows.map(r=>r.network)),unique(rows.map(r=>r.client)),first.country,
      v.elapsed>0?'Наблюдали '+seconds(v.elapsed):'',v.firstInput!==null?'Первая активность через '+seconds(v.firstInput):'']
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
      const facts=['Уверенность в типе клиента — '+confidence[v.confidence].toLowerCase(),
        v.pages+' стр.',v.dataReads+' запросов данных',v.completion!==null?'До результата '+seconds(v.completion):'',
        v.bits&flags.webdriver?'WebDriver':'',v.bits&flags.invoked?'Вызван WebMCP':'',
        rows.some(r=>r.kind==='agent_verified'&&r.action==='high_five')?'Источник пятюни подтверждён':'']
      box.append(node('p',facts.filter(Boolean).join(' · ')))
      const entry=['Вход через '+(first.landing??first.resource),host&&nav?nav:'',
        first.entryAt<first.at?'Начало за границей выборки, время рассчитано по видимой части':'',
        first.network===null?'Исторические данные, сведения о сети и браузере не собирались':'']
      box.append(node('p',entry.filter(Boolean).join(' · ')))
      const detail=node('div','')
      detail.className='scroll'
      table(detail,['От начала','Событие','Ресурс','Метка','Сигнал сервера','Браузер и действия'],rows.map(r=>[
        '+'+seconds(r.at-first.at),actionNames[r.action]??r.action,r.resource,linkNames[r.via],
        [r.service,r.kind==='unknown'?'':labels[r.kind],evidence[r.evidence]].filter(Boolean).join(' · '),trace(r)]))
      box.append(detail)
    }
    item.ontoggle=()=>{if(item.open) fill()}
    item.append(summary,box)
    if(opened.has(item.id)) {item.open=true;fill()}
    return item
  })
  root.replaceChildren(...(list.length?list:[node('p',id==='candidates'?'Подходящих визитов в этой выборке пока нет.':'За выбранный период таких визитов нет.')]))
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
  text('link-status',valid?'':'Введите целое число от 1 до 999.')
}
for(const field of ['link-via','link-page','link-post']) el(field).oninput=publicationLink
el('link-copy').onclick=async()=>{
  const link=el<HTMLInputElement>('link-url')
  if(!link.value) return
  try {await navigator.clipboard.writeText(link.value);text('link-status','Ссылка скопирована.')}
  catch {link.select();text('link-status','Скопируйте выделенную ссылку.')}
}
publicationLink()

type Visit=ReturnType<typeof journeys>[number]
function loadLabel(mask:number|null) {
  if(mask==null)return 'Ресурсы не измерялись'
  const names=[mask&loadBits.css?'CSS':'',mask&loadBits.image?'Логотип':'',mask&loadBits.script?'Скрипт':''].filter(Boolean)
  return names.length?names.join(' + '):'Нет запросов ресурсов'
}
const changeNames={published:'Публикация',edited:'Правка',observed:'Первое наблюдение'}
const pubName=(p:Publication)=>linkNames[p.via]+(p.post?' №'+p.post:'')
const postDetail=(p:Publication)=>p.change==='observed'?'по первому запросу':p.tagged?'по метке':'только по времени'
function signalDescription(v:Visit) {
  const b=v.burst,p=v.after
  const lines=[]
  if(b) lines.push('Серия из '+b.count+' за '+b.span+' мс',...b.countries,...b.networks)
  if(p) lines.push(pubName(p),changeNames[p.change]+' +'+seconds(p.delay),postDetail(p))
  if(v.loads) lines.push(loadLabel(v.loads),v.bits&flags.js?'JS запущен':'Нет сигнала JS')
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
      series.set(JSON.stringify([b.start,row.resource,row.via,row.campaign]),[stamp(b.start),'Серия',row.resource,
        b.count,b.span+' мс',[...b.countries,...b.networks].join(' · ')||'—'])
    }
    if(p&&p.count>=3) {
      correlated++
      windows.set(JSON.stringify([p.at,p.via,p.path,p.post]),[stamp(p.at),changeNames[p.change],pubName(p)+' · '+p.path,
        p.count,'до 60 с',postDetail(p)])
    }
    for(const r of v.rows) if(r.action==='page') {
      const key=loadLabel(r.loads),stats=resources.get(key)??{n:0,js:0}
      stats.n++
      if(r.flags&flags.js) stats.js++
      else if(r.loads) unexecuted++
      resources.set(key,stats)
    }
  }
  metrics('pulse-stats',{'Серий':series.size,'Всплесков по ссылке':windows.size,'Визитов во всплесках':correlated,'Страниц с ресурсами без сигнала JS':unexecuted})
  table('pulse-table',['Начало UTC','Событие','Ссылка','Визиты','Интервал','Признаки'],
    [...series.values(),...windows.values()].sort((a,b)=>String(b[0]).localeCompare(String(a[0]))))
  table('pub-log',['Время UTC','Событие','Источник','Страница','Сопоставление'],
    posts.map(p=>[stamp(p.at),changeNames[p.change],pubName(p),p.path,postDetail(p)]))
  table('load-table',['Запросы','Страницы','Сигнал JS','Без сигнала JS'],[...resources].map(([label,r])=>[label,r.n,r.js,r.n-r.js]))
}
el('pub-save').onclick=async()=>{
  const field=el<HTMLInputElement>('pub-date')
  const at=field.value?Date.parse(field.value+'Z'):Date.now()
  if(!token||!field.validity.valid||!Number.isFinite(at)||at>Date.now()||Date.now()-at>30*86400000) {
    text('pub-status','Укажите время за последние 30 дней в UTC.');return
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
    text('pub-status','Запись сохранена за '+stamp(at)+' UTC.')
    await refresh()
  } catch {if(token)text('pub-status','Не удалось сохранить. Проверьте время UTC и авторизацию.')}
  finally {button.disabled=!value('link-url')}
}
