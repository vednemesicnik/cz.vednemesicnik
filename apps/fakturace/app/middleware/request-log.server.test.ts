import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

/** The line of each path, requested in turn. */
async function linesOf(paths: readonly string[]): Promise<string[]> {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests({ colors: false, log: (line) => lines.push(line) }),
      () => new Response('ok'),
    ],
  })
  for (let path of paths) await router.fetch(`http://localhost${path}`)
  return lines
}

describe('logRequests', () => {
  it('leaves out every search, the business register, the sign-in and the account’s return', async () => {
    let paths = [
      '/invoices/issued?q=tajne',
      '/invoices/issued/mark-paid?selected=i1&q=tajne',
      '/invoices/issued/i1/issue?from=list&q=tajne',
      '/invoices/issued/i1/payments/p1/edit?from=list&q=tajne',
      '/customers?q=tajne',
      '/registry?q=tajne',
      '/customers/c1/recurrence/new/pick?q=tajne',
      '/sign-in/google/callback?code=tajne&state=tajne',
      '/settings/account/callback?code=tajne&state=tajne',
      '/sign-in/google?redirectTo=%2Ftajne',
      '/sign-in?redirectTo=%2Ftajne',
    ]
    let lines = await linesOf(paths)

    assert.equal(lines.length, paths.length)
    assert.equal(lines.join('\n').includes('tajne'), false, lines.join('\n'))
  })

  it('keeps the query of a page that names nobody', async () => {
    assert.match((await linesOf(['/settings?section=account']))[0]!, /section=account/)
  })
})
