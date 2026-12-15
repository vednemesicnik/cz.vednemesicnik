import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { TallyCount } from '../tally-count/component.tsx'
import { TallyNote } from '../tally-note/component.tsx'
import { TallyOpen } from '../tally-open/component.tsx'
import { TallyWho } from '../tally-who/component.tsx'
import { Tally } from './component.tsx'

describe('Tally', () => {
  it('draws its counts in their tones, with the app’s words', async () => {
    let html = await renderToString(
      <Tally id="odhad">
        <TallyCount tone="free">6 volno</TallyCount>
        <TallyCount tone="unknown">3 nevíme</TallyCount>
      </Tally>,
    )
    assert.match(html, /<div id="odhad" data-tally="" class="rmxc-[^" ]+">/)
    assert.match(html, /<span data-tally-count="" data-tone="free"[^>]*>6 volno<\/span>/)
    assert.match(html, /<span data-tally-count="" data-tone="unknown"[^>]*>3 nevíme<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('names what an open count controls, and only while it is there', async () => {
    let draw = (isOpen: boolean) =>
      renderToString(
        <>
          <TallyOpen aria-label="2 obsazeno, 1. termín" controls="kdo" isOpen={isOpen} tone="busy">
            2 obsazeno
          </TallyOpen>
          {isOpen ? <TallyWho id="kdo">Obsazeno: Jakub Novák</TallyWho> : null}
        </>,
      )
    let closed = await draw(false)
    assert.match(closed, /<button aria-label="2 obsazeno, 1. termín" aria-expanded="false"/)
    assert.doesNotMatch(closed, /aria-controls/)
    let open = await draw(true)
    assert.match(open, /aria-controls="kdo" aria-expanded="true"/)
    assert.match(open, /<p id="kdo" data-tally-who=""/)
  })

  it('says a word in place of the counts', async () => {
    let html = await renderToString(<TallyNote>už začal</TallyNote>)
    assert.match(html, /<span data-tally-note=""[^>]*>už začal<\/span>/)
  })
})
