import { fileURLToPath } from 'node:url'
import { compareHandWrittenClasses } from '@vednemesicnik/ui/hand-written-classes.ts'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

/*
 * The design system's classes Účty's sources still write by hand, by file and by block or
 * element. Each issue of epic #1251 that draws a site through `packages/ui` takes it off this
 * list; no change adds to it (Component API, § A design-system component is drawn through the
 * package's component).
 */
const HAND_WRITTEN: Record<string, Record<string, number>> = {
  'actions/admin/requests/list-page.tsx': {
    'vdm-table': 1,
  },
  'actions/admin/requests/request-page.tsx': {
    'vdm-detail-header': 1,
    'vdm-history': 1,
    'vdm-history__event': 3,
    'vdm-history__item': 3,
    'vdm-history__time': 3,
    'vdm-history__who': 1,
    'vdm-page-title': 1,
  },
  'actions/admin/settings-page.tsx': {
    'vdm-page-title': 1,
  },
  'actions/admin/sign-in-page.tsx': {
    'vdm-signin__note': 1,
  },
  'actions/request/code-page.tsx': {
    'vdm-signin__text': 1,
  },
  'actions/request/request-page.tsx': {
    'vdm-page-title': 1,
  },
  'actions/request/sent-page.tsx': {
    'vdm-signin__text': 2,
  },
}

describe('the design system’s classes', () => {
  let comparison = compareHandWrittenClasses(
    fileURLToPath(new URL('.', import.meta.url)),
    HAND_WRITTEN,
  )

  it('are written by hand nowhere the list does not hold', async () => {
    let { added } = await comparison
    assert.deepEqual(added, [], `Draw these through packages/ui: ${added.join('; ')}`)
  })

  it('leave nothing on the list the sources no longer write', async () => {
    let { gone } = await comparison
    assert.deepEqual(gone, [], `Lower or remove these on HAND_WRITTEN: ${gone.join('; ')}`)
  })
})
