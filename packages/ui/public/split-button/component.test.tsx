import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SplitButton } from './component.tsx'

const VARIANTS = [
  { label: 'Vystavit a odeslat', value: 'send' },
  { label: 'Vystavit a stáhnout PDF', value: 'download' },
  { isSeparator: true as const },
  { label: 'Jen vystavit', note: '— zůstane K odeslání', value: 'issue' },
]

describe('SplitButton', () => {
  it('sends the act from the left half and opens the variants from the right', async () => {
    let html = await renderToString(
      <SplitButton
        form="invoice"
        intent={{ name: 'intent', value: 'issue' }}
        menuLabel="Jiný způsob vystavení"
        name="after"
        variants={VARIANTS}
      />,
    )
    assert.match(
      html,
      /<button (?=[^>]*data-variant="solid")(?=[^>]*form="invoice")(?=[^>]*name="intent")(?=[^>]*type="submit")(?=[^>]*value="issue")/,
    )
    assert.match(html, /<details data-split-menu=""/)
    assert.doesNotMatch(html, /<details[^>]* open/)
    assert.match(html, /<summary aria-label="Jiný způsob vystavení"[^>]*data-variant="solid"/)
  })

  it('makes each variant a radio of the form, the first one chosen', async () => {
    let html = await renderToString(
      <SplitButton form="invoice" menuLabel="Jiný způsob" name="after" variants={VARIANTS} />,
    )
    assert.match(html, /<fieldset aria-label="Jiný způsob"/)
    let radios = html.match(/<input [^>]*type="radio"[^>]*>/g) ?? []
    assert.equal(radios.length, 3)
    assert.deepEqual(
      radios.map((radio) => / checked/.test(radio)),
      [true, false, false],
    )
    for (let radio of radios) assert.match(radio, /(?=.*form="invoice")(?=.*name="after")/)
    assert.equal((html.match(/<hr /g) ?? []).length, 1)
    assert.match(html, /Jen vystavit<span class="rmxc-[^"]+"> — zůstane K odeslání<\/span>/)
  })

  it('says the chosen variant in the left half by its style, so with no script too', async () => {
    let html = await renderToString(
      <SplitButton menuLabel="Jiný způsob" name="after" variants={VARIANTS} />,
    )
    assert.match(html, /<span data-split-label="2" class="rmxc-[^"]+">Jen vystavit<\/span>/)
    assert.match(
      html,
      /\[data-split-button\]:has\(\[data-split-choice="2"\]:checked\) &\[data-split-label="2"\] \{\s*display: inline/,
    )
  })

  it('offers to keep the choice last, where there is where to keep it', async () => {
    let plain = await renderToString(
      <SplitButton menuLabel="Jiný způsob" name="after" variants={VARIANTS} />,
    )
    assert.doesNotMatch(plain, /type="checkbox"/)
    let html = await renderToString(
      <SplitButton
        form="invoice"
        menuLabel="Jiný způsob"
        name="after"
        remember={{ label: 'Zapamatovat u odběratele', name: 'remember', value: '1' }}
        variants={VARIANTS}
      />,
    )
    assert.match(
      html,
      /<\/fieldset><hr[^>]*>.*<input (?=[^>]*form="invoice")(?=[^>]*name="remember")(?=[^>]*type="checkbox")/s,
    )
  })

  it('refuses more variants than its style can name', async () => {
    let many = Array.from({ length: 9 }, (_, index) => ({ label: `${index}`, value: `${index}` }))
    await assert.rejects(
      renderToString(<SplitButton menuLabel="Jiný způsob" name="after" variants={many} />),
    )
  })
})
