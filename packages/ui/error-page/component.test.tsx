import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import type { DocumentAssets } from '../document/component.tsx'
import { NBSP } from '../public/typography.ts'
import { ErrorPage, type ErrorPageStatus, type WayOn } from './component.tsx'

const ASSETS: DocumentAssets = {
  scriptEntry: { href: '/assets/entry.js', importMap: { imports: {} }, preloads: [] },
  stylesheetHref: '/assets/styles.css',
}
const OVERVIEW: WayOn = { link: { href: '/', label: 'Na přehled' } }

type Asked = { isWrite?: boolean; path?: string; refusal?: string; wayOn?: WayOn }

function drawn(status: ErrorPageStatus, asked: Asked = {}): Promise<string> {
  let { isWrite = false, path = '/links/1', refusal, wayOn = OVERVIEW } = asked
  let url = new URL(path, 'https://portal.vednemesicnik.test')
  return renderToString(
    <ErrorPage
      appName="Portál"
      assets={ASSETS}
      failure={{ isWrite, refusal, status, url }}
      wayOn={wayOn}
    />,
  )
}

/** Each button as its address, its look and its label, in order. */
function buttonsOf(html: string): string[] {
  return [...html.matchAll(/<a ([^>]*data-variant="[^>]*)>([^<]*)<\/a>/g)].map(
    ([, attributes = '', label]) => {
      let read = (name: string) =>
        new RegExp(`(?:^| )${name}(?:="([^"]*)")?(?: |$)`).exec(attributes)?.[1] ?? ''
      return `${label} (${read('data-variant')}) → ${read('href')}`
    },
  )
}

const titleOf = (html: string) => /<h1[^>]*>([^<]*)<\/h1>/.exec(html)?.[1]?.replaceAll(NBSP, ' ')

describe('ErrorPage', () => {
  it('says that a page was not found, for an address and for one only a form is sent to', async () => {
    for (let status of [404, 405] as const) {
      let html = await drawn(status)
      assert.equal(titleOf(html), 'Stránka nenalezena')
      assert.match(html, /<title>Stránka nenalezena · Portál<\/title>/)
      assert.match(html, />Portál<\/p><h1/)
      assert.match(html, /Zkontrolujte adresu/)
      assert.deepEqual(buttonsOf(html), ['Na přehled (solid) → /'])
    }
  })

  it('says only that the person has no access', async () => {
    let html = await drawn(403)
    assert.equal(titleOf(html), 'Sem nemáte přístup')
    assert.doesNotMatch(html, /data-solo-card-text/)
    assert.deepEqual(buttonsOf(html), ['Na přehled (solid) → /'])
  })

  it('offers the same address again after an error, before the way on', async () => {
    let html = await drawn(500)
    assert.equal(titleOf(html), 'Stránku se nepodařilo načíst')
    assert.deepEqual(buttonsOf(html), ['Zkusit znovu (solid) → ', 'Na přehled (outline) → /'])
  })

  it('leaves out a way on to the very address that failed', async () => {
    assert.deepEqual(buttonsOf(await drawn(500, { path: '/?retry=1' })), [
      'Zkusit znovu (solid) → ',
    ])
  })

  it('says that a refused form changed nothing', async () => {
    for (let status of [403, 404, 405] as const) {
      let html = await drawn(status, { isWrite: true })
      assert.equal(titleOf(html), 'Akce se neprovedla')
      assert.deepEqual(buttonsOf(html), ['Na přehled (outline) → /'])
    }
  })

  it("says a refused rule's own sentence first, and never to reload the form", async () => {
    let refusal = 'Fakturu nejde stornovat. Je už zaplacená.'
    let html = await drawn(422, { isWrite: true, refusal })
    assert.equal(titleOf(html), 'Akce se neprovedla')
    let texts = [...html.matchAll(/<p data-solo-card-text=""[^>]*>([^<]*)</g)].map(
      ([, text = '']) => text.replaceAll(NBSP, ' '),
    )
    assert.equal(texts.length, 2)
    assert.equal(texts[0], refusal)
    assert.match(texts[1] ?? '', /^V prohlížeči se vraťte o krok zpět\./)
    assert.doesNotMatch(html, /obnovte/)
    assert.deepEqual(buttonsOf(html), ['Na přehled (outline) → /'])
  })

  it('says of a refusal without a sentence what it says of every refused form', async () => {
    let html = await drawn(422, { isWrite: true })
    assert.equal(html.match(/data-solo-card-text/g)?.length, 1)
    assert.match(html, /obnovte/)
  })

  it('does not claim to know whether a form that failed was saved', async () => {
    let html = await drawn(500, { isWrite: true })
    assert.equal(titleOf(html), 'Výsledek akce není jistý')
    assert.match(html, /jestli se změna projevila/)
    assert.deepEqual(buttonsOf(html), ['Na přehled (outline) → /'])
  })

  it('keeps the person on the page of a form that is safe to send again', async () => {
    let html = await drawn(500, { isWrite: true, wayOn: { ...OVERVIEW, isResendable: true } })
    assert.match(html, /Stránku neobnovujte\./)
    assert.deepEqual(buttonsOf(html), [])
  })

  it('says the step in the card where there is no way on', async () => {
    let wayOn: WayOn = { step: 'Otevřete znovu odkaz.' }
    assert.match(await drawn(404, { wayOn }), />Otevřete znovu odkaz\.</)
    assert.match(await drawn(403, { wayOn }), />Otevřete znovu odkaz\.</)
    assert.doesNotMatch(await drawn(500, { wayOn }), /Otevřete znovu/)
    assert.doesNotMatch(await drawn(403, { isWrite: true, wayOn }), /Otevřete znovu/)
    assert.deepEqual(buttonsOf(await drawn(404, { wayOn })), [])
  })

  it('stands the note for a reader without an account under a page not found alone', async () => {
    let wayOn: WayOn = { ...OVERVIEW, note: 'Nemáte účet?' }
    assert.match(await drawn(404, { wayOn }), /data-solo-card-note[^>]*>Nemáte účet\?</)
    assert.doesNotMatch(await drawn(403, { wayOn }), /Nemáte účet/)
    assert.doesNotMatch(await drawn(500, { wayOn }), /Nemáte účet/)
    assert.doesNotMatch(await drawn(404, { isWrite: true, wayOn }), /Nemáte účet/)
  })

  it('loads a whole new page by every link', async () => {
    let html = await drawn(500)
    assert.equal(html.match(/<a /g)?.length, html.match(/<a [^>]*data-rmx-document/g)?.length)
  })
})
