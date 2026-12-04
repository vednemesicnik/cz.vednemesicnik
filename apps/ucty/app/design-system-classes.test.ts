import { fileURLToPath } from 'node:url'
import { handWrittenClasses } from '@vednemesicnik/ui/hand-written-classes.ts'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

/*
 * The design system's classes Účty's sources still write by hand, by file and by block or
 * element, as of #1239. Each issue of epic #1251 that draws a site through `packages/ui` takes it
 * off this list; no change adds to it (Component API, § A design-system component is drawn
 * through the package's component).
 */
const HAND_WRITTEN: Record<string, Record<string, number>> = {
  'actions/admin/requests/list-page.tsx': {
    'vdm-table': 1,
  },
  'actions/admin/requests/request-page.tsx': {
    'vdm-btn': 1,
    'vdm-callout__actions': 1,
    'vdm-callout__title': 1,
    'vdm-detail-header': 1,
    'vdm-dialog__actions': 3,
    'vdm-dialog__body': 3,
    'vdm-dialog__text': 4,
    'vdm-field': 2,
    'vdm-field__error': 2,
    'vdm-field__hint': 1,
    'vdm-field__input': 4,
    'vdm-field__label': 2,
    'vdm-field__required': 2,
    'vdm-field__textarea': 1,
    'vdm-form__legend': 1,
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
    'vdm-field': 1,
    'vdm-field__hint': 1,
    'vdm-field__input': 3,
    'vdm-field__label': 1,
    'vdm-signin__text': 1,
  },
  'actions/request/request-frame.tsx': {
    'vdm-logo': 1,
  },
  'actions/request/request-page.tsx': {
    'vdm-field': 2,
    'vdm-field__hint': 3,
    'vdm-field__input': 3,
    'vdm-field__label': 3,
    'vdm-field__optional': 1,
    'vdm-field__required': 3,
    'vdm-field__textarea': 1,
    'vdm-fieldgroup': 1,
    'vdm-fieldgroup__legend': 1,
    'vdm-form__legend': 1,
    'vdm-page-title': 1,
    'vdm-radio': 1,
    'vdm-radio__input': 1,
    'vdm-radiogroup': 1,
  },
  'actions/request/sent-page.tsx': {
    'vdm-signin__text': 2,
  },
  'ui/layout/component.tsx': {
    'vdm-toast-stack': 3,
  },
}

describe('the design system’s classes', () => {
  let found = handWrittenClasses(fileURLToPath(new URL('.', import.meta.url)))

  it('are written by hand nowhere the list does not hold', async () => {
    let added = differences(await found, HAND_WRITTEN)
    assert.deepEqual(
      added,
      [],
      `Draw these through packages/ui instead of writing their classes: ${added.join(', ')}`,
    )
  })

  it('leave nothing on the list the sources no longer write', async () => {
    let gone = differences(HAND_WRITTEN, await found)
    assert.deepEqual(gone, [], `Take these off HAND_WRITTEN: ${gone.join(', ')}`)
  })
})

/** Each class `counts` holds more of than `limits` does, as `file: class (+n)`. */
function differences(
  counts: Record<string, Record<string, number>>,
  limits: Record<string, Record<string, number>>,
): string[] {
  let over: string[] = []
  for (let [file, classes] of Object.entries(counts)) {
    for (let [name, count] of Object.entries(classes)) {
      let excess = count - (limits[file]?.[name] ?? 0)
      if (excess > 0) over.push(`${file}: ${name} (+${excess})`)
    }
  }
  return over
}
