export const HOUR = 3600000, DAY = 24 * HOUR, TTL = 30 * DAY
export const guideFiles={
  guide_fares:{slug:'first-match-vs-cheapest-flight',file:'flight-options.csv',label:'Выбор рейса'},
  guide_csv:{slug:'csv-commas-quotes-newlines',file:'quoted-fields.csv',label:'Чтение CSV'},
  guide_updates:{slug:'latest-record-per-id',file:'parcel-events.json',label:'Обновления строк'},
  guide_retry:{slug:'form-submission-timeout',file:'submission-log.json',label:'Повторная отправка'}
} as const
export type GuideId=keyof typeof guideFiles
export const guideIds=Object.keys(guideFiles) as GuideId[]
export type RepoGuideId=`github_${'fares'|'csv'|'updates'|'retry'}`
export const repoTag=(id:GuideId)=>id.replace(/^guide_/,'github_') as RepoGuideId
export const guideTags=['guides','github_guides',...guideIds,...guideIds.map(repoTag)] as const
export const isGuideTag=(via:string)=>guideTags.some(t=>t===via)
export const publications={
  webmcp:'WebMCP · заявка №138',github_bench:'GitHub · протокол теста',github_prompt:'GitHub · задание из README',
  github_llms:'GitHub · llms.txt',llms:'Сайт · llms.txt',api_index:'API · список заданий',
  hn:'Hacker News',reddit:'Reddit',linkedin:'LinkedIn',telegram:'Telegram',discord:'Discord',research:'Публикация исследования'
} as const
export const publicationTags=Object.keys(publications) as (keyof typeof publications)[]
export const vias = ['github','prompt','owner','unmarked','playground','benchmark','community','catalogue','release',...publicationTags,...guideTags] as const
export const groups = ['github','search','ai','other','none'] as const
export const channels = ['ui','webmcp'] as const
export const kinds = ['unknown','human_likely','automation_likely','crawler','fetcher','agent_hint','agent_verified'] as const
export type Kind = typeof kinds[number]
export type Via = typeof vias[number]
export type Channel = typeof channels[number]
export interface Completion {ok: true; code: string; completed_at: string; channel: Channel}
export interface Observation {start: number; end: number; windows: [number,number][]}
export const loadBits={css:1,image:2,script:4} as const
export const publishChannels=['community','webmcp','catalogue','github','release','hn','reddit','linkedin','telegram','discord','research'] as const
export const publishPaths=['/benchmark','/','/playground','/developers','/guides'] as const
export type Publication={at:number;via:Entry;path:string;post:number;change:'published'|'edited'|'observed';tagged:number}
export const flags={js:1,pointer:2,keyboard:4,scroll:8,webdriver:16,supported:32,registered:64,failed:128,invoked:256,spaced:512,edit:1024,visible:2048,touch:4096} as const
export type VisitEvent={
  loads:number|null;firstSeen?:number|null
  network:string|null;client:string|null;navigation:string|null;campaign:string|null
  entryVia:Entry;entryRef:string;entryNav:string|null;entryCampaign:string|null;entryAt:number;landing:string
  visit:number;at:number;via:Entry;ref:string;country:string;resource:string;action:string;kind:Kind
  provider:string;service:string;evidence:string;channel:string;flags:number;first_input:number|null;span:number
}
export interface Overview {
  at:number;days:number;visits:number;events:number;agents:number;possible:number
  crawlers:number;fetchers:number;humans:number;automation:number;unknown:number
  starts:number;fives:number;checked:number;confirmed:number;solved:number;scored:number
}
export interface Report {
  directories:{provider:string;expires:number}[]
  events:VisitEvent[]
  assessments:Record<number,import('./journeys').Assessment>
  publications:Publication[]
  eventPage:number
  eventCount:number
  evidenceCounts:{kind:Kind;service:string;evidence:string;n:number;pages:number;files:number;fives:number}[]
  benchmark:{via:Entry;mask:number|null;n:number}[]
  practice:PracticeReport
  articleLinks:{via:Via;requests:number;started:number;finished:number;verified:number;agents:number}[]
  local: boolean; at: number; from: number; hour: number; directory: number|null
  observation: Observation|null; excluded: number; invalid: boolean
  goal: {via: Via; n: number}[]
  funnel: {started: number; completed: number; verified: number}
  invites: {sent: number; opened: number; completed: number; verified: number}
  pages: {hour_utc: number; request_class: Kind; n: number; last_seen_at: number}[]
  breakdown: {via: Via; action_class: Kind; channel: Channel; n: number}[]
  feed: {via: Via; referrer_group: string; completed_at: number; started_at: number; action_class: Kind
    channel: Channel; provider: string; evidence: string; suffix: string; first_verified_at: number|null}[]
}
export function normalizeCode(raw: string) {
  const clean = raw.replace(/[\s._:\-–—/]+/g,'').toUpperCase()
  if (!/^(?:PAW|LAB)[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(clean)) return null
  return [clean.slice(0,3),clean.slice(3,7),clean.slice(7,11),clean.slice(11)].join('-')
}

export const tasks=['form','table','booking'] as const
export type Task=typeof tasks[number]
export const entries=[...vias,'home','catalog'] as const
export type Entry=typeof entries[number]
export const taskNames:Record<Task,string>={form:'Parcel dispatch',table:'Cargo manifest',booking:'Flight booking'}
export interface PracticeReceipt {
  task:Task; edition:string; completed_at:string; code:string; mistakes:number
}
export interface PracticeReport {
  groups:{task:Task;via:Entry;started:number;finished:number;verified:number;first_try:number;agent:number;hints:number}[]
  traffic:{resource:string;request_class:Kind;n:number}[]
}

export function sourceLabel(via:Via) {
  const names:Partial<Record<Via,string>>={github:'GitHub · README',prompt:'Промпт',unmarked:'Без метки',
    benchmark:'Бенчмарк',community:'Browser Use · обсуждение',catalogue:'LeanMCP · каталог WebMCP',...publications,release:'Релиз GitHub',
    owner:'Владелец',playground:'Тренажёр',guides:'Сайт · Статьи',github_guides:'GitHub · Статьи'}
  const id=guideIds.find(key=>via===key||via===repoTag(key))
  if(id) return (via===id?'Сайт · ':'GitHub · ')+guideFiles[id].label
  return names[via]??via
}
