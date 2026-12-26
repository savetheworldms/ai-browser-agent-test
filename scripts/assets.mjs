import { build } from 'esbuild'
import { copyFileSync } from 'node:fs'
await build({entryPoints:['client/app.ts','client/admin.ts','client/play.ts','client/guides.ts','client/visit.ts','client/bench.ts'],outdir:'public/assets',bundle:true,minify:true,target:'es2022'})
for (const font of ['nunito','dm-sans']) {
  const pkg = 'node_modules/@fontsource-variable/'+font
  copyFileSync(pkg+'/files/'+font+'-latin-wght-normal.woff2','public/assets/'+font+'.woff2')
  copyFileSync(pkg+'/LICENSE','public/assets/'+font+'-LICENSE.txt')
}
