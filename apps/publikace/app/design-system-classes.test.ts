import { fileURLToPath } from 'node:url'
import { handWrittenClasses } from '@vednemesicnik/ui/hand-written-classes.ts'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

/*
 * The design system's classes Publikace's sources still write by hand, by file and by block or
 * element, as of #1239. Each issue of epic #1251 that draws a site through `packages/ui` takes it
 * off this list; no change adds to it (Component API, § A design-system component is drawn
 * through the package's component).
 */
const HAND_WRITTEN: Record<string, Record<string, number>> = {
  'actions/auth/sign-in-page.tsx': {
    'vdm-signin__note': 1,
    'vdm-signin__text': 1,
  },
  'actions/issues/article-fix-dialogs.tsx': {
    'vdm-btn': 1,
    'vdm-dialog__actions': 2,
    'vdm-dialog__text': 3,
  },
  'actions/issues/detail-page.tsx': {
    'vdm-btn': 3,
    'vdm-callout__actions': 2,
    'vdm-callout__title': 6,
    'vdm-changed': 2,
    'vdm-copybutton__value': 1,
    'vdm-dialog__actions': 2,
    'vdm-dialog__text': 3,
    'vdm-page-title': 2,
    'vdm-queue-item__sent': 1,
    'vdm-table': 2,
    'vdm-table__band': 3,
  },
  'actions/issues/group-fields.tsx': {
    'vdm-field': 2,
    'vdm-field__hint': 3,
    'vdm-field__input': 4,
    'vdm-field__label': 2,
    'vdm-field__optional': 1,
    'vdm-field__required': 1,
    'vdm-field__textarea': 2,
  },
  'actions/issues/group-fix-dialogs.tsx': {
    'vdm-btn': 2,
    'vdm-callout__title': 1,
    'vdm-dialog__actions': 4,
    'vdm-dialog__text': 6,
    'vdm-form__legend': 2,
  },
  'actions/issues/issue-parts.tsx': {
    'vdm-btn': 2,
    'vdm-callout__actions': 1,
    'vdm-callout__group': 1,
    'vdm-callout__list': 2,
    'vdm-callout__title': 1,
    'vdm-dialog__actions': 4,
    'vdm-dialog__text': 6,
  },
  'actions/issues/overview-page.tsx': {
    'vdm-callout__title': 2,
    'vdm-dialog__actions': 1,
    'vdm-dialog__text': 1,
    'vdm-num': 3,
    'vdm-table': 2,
  },
  'actions/issues/public/authors-form.tsx': {
    'vdm-btn': 2,
    'vdm-callout__list': 1,
    'vdm-callout__title': 2,
    'vdm-dialog__actions': 1,
    'vdm-dialog__text': 1,
    'vdm-form__legend': 1,
    'vdm-spinner': 1,
  },
  'actions/issues/public/group-edit-actions.tsx': {
    'vdm-btn': 2,
    'vdm-spinner': 1,
  },
  'actions/links/article-page.tsx': {
    'vdm-badge': 1,
    'vdm-callout__title': 1,
    'vdm-page-title': 1,
  },
  'actions/links/artworks/page.tsx': {
    'vdm-badge': 1,
    'vdm-btn': 1,
    'vdm-callout__title': 3,
    'vdm-page-title': 1,
  },
  'actions/links/artworks/public/artworks-form.tsx': {
    'vdm-btn': 6,
    'vdm-callout__actions': 1,
    'vdm-callout__list': 1,
    'vdm-callout__title': 3,
    'vdm-dropzone': 2,
    'vdm-field': 1,
    'vdm-field__hint': 5,
    'vdm-field__input': 2,
    'vdm-field__label': 3,
    'vdm-field__required': 1,
    'vdm-fieldgroup': 2,
    'vdm-fieldgroup__legend': 2,
    'vdm-form__legend': 1,
    'vdm-imagetile__failtext': 2,
    'vdm-spinner': 2,
    'vdm-upload': 1,
    'vdm-upload__bar': 1,
    'vdm-upload__cancel': 1,
    'vdm-upload__row': 1,
    'vdm-upload__text': 1,
    'vdm-upload__track': 1,
  },
  'actions/links/link-gone-page.tsx': {
    'vdm-page-title': 1,
  },
  'actions/links/public/arrival-heading.tsx': {
    'vdm-page-title': 1,
  },
  'actions/links/public/article-form.tsx': {
    'vdm-btn': 2,
    'vdm-callout__actions': 1,
    'vdm-callout__list': 1,
    'vdm-callout__title': 2,
    'vdm-field__hint': 2,
    'vdm-field__label': 1,
    'vdm-fieldgroup': 1,
    'vdm-fieldgroup__legend': 1,
    'vdm-form__legend': 1,
    'vdm-spinner': 2,
  },
  'actions/proofreading/queue-page.tsx': {
    'vdm-btn': 1,
    'vdm-callout__title': 1,
    'vdm-queue': 1,
    'vdm-queue-item': 2,
    'vdm-queue-item__about': 1,
    'vdm-queue-item__actions': 1,
    'vdm-queue-item__head': 1,
    'vdm-queue-item__kind': 1,
    'vdm-queue-item__meta': 1,
    'vdm-queue-item__title': 1,
  },
  'actions/review/public/queue-card-submit.tsx': {
    'vdm-btn': 1,
    'vdm-waitline': 1,
  },
  'actions/review/queue-card.tsx': {
    'vdm-callout__title': 1,
    'vdm-queue-item': 2,
    'vdm-queue-item__about': 1,
    'vdm-queue-item__actions': 1,
    'vdm-queue-item__head': 1,
    'vdm-queue-item__kind': 1,
    'vdm-queue-item__meta': 1,
    'vdm-queue-item__more': 1,
    'vdm-queue-item__quote': 2,
    'vdm-queue-item__reply': 1,
    'vdm-queue-item__reply-meta': 1,
    'vdm-queue-item__reply-text': 1,
    'vdm-queue-item__sent': 1,
    'vdm-queue-item__title': 2,
  },
  'actions/review/review-page.tsx': {
    'vdm-callout__title': 1,
    'vdm-queue': 1,
  },
  'actions/settings/jobs/job-page.tsx': {
    'vdm-btn': 1,
    'vdm-callout__actions': 1,
    'vdm-callout__group': 1,
    'vdm-callout__list': 1,
    'vdm-callout__title': 1,
    'vdm-foot': 1,
    'vdm-history': 1,
    'vdm-history__event': 1,
    'vdm-history__item': 1,
    'vdm-history__time': 1,
    'vdm-history__who': 1,
    'vdm-page-title': 1,
  },
  'actions/settings/jobs/jobs-page.tsx': {
    'vdm-btn': 1,
    'vdm-page-title': 1,
    'vdm-row__sub': 1,
    'vdm-row__title': 1,
    'vdm-table': 1,
  },
  'actions/settings/settings-page.tsx': {
    'vdm-actionmenu': 1,
    'vdm-actionmenu__trigger': 1,
    'vdm-badge': 1,
    'vdm-btn': 5,
    'vdm-detail': 1,
    'vdm-detail-row': 1,
    'vdm-detail-row__actions': 1,
    'vdm-detail-row__label': 1,
    'vdm-detail-row__value': 1,
    'vdm-dialog__actions': 2,
    'vdm-dialog__text': 4,
    'vdm-field': 2,
    'vdm-field__hint': 5,
    'vdm-field__input': 4,
    'vdm-field__label': 2,
    'vdm-menu': 1,
    'vdm-menu__item': 2,
    'vdm-menu__sep': 1,
    'vdm-page-title': 1,
    'vdm-seg': 1,
    'vdm-seg__opt': 2,
  },
  'ui/account-banner/component.tsx': {
    'vdm-callout__actions': 1,
  },
  'ui/final-version-dialog/component.tsx': {
    'vdm-callout__title': 1,
    'vdm-dialog__actions': 1,
    'vdm-dialog__text': 2,
  },
  'ui/jobs-banner/component.tsx': {
    'vdm-callout__actions': 1,
  },
  'ui/link-page/component.tsx': {
    'vdm-logo': 1,
  },
  'ui/panel/component.tsx': {
    'vdm-sidebar__version': 2,
  },
  'ui/public/answer-compose/component.tsx': {
    'vdm-btn': 2,
    'vdm-callout__title': 1,
    'vdm-field': 1,
    'vdm-field__hint': 3,
    'vdm-field__input': 2,
    'vdm-field__label': 1,
    'vdm-field__textarea': 2,
    'vdm-queue-item__actions': 1,
    'vdm-queue-item__compose': 1,
    'vdm-spinner': 1,
    'vdm-waitline': 1,
  },
  'ui/public/author-cards/component.tsx': {
    'vdm-btn': 2,
    'vdm-field': 1,
    'vdm-field__hint': 2,
    'vdm-field__input': 2,
    'vdm-field__label': 1,
    'vdm-field__required': 1,
    'vdm-status': 1,
    'vdm-status__detail': 1,
    'vdm-status__tag': 1,
  },
  'ui/public/detail-checks.ts': {
    'vdm-toast': 1,
  },
  'ui/public/dialog-body/component.tsx': {
    'vdm-callout': 3,
    'vdm-dialog__body': 1,
  },
  'ui/public/folder-check/component.tsx': {
    'vdm-btn': 1,
    'vdm-callout__actions': 1,
    'vdm-spinner': 1,
    'vdm-waitline': 1,
  },
  'ui/public/page-change-failure-callout/component.tsx': {
    'vdm-callout__actions': 1,
    'vdm-callout__title': 1,
    'vdm-dialog': 1,
  },
  'ui/public/page-change-failure/component.tsx': {
    'vdm-toast-stack': 1,
  },
  'ui/public/page-change-wait/component.tsx': {
    'vdm-waitline': 1,
  },
  'ui/public/pending-actions/component.tsx': {
    'vdm-btn': 2,
    'vdm-spinner': 1,
  },
  'ui/public/share-button/component.tsx': {
    'vdm-btn': 1,
  },
  'ui/toast/component.tsx': {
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
