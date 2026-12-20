import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DashcardAge } from '../dashcard-age/component.tsx'
import { DashcardBar } from '../dashcard-bar/component.tsx'
import { DashcardCount } from '../dashcard-count/component.tsx'
import { DashcardLabel } from '../dashcard-label/component.tsx'
import { DashcardMeta } from '../dashcard-meta/component.tsx'
import { DashcardSource } from '../dashcard-source/component.tsx'
import { DashcardUnit } from '../dashcard-unit/component.tsx'
import { Dashcards } from '../dashcards/component.tsx'
import { Dashcard } from './component.tsx'

const STYLE = '<style data-rmx-style[^>]*>(?:(?!</style>)[\\s\\S])*'

/** The card's words as a reader hears them: the hidden commas in, the arrow and the dash out. */
function heard(html: string): string {
  return html
    .replace(/<span aria-hidden="true"[^>]*>(?:(?!<\/span>)[\s\S])*<\/span>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, '')
}

describe('Dashcard', () => {
  it('is one link in the grid, named in the design’s order', async () => {
    let html = await renderToString(
      <Dashcards>
        <Dashcard href="https://zadosti.vednemesicnik.test/admin/requests">
          <DashcardSource>Žádosti</DashcardSource>
          <DashcardCount>2</DashcardCount>
          <DashcardLabel>Žádosti o účet</DashcardLabel>
          <DashcardMeta>nejdéle čeká 4 dny</DashcardMeta>
        </Dashcard>
      </Dashcards>,
    )
    assert.match(
      html,
      /<ul data-dashcards="" class="rmxc-[^"]+"><li class="rmxc-[^"]+"><a data-dashcard="" href="https:\/\/zadosti.vednemesicnik.test\/admin\/requests" class="rmxc-[^"]+">/,
    )
    assert.equal(heard(html), 'Žádosti, 2, Žádosti o účet, nejdéle čeká 4 dny')
    assert.match(html, /<span aria-hidden="true" class="rmxc-[^"]+">→<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('draws a dash only the eye reads where a source did not answer', async () => {
    let html = await renderToString(
      <Dashcard href="https://sheet.external.test/" state="unavailable">
        <DashcardSource>Tabulka Google</DashcardSource>
        <DashcardCount isMissing />
        <DashcardLabel>Žádosti o potvrzení daru</DashcardLabel>
        <DashcardMeta>Počet teď není k dispozici.</DashcardMeta>
      </Dashcard>,
    )
    assert.match(html, /<a data-dashcard="" data-state="unavailable"/)
    assert.match(html, /<span aria-hidden="true" class="rmxc-[^"]+">–<\/span>/)
    assert.equal(
      heard(html),
      'Tabulka Google, Žádosti o potvrzení daru, Počet teď není k dispozici.',
    )
    assert.match(html, new RegExp(`${STYLE}\\[data-dashcard\\]\\[data-state\\] > &`))
  })

  it('marks a late due day and keeps the age under the meta', async () => {
    let html = await renderToString(
      <Dashcard href="https://ukoly.vednemesicnik.test/">
        <DashcardSource>Úkoly</DashcardSource>
        <DashcardCount>3</DashcardCount>
        <DashcardLabel>Moje úkoly</DashcardLabel>
        <DashcardMeta isLate>termín 28. 11. už byl</DashcardMeta>
        <DashcardAge>stav v 9:40</DashcardAge>
      </Dashcard>,
    )
    assert.match(html, /<span data-late="" class="rmxc-[^"]+">.*?termín 28\. 11\. už byl<\/span>/)
    assert.equal(heard(html), 'Úkoly, 3, Moje úkoly, termín 28. 11. už byl, stav v 9:40')
  })

  it('spans two tracks as a progress card, with its unit and its bar', async () => {
    let html = await renderToString(
      <Dashcard href="https://publikace.vednemesicnik.test/issues/1" isWide>
        <DashcardSource>Publikace · rozpracované vydání</DashcardSource>
        <DashcardCount>
          9 z 14<DashcardUnit>schváleno</DashcardUnit>
        </DashcardCount>
        <DashcardLabel>Články</DashcardLabel>
        <DashcardBar share={9 / 14} />
      </Dashcard>,
    )
    assert.match(html, /<li data-wide="" class="rmxc-[^"]+">/)
    assert.match(html, /<span style="width: ?64\.3%;?" class="rmxc-[^"]+"><\/span>/)
    assert.equal(heard(html), 'Publikace · rozpracované vydání, 9 z 14 schváleno, Články')
    assert.match(
      html,
      new RegExp(
        `${STYLE}@container \\(width >= 332px\\)[^<]*\\[data-dashcards\\] > &\\[data-wide\\]`,
      ),
    )
  })

  it('keeps the bar between empty and full', async () => {
    assert.match(await renderToString(<DashcardBar share={1.5} />), /width: ?100%/)
    assert.match(await renderToString(<DashcardBar share={-1} />), /width: ?0%/)
    assert.match(await renderToString(<DashcardBar share={Number.NaN} />), /width: ?0%/)
  })
})
