import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AdministratorRow, type AdministratorRowProps } from './component.tsx'

const MARIE: AdministratorRowProps = {
  addedBy: null,
  addedOn: '1. 12. 2026',
  displayName: 'Marie Horáková',
  email: 'marie.horakova@vednemesicnik.test',
  isSelf: true,
}

/** The row's text, without its tags and styles. */
async function textOf(props: AdministratorRowProps): Promise<string> {
  let html = await renderToString(<AdministratorRow {...props} />)
  return html.replaceAll(/<style[^>]*>[^<]*<\/style>|<[^>]*>/g, '')
}

describe('AdministratorRow', () => {
  it('names the first administrator and offers no removal without an address for it', async () => {
    let text = await textOf(MARIE)
    assert.match(text, /Marie Horáková/)
    assert.match(text, /marie\.horakova@vednemesicnik\.test · První správce/)
    assert.doesNotMatch(text, /Odebrat/)
  })

  it('says who added an administrator who has not signed in, and leads to the question', async () => {
    let tomas = {
      ...MARIE,
      addedBy: 'Marie Horáková',
      displayName: null,
      email: 'tomas.dvorak@vednemesicnik.test',
      isSelf: false,
      removeHref: '/settings/admins/1/remove',
    }
    let text = await textOf(tomas)
    assert.match(
      text,
      /tomas\.dvorak@vednemesicnik\.testOprávnění uděleno 1\. 12\. 2026 · od účtu Marie Horáková/,
    )

    let html = await renderToString(<AdministratorRow {...tomas} />)
    assert.match(
      html,
      /<a (?=[^>]*data-rmx-document)[^>]*href="\/settings\/admins\/1\/remove"[^>]*>Odebrat<span class="vdm-sr-only"> správce: tomas\.dvorak@vednemesicnik\.test<\/span><\/a>/,
    )
  })

  it('says only the day in an app that does not store who added them', async () => {
    let text = await textOf({ ...MARIE, addedBy: undefined })
    assert.match(text, /marie\.horakova@vednemesicnik\.test · Oprávnění uděleno 1\. 12\. 2026$/)
  })
})
