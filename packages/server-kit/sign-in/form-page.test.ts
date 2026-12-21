import { get, post, route } from 'remix/routes'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { appPages, formPagePath } from './form-page.ts'

const ORIGIN = 'https://app.vednemesicnik.test'

const PAGES = appPages(
  route({
    home: get('/'),
    issues: {
      show: get('/issues/:name'),
      finish: post('/issues/:name/finish'),
    },
    settings: {
      index: get('/settings'),
      addAccess: post('/settings/access'),
    },
    requests: {
      decline: get('/requests/:id/decline'),
      sendDecline: post('/requests/:id/decline/send'),
    },
  }),
)

function sentFrom(referer: string | null): Request {
  let headers = referer === null ? undefined : { Referer: referer }
  return new Request(`${ORIGIN}/requests/12/decline`, { headers, method: 'POST' })
}

describe('appPages', () => {
  it('counts what a GET reaches and nothing a form posts to alone', () => {
    assert.equal(PAGES('/settings'), true)
    assert.equal(PAGES('/issues/7'), true)
    assert.equal(PAGES('/settings/access'), false)
    assert.equal(PAGES('/issues/7/finish'), false)
  })
})

describe('formPagePath', () => {
  it('gives the app’s own page the form was on, with its query', () => {
    assert.equal(
      formPagePath(sentFrom(`${ORIGIN}/issues/7?tab=art`), ORIGIN, PAGES),
      '/issues/7?tab=art',
    )
    assert.equal(
      formPagePath(sentFrom(`${ORIGIN}/requests/12/decline`), ORIGIN, PAGES),
      '/requests/12/decline',
    )
  })

  it('gives the nearest page above an action a refused form was drawn at, without its query', () => {
    assert.equal(formPagePath(sentFrom(`${ORIGIN}/settings/access`), ORIGIN, PAGES), '/settings')
    assert.equal(
      formPagePath(sentFrom(`${ORIGIN}/issues/7/finish?step=2`), ORIGIN, PAGES),
      '/issues/7',
    )
    assert.equal(
      formPagePath(sentFrom(`${ORIGIN}/requests/12/decline/send`), ORIGIN, PAGES),
      '/requests/12/decline',
    )
  })

  it('gives nothing the browser did not say or that is not the app’s', () => {
    assert.equal(formPagePath(sentFrom(null), ORIGIN, PAGES), null)
    assert.equal(formPagePath(sentFrom('not a url'), ORIGIN, PAGES), null)
    assert.equal(formPagePath(sentFrom(`${ORIGIN}//external.test/settings`), ORIGIN, PAGES), null)
    assert.equal(formPagePath(sentFrom('https://external.test/settings'), ORIGIN, PAGES), null)
    assert.equal(
      formPagePath(sentFrom('http://app.vednemesicnik.test/issues/7'), ORIGIN, PAGES),
      null,
    )
  })
})
