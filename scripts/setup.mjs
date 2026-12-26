import { existsSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
if (!existsSync('.dev.vars')) {
  writeFileSync('.dev.vars', 'ADMIN_TOKEN=' + randomBytes(32).toString('hex') + '\n', {mode:0o600,flag:'wx'})
  console.log('Local admin token created in .dev.vars')
}
