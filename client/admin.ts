import { vias,sourceLabel,HOUR, type Kind, type Report, type Via } from '../src/model'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const value=(id:string)=>el<HTMLSelectElement>(id).value
const checked=(id:string)=>el<HTMLInputElement>(id).checked
const text=(id:string,s:string)=>{el(id).textContent=s}
const stamp=(time:number)=>new Date(time).toISOString().slice(0,19).replace('T',' ')
const fmt=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})
const rate=(n:number,d:number)=>d?fmt(100*n/d)+'%':'—'
const sources=Object.fromEntries(vias.map(t=>[t,sourceLabel(t)])) as Record<Via,string>
const labels:Record<Kind,string>={unknown:'Неизвестный',agent_hint:'Возможный агент',agent_verified:'Подтверждён',crawler:'Поисковый робот',fetcher:'Загрузчик'}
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
function table(id:string,columns:string[],rows:(string|number)[][]) {
  if(!rows.length) {el(id).replaceChildren(node('p','За выбранный период записей нет.'));return}
  const t=document.createElement('table')
  const h=t.createTHead().insertRow()
  for(const col of columns) h.append(node('th',col))
  const body=t.createTBody()
  for(const row of rows) {
    const tr=body.insertRow()
    for(const cell of row) tr.append(node('td',cell))
  }
  el(id).replaceChildren(t)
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
  target.append(node('p',(data.directory?'Claude · UA + SAIL до '+stamp(data.directory)+' UTC.':'Проверка источника недоступна.')+' ChatGPT · только признак по заголовку.'))
  text('period',stamp(from)+' — '+stamp(at)+' UTC · по времени начала теста')
  metrics('funnel',{'Запущено':f.started,'Дали пять':f.completed,'Код проверили':f.verified,'В действие':rate(f.completed,f.started),'В проверку':rate(f.verified,f.completed)})
  metrics('invites',{'Скопировали':i.sent,'Открыли':i.opened,'Дали пять':i.completed,'Код проверили':i.verified})
  const sum=(c:string)=>breakdown.reduce((n,r)=>n+(r.channel===c?r.n:0),0)
  text('breakdown',`Кнопка · ${sum('ui')}    WebMCP · ${sum('webmcp')}    Последние 50 действий. Фильтры клиента и способа применяются только здесь.`)
  const evidence:Record<string,string>={claude_ua_sail:'UA + SAIL',none:'—',header_only:'Заголовок'}
  table('feed',['Время UTC','Вход / переход','Клиент','Основание','Способ','Секунд','Код','Проверка'],feed.map(r=>[
    stamp(r.completed_at),sources[r.via]+' / '+r.referrer_group,
    (r.provider==='anthropic'?'Claude · ':r.provider==='openai'?'ChatGPT · ':'')+labels[r.action_class],
    evidence[r.evidence]??'—',buttons[r.channel],fmt((r.completed_at-r.started_at)/1000),'…'+r.suffix,
    r.first_verified_at?stamp(r.first_verified_at)+' UTC':'Нет'
  ]))
  table('split',['Вход','Клиент','Способ','Действий'],breakdown.map(r=>[sources[r.via],labels[r.action_class],buttons[r.channel],r.n]))
  const {groups,traffic}=data.practice
  const mission={form:'Посылка',table:'Таблица',booking:'Рейс'}
  const entries={...sources,home:'Главная',catalog:'Каталог'}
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
let token='',current:AbortController|undefined
function logout() {
  current?.abort()
  token=''
  el('data').hidden=el('exit').hidden=true
  el('login').hidden=false
  text('error','')
  for(const id of ['time','target','period','funnel','invites','breakdown','feed','split','page-total','visits','hours','lab-metrics','lab-groups','lab-traffic','guide-outcomes','guide-traffic']) el(id).replaceChildren()
  el('token').focus()
}
async function refresh() {
  if(!token) return
  current?.abort()
  const controller=current=new AbortController()
  const params=new URLSearchParams({days:value('days'),via:value('via'),kind:value('kind'),channel:value('channel'),owner:checked('owner')?'1':'0'})
  try {
    const response=await fetch('/api/admin/summary?'+params,{headers:{Authorization:'Bearer '+token},signal:controller.signal})
    if(response.status===401) {logout();text('error','Проверьте токен и настройки сервера.');return}
    if(response.status===429) {text('error','Слишком много попыток. Повторите через минуту.');return}
    if(!response.ok) throw Error()
    const result=await response.json() as Report
    if(controller.signal.aborted) return
    render(result)
    el('login').hidden=true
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
el('exit').onclick=logout
el('reload').onclick=refresh
for(const id of ['days','via','kind','channel','owner']) el(id).onchange=refresh
function poll() {if(token&&!current&&checked('auto')&&!document.hidden&&!el('data').hidden) void refresh()}
document.addEventListener('visibilitychange',poll)
addEventListener('pagehide',logout)
setInterval(poll,15000)
