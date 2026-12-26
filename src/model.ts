export const HOUR = 3600000, DAY = 24 * HOUR, TTL = 30 * DAY
export const vias = ['github','prompt','owner','unmarked','playground'] as const
export const groups = ['github','search','ai','other','none'] as const
export const channels = ['ui','webmcp'] as const
export const kinds = ['unknown','crawler','fetcher','agent_hint','agent_verified'] as const
export type Kind = typeof kinds[number]
export type Via = typeof vias[number]
export type Channel = typeof channels[number]
export interface Completion {ok: true; code: string; completed_at: string; channel: Channel}
export interface Observation {start: number; end: number; windows: [number,number][]}
export interface Report {
  practice:PracticeReport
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
