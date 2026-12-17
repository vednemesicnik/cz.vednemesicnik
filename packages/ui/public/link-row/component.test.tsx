import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { LinkRowActions } from '../link-row-actions/component.tsx'
import { LinkRowText } from '../link-row-text/component.tsx'
import { LinkRow } from './component.tsx'

describe('LinkRow', () => {
  it('is keyed by its id, so a row that moves keeps its focused button', async () => {
    let html = await renderToString(
      <LinkRow id="link-3">
        <LinkRowText
          destination="publikace.vednemesicnik.test"
          href="https://publikace.vednemesicnik.test/"
        >
          Publikace
        </LinkRowText>
        <LinkRowActions>
          <button type="button">Upravit</button>
        </LinkRowActions>
      </LinkRow>,
    )
    assert.match(html, /<div data-link-row="" data-rmx-key="link-3" id="link-3"/)
    assert.match(html, /<a href="https:\/\/publikace\.vednemesicnik\.test\/"[^>]*>Publikace<\/a>/)
    assert.match(html, /publikace\.vednemesicnik\.test<\/span>/)
    assert.match(html, /<span data-link-row-actions=""[^>]*><button type="button">Upravit/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('leaves out the description and where it leads when not given', async () => {
    let html = await renderToString(
      <LinkRow>
        <LinkRowText href="https://publikace.vednemesicnik.test/">Publikace</LinkRowText>
      </LinkRow>,
    )
    assert.match(html, /<a [^>]*>Publikace<\/a><\/span><\/div>/)
    assert.doesNotMatch(html, /data-link-row-actions/)
  })
})
