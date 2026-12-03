import * as assert from 'remix/assert'
import { html } from 'remix/html-template'
import { describe, it } from 'remix/test'

import { fakeControlsPage } from './fake-controls.server.ts'

describe('fakeControlsPage', () => {
  it('draws the body on the sheet, with the app in the title and the title block', async () => {
    let response = fakeControlsPage('Účty', html`<section><h2>Mail service</h2></section>`)
    let text = await response.text()

    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8')
    assert.match(text, /<title>Účty · fake app controls<\/title>/)
    assert.match(text, /<div class="sheet">\s*<section><h2>Mail service<\/h2><\/section>/)
    assert.match(text, /<dt>Project<\/dt>\s*<dd>Účty<\/dd>/)
  })

  it('escapes the app name', async () => {
    let text = await fakeControlsPage('<b>', html``).text()
    assert.match(text, /<title>&lt;b&gt; · fake app controls<\/title>/)
    assert.match(text, /<dt>Project<\/dt>\s*<dd>&lt;b&gt;<\/dd>/)
    assert.ok(!text.includes('<b>'))
  })
})
