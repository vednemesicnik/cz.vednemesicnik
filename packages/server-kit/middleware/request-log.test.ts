import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { type LogRedaction, logRequests, withoutQueryOf, withPath } from './request-log.ts'

const CODE = '4/0AfakeAuthorisationCode'

function loggedRouter(redaction: LogRedaction = withoutQueryOf(['/sign-in/google/callback'])) {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests(redaction, { colors: false, log: (line) => lines.push(line) }),
      () => new Response('ok'),
    ],
  })
  return { lines, router }
}

describe('logRequests', () => {
  it('leaves the query of a listed path out of the line', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/sign-in/google/callback?code=${CODE}&state=s`)
    assert.match(lines[0]!, / GET \/sign-in\/google\/callback 200 /)
    assert.equal(lines[0]!.includes(CODE), false)
  })

  it('leaves it out of a percent-encoded path, which the router reads as the same one', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/sign-in/google/%63allback?code=${CODE}`)
    assert.match(lines[0]!, / GET \/sign-in\/google\/%63allback 200 /)
    assert.equal(lines[0]!.includes(CODE), false)
  })

  it('leaves it out of every path of a pattern, and of no longer or shorter one', async () => {
    let { lines, router } = loggedRouter(withoutQueryOf(['/customers/:id/pick']))
    await router.fetch('http://localhost/customers/one/pick?q=tajne')
    await router.fetch('http://localhost/customers/one/pick/more?q=kept')
    await router.fetch('http://localhost/customers/one?q=kept')
    assert.match(lines[0]!, / GET \/customers\/one\/pick 200 /)
    assert.equal(lines.filter((line) => line.includes('?q=kept')).length, 2)
  })

  it('logs any other request as it is', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/sign-in?error=oauth')
    assert.match(lines[0]!, / GET \/sign-in\?error=oauth 200 /)
  })
})

describe('withPath', () => {
  let withoutSecret = withPath((pathname) => pathname.replace('/secret', '/…'))

  it('writes the path as it was rewritten, with the query', async () => {
    let { lines, router } = loggedRouter(withoutSecret)
    await router.fetch('http://localhost/secret/page?from=mail')
    assert.match(lines[0]!, / GET \/…\/page\?from=mail 200 /)
  })

  it('never puts the path back, whatever characters it holds', async () => {
    let { lines, router } = loggedRouter(withoutSecret)
    await router.fetch('http://localhost/secret/$&')
    assert.ok(lines[0]!.includes(' GET /…/$& 200 '))
  })

  it('logs a path it does not change as it is', async () => {
    let { lines, router } = loggedRouter(withoutSecret)
    await router.fetch('http://localhost/page?from=mail')
    assert.match(lines[0]!, / GET \/page\?from=mail 200 /)
  })
})
