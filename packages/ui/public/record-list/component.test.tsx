import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ByWidth } from '../by-width/component.tsx'
import { RecordRow } from '../record-row/component.tsx'
import { RecordRowLate } from '../record-row-late/component.tsx'
import { RecordRowMeta } from '../record-row-meta/component.tsx'
import { RecordRowNote } from '../record-row-note/component.tsx'
import { RecordRowTag } from '../record-row-tag/component.tsx'
import { RecordRowTitle } from '../record-row-title/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { UnlinkedRecordRow } from '../unlinked-record-row/component.tsx'
import { RecordList } from './component.tsx'

describe('RecordList', () => {
  it('draws each row as one link, its facts in both lengths', async () => {
    let html = await renderToString(
      <RecordList aria-labelledby="started">
        <RecordRow href="/31">
          <RecordRowTitle>Vrátit projektor</RecordRowTitle>
          <RecordRowMeta>
            <RecordRowLate>
              <ByWidth narrow="do po 30. 11." wide="do pondělí 30. listopadu" />
            </RecordRowLate>
            {' · #31'}
          </RecordRowMeta>
        </RecordRow>
      </RecordList>,
    )

    assert.match(html, /<ul aria-labelledby="started" data-record-list="" /)
    assert.match(html, /<li class="[^"]+"><a href="\/31" data-record-row="" /)
    assert.match(
      html,
      /data-record-row-late="" [^>]*><span [^>]*>do pondělí 30\. listopadu<\/span><span [^>]*>do po 30\. 11\.<\/span><\/span> · #31/,
    )
    assert.doesNotMatch(html, /data-record-row-tag|class="[^"]*vdm-/)
  })

  it('takes a tag beside the title and a note under the facts', async () => {
    let html = await renderToString(
      <RecordList>
        <RecordRow href="/1">
          <RecordRowTitle>Porada</RecordRowTitle>
          <RecordRowMeta>
            úterý 1. prosince
            <RecordRowNote>Nikdo nehlasoval.</RecordRowNote>
          </RecordRowMeta>
          <RecordRowTag>
            <StatusTag tone="neutral">Zrušeno</StatusTag>
          </RecordRowTag>
        </RecordRow>
      </RecordList>,
    )

    assert.match(html, /data-record-row-note="" [^>]*>Nikdo nehlasoval\.<\/span><\/span>/)
    assert.match(html, /data-record-row-tag="" [^>]*><span data-tone="neutral"/)
  })

  it('draws a record that leads nowhere as no link, its note with its line breaks', async () => {
    let html = await renderToString(
      <RecordList>
        <UnlinkedRecordRow>
          <RecordRowTitle>Úkol #3</RecordRowTitle>
          <RecordRowMeta>
            <RecordRowNote>{'Přidáno omylem.\nPodruhé.'}</RecordRowNote>
          </RecordRowMeta>
        </UnlinkedRecordRow>
      </RecordList>,
    )

    assert.match(html, /<li class="[^"]+"><div data-record-row="" data-unlinked="" /)
    assert.match(html, /data-record-row-note="" [^>]*>Přidáno omylem\.\nPodruhé\.<\/span>/)
    assert.match(html, /white-space: pre-line/)
    assert.doesNotMatch(html, /<a |tabindex/)
  })
})
