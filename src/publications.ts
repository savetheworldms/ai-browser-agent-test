import {publishChannels,publishPaths,TTL} from './model'
import {bad,json,keys,pick} from './http'

export async function registerPublication(db:D1Database,body:Record<string,unknown>,now:number) {
  keys(body,'via','path','post','at','change','tagged')
  const via=pick(body.via,publishChannels),path=pick(body.path,publishPaths)
  const change=pick(body.change,['published','edited'] as const)
  const {post,at,tagged}=body
  if(typeof at!=='number'||!Number.isSafeInteger(at)||at<now-TTL||at>now||
    typeof post!=='number'||!Number.isInteger(post)||post<0||post>999||
    typeof tagged!=='boolean'||(!tagged&&post!==0)) bad()
  await db.prepare(`INSERT INTO publications(at,via,path,post,change,tagged) VALUES(?,?,?,?,?,?)
    ON CONFLICT(at,via,path,post) DO UPDATE SET change=excluded.change,tagged=excluded.tagged`)
    .bind(at,via,path,post,change,tagged?1:0).run()
  return json({ok:true})
}
