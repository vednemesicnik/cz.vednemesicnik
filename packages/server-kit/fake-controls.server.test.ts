import { html } from 'remix/html-template'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { fakeControlsPage, sentChoice } from './fake-controls.server.ts'

describe('fakeControlsPage', () => {
  it('draws the body on the sheet, with the app in the title and the title block', async () => {
    let response = fakeControlsPage('Žádosti', html`<section><h2>Mail service</h2></section>`)
    let text = await response.text()

    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8')
    assert.match(text, /<title>Žádosti · fake app controls<\/title>/)
    assert.match(text, /<div class="sheet">\s*<section><h2>Mail service<\/h2><\/section>/)
    assert.match(text, /<dt>Project<\/dt>\s*<dd>Žádosti<\/dd>/)
  })

  it('escapes the app name', async () => {
    let text = await fakeControlsPage('<b>', html``).text()
    assert.match(text, /<title>&lt;b&gt; · fake app controls<\/title>/)
    assert.match(text, /<dt>Project<\/dt>\s*<dd>&lt;b&gt;<\/dd>/)
    assert.ok(!text.includes('<b>'))
  })
})

describe('sentChoice', () => {
  const CHOICES = [{ key: 'answers' }, { key: 'unavailable' }] as const

  function sending(mode: string): Request {
    return new Request('http://127.0.0.1/_fake/membership', {
      body: new URLSearchParams({ mode }),
      method: 'POST',
    })
  }

  it('answers the key a control sent', async () => {
    assert.equal(await sentChoice(sending('unavailable'), 'mode', CHOICES), 'unavailable')
  })

  it('takes no key the control does not offer', async () => {
    assert.equal(await sentChoice(sending('anything'), 'mode', CHOICES), null)
    assert.equal(await sentChoice(sending('answers'), 'as', CHOICES), null)
  })
})
