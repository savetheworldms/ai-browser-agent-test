import {defineConfig} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {existsSync} from 'node:fs'

const store='.wrangler-test/'+randomUUID()
const token=process.env.AHF_TEST_TOKEN??=randomUUID()
const baseURL='http://127.0.0.1:8791'
export default defineConfig({
  testDir:'tests',testMatch:'*.spec.ts',workers:1,reporter:'list',
  use:{baseURL,channel:existsSync('/Applications/Google Chrome.app')?'chrome':undefined,trace:'off'},
  webServer:{
    command:`wrangler d1 migrations apply DB --local --persist-to ${store} && wrangler dev --local --ip 127.0.0.1 --port 8791 --inspector-port 9291 --persist-to ${store} --var ADMIN_TOKEN:${token} --test-scheduled`,
    env:{WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'},
    url:baseURL+'/admin',timeout:60000,reuseExistingServer:false
  }
})
