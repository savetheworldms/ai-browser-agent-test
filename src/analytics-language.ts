import {guideFiles,guideIds,repoTag,sourceLabel as russianSource,type GuideId,type Via} from './model'
import type {Profile} from './journeys'

export type Language='en'|'ru'
export const translator=(lang:Language)=>(en:string,ru:string)=>lang==='ru'?ru:en

export const englishProfiles:Record<Profile,string>={
  agent_verified:'Verified agent',agent_hint:'Possible agent',automation_likely:'Automation',
  crawler_verified:'Verified crawler',crawler:'Possible crawler',fetcher:'Fetcher',preview:'Preview / prefetch',
  human_likely:'Likely human',interactive:'Interaction',passive:'Browser without input',discovery:'Discovery file',
  burst:'Simultaneous HTTP requests',post_wave:'HTTP spike after a post',assets:'Assets without a JS signal',
  http:'HTTP only',conflict:'Conflicting signals'
}
const guides:Record<GuideId,string>={
  guide_fares:'Flight selection',guide_csv:'Reading CSV',guide_updates:'Row updates',guide_retry:'Retrying a submission'
}
export const guideTitle=(id:GuideId,lang:Language)=>lang==='ru'?guideFiles[id].label:guides[id]
const sources:Partial<Record<Via,string>>={
  prompt:'Prompt',unmarked:'Untagged',benchmark:'Benchmark',community:'Browser Use · discussion',
  catalogue:'LeanMCP · WebMCP directory',release:'GitHub release',owner:'Owner',playground:'Playground',
  guides:'Site · Guides',github_guides:'GitHub · Guides',webmcp:'WebMCP · submission #138',
  github_bench:'GitHub · test protocol',github_prompt:'GitHub · README prompt',llms:'Site · llms.txt',
  api_index:'API · task list',research:'Research post'
}
export function sourceLabel(via:Via,lang:Language) {
  if(lang==='ru')return russianSource(via)
  const id=guideIds.find(key=>via===key||via===repoTag(key))
  if(id)return (via===id?'Site · ':'GitHub · ')+guides[id]
  return sources[via]??russianSource(via)
}

// Stored labels also participate in visit grouping. Translate only for display.
const networks:Record<string,string>={
  'Хостинг / ЦОД':'Hosting / data center','Мобильный оператор':'Mobile carrier',
  'Провайдер связи':'Internet provider','Другая сеть':'Other network'
}
export const networkLabel=(name:string,lang:Language)=>lang==='ru'?name:networks[name]??name
