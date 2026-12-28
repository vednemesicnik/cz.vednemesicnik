import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { findScreen, notesOf, screensIn, textOf } from './design-screen.ts'

/*
 * The shape of a `.dc.html`, cut to what the script reads: a turn with a note of its own, two
 * screens each followed by their notes, a drawing that is itself built of sections, a second
 * turn, and a `Komponenty` card. Written by hand, so the anchors are the thing under test and
 * not whatever a real document happens to contain today.
 */
const DOCUMENT = `
<section class="dv-turn">
  <p class="dv-note">O celé kartě.</p>
  <div class="dv-opts">
    <div class="dv-opt" id="7e" style="display:flex">
      <a class="dv-oid" href="#7e">7e</a>
      <span style="font:600 13px">Odepsat</span>
      <section class="card"><label>Datum odpisu</label></section>
      <p class="dv-note">Určuje rok&nbsp;uvedený u odpisu.</p>
    </div>
    <div class="dv-opt" id="7g">
      <a class="dv-oid" href="#7g">7g</a>
      <span>Označit jako zaplacenou</span>
      <p class="dv-note"><strong>Fakt</strong> u pole — &lt;select&gt; &amp; datum.</p>
    </div>
  </div>
</section>
<section class="dv-turn">
  <div class="dv-opt" id="9g"><a class="dv-oid" href="#9g">9g</a> <span>Rámec</span></div>
</section>
<div class="spec w2">
  <div class="spec-hd"><span class="spec-nm">Popover</span><span class="spec-id">popover</span></div>
  <p class="spec-note">Kotví se k prvku, který ho otevřel.</p>
</div>
`

describe('a screen out of a design document', () => {
  it('finds every screen and card in order, each by its drawn label', () => {
    assert.deepEqual(
      screensIn(DOCUMENT).map((screen) => [screen.id, screen.label]),
      [
        ['7e', 'Odepsat'],
        ['7g', 'Označit jako zaplacenou'],
        ['9g', 'Rámec'],
        ['popover', 'Popover'],
      ],
    )
  })

  /* The drawing inside 7e is a `<section>` — ending a screen there would lose its notes. */
  it('gives a screen the notes after it, and runs past the sections its drawing is made of', () => {
    let [odpis, platba] = screensIn(DOCUMENT)

    assert.deepEqual(notesOf(odpis!), ['Určuje rok uvedený u odpisu.'])
    assert.deepEqual(notesOf(platba!), ['Fakt u pole — <select> & datum.'])
  })

  it('stops at the next turn, and leaves a turn’s own note to no screen', () => {
    let screens = screensIn(DOCUMENT)

    assert.ok(!screens.find((screen) => screen.id === '7g')!.html.includes('9g'))
    assert.ok(screens.every((screen) => !notesOf(screen).includes('O celé kartě.')))
  })

  it('finds a card by its name or its spec id, whatever the case', () => {
    let screens = screensIn(DOCUMENT)

    assert.equal(findScreen(screens, 'Popover')?.id, 'popover')
    assert.equal(findScreen(screens, 'popover')?.label, 'Popover')
    assert.equal(findScreen(screens, '7g')?.label, 'Označit jako zaplacenou')
    assert.equal(findScreen(screens, '7z'), undefined)
    assert.deepEqual(notesOf(findScreen(screens, 'popover')!), [
      'Kotví se k prvku, který ho otevřel.',
    ])
  })

  it('turns markup into reading text, one block to a line', () => {
    assert.equal(textOf('<p>a&nbsp;b</p><div>c &#8211; d</div><style>x{}</style>'), 'a b\nc – d')
  })
})
