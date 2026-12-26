// Fixed labels only. No raw headers, network names, IPs or arbitrary campaign strings.
const networks:[RegExp,string][]=[
  [/\bopenai\b/i,'OpenAI'],[/\banthropic\b/i,'Anthropic'],[/\bperplexity ai\b/i,'Perplexity'],
  [/\b(amazon|amazonaws|aws)\b/i,'Amazon / AWS'],[/\bgoogle cloud\b/i,'Google Cloud'],
  [/\bgoogle\b/i,'Google'],[/\b(microsoft|azure)\b/i,'Microsoft / Azure'],
  [/\b(cloudflare)\b/i,'Cloudflare'],[/\b(hetzner|ovh|ovhcloud|digitalocean|linode|vultr|choopa|contabo|scaleway|oracle cloud|yandex cloud|akamai)\b/i,'Хостинг / ЦОД'],
  [/\b(mobile|wireless|cellular|mobility|mobilfunk|megafon|tele2|t-mobile)\b/i,'Мобильный оператор'],
  [/\b(broadband|cable|comcast|rostelecom|internet service provider|telecom|vodafone|fios|verizon|telefonica|orange|beeline|at&t|spectrum)\b/i,'Провайдер связи']
]
export function networkName(org?:string) {
  if(!org) return ''
  return networks.find(([pattern])=>pattern.test(org))?.[1]??'Другая сеть'
}
function family(ua:string) {
  if(/HeadlessChrome\//i.test(ua)) return 'Headless Chrome'
  if(/Edg(?:e|A|iOS)?\//i.test(ua)) return 'Edge'
  if(/Firefox\/|FxiOS\//i.test(ua)) return 'Firefox'
  if(/Chrome\/|Chromium\/|CriOS\//i.test(ua)) return 'Chromium'
  if(/Safari\//i.test(ua)&&/Version\//i.test(ua)) return 'Safari'
  return ''
}
const campaignNames:Record<string,string>={
  'chatgpt.com':'ChatGPT',chatgpt:'ChatGPT','openai.com':'OpenAI',claude:'Claude','claude.ai':'Claude',
  perplexity:'Perplexity','perplexity.ai':'Perplexity',gemini:'Gemini',google:'Google',bing:'Bing',
  github:'GitHub','github.com':'GitHub',reddit:'Reddit',linkedin:'LinkedIn',telegram:'Telegram',
  'browser-use':'Browser Use',webmcp:'WebMCP',hackernews:'Hacker News',twitter:'X',x:'X'
}
export function context(req:Request,trusted:boolean) {
  const h=req.headers,site=h.get('Sec-Fetch-Site')??''
  const navigation=['same-origin','same-site','cross-site','none'].includes(site)?site:''
  const query=req.method==='GET'?new URL(req.url).searchParams:null
  const utm=query?.get('utm_source')?.toLowerCase()??''
  const post=query?.get('post')??''
  const campaign=[Object.hasOwn(campaignNames,utm)?'UTM · '+campaignNames[utm]:'',
    /^[1-9]\d{0,2}$/.test(post)?'Публикация №'+post:''].filter(Boolean).join(' · ')
  return {network:trusted?networkName(req.cf?.asOrganization as string|undefined):'',
    client:family(h.get('User-Agent')??''),navigation:req.method==='GET'?navigation:'',
    campaign}
}
