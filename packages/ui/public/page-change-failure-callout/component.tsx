import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { Callout } from '../callout/component.tsx'
import { CalloutActions } from '../callout-actions/component.tsx'
import { CalloutTitle } from '../callout-title/component.tsx'
import {
  OPEN_PAGE,
  PAGE_CHANGE_CALLOUT_ATTRIBUTE,
  PAGE_FAILED,
  WRITE_FAILED,
} from '../page-change.ts'
import {
  type PageChangeFailure as Failure,
  watchPageChangeFailures,
} from '../page-change-failures.ts'

const ERROR = '[data-callout][data-tone="error"]'

/* Empty, the region would add the body's 12 px gap above the first paragraph; the margin takes it
   back. It stays in the tree, so the Callout put into it is announced. Shown, it replaces the
   error the dialog drew from an earlier attempt (`32c`), on its own or in an alert region of its
   own, which follows it in the body; a warning still holds, so it stays. `important`, because the
   Callout's own `display` sits in a layer of its own, which would rank against this one by which
   the page inserted first. */
const regionStyle = css({
  [`&:not([${PAGE_CHANGE_CALLOUT_ATTRIBUTE}="shown"])`]: { marginBlockEnd: '-12px' },
  [`&[${PAGE_CHANGE_CALLOUT_ATTRIBUTE}="shown"] ~ :is(${ERROR}, :has(> ${ERROR}))`]: {
    display: 'none !important',
  },
})

/**
 * The failure of a page change while a dialog stands at its own address (Publikace's `32c`): an
 * error Callout at the top of the dialog's body, where the dialog's own errors stand (`11c`),
 * because the page under the dialog is `inert` and its toast could be neither heard nor pressed.
 * The same sentences as the toast, as the Callout's title; after a write, _Otevřít stránku_ leads
 * where the dialog's _Zrušit_ does, and after a failed _Zrušit_ there is no action, since _Zrušit_
 * is right there. The alert region is there, empty, from the dialog's first render, so the Callout
 * is announced; focus stays where it was, and a long body scrolls to show the Callout.
 */
export const PageChangeFailureCallout = clientEntry(
  import.meta.url,
  function PageChangeFailureCallout(handle: Handle) {
    let failure: Failure | null = null
    let region: HTMLElement | null = null

    if (typeof window !== 'undefined') {
      watchPageChangeFailures({
        /* A write in a dialog names where its result shows (`returnMark`); the address bar may
           hold the form's own address, which only takes a `POST`, so there is no fallback. */
        fromUrl: () => null,
        report(next) {
          if (next === null && failure === null) return
          failure = next
          handle.update()
          if (next !== null) handle.queueTask(() => region?.scrollIntoView({ block: 'nearest' }))
        },
        signal: handle.signal,
      })
      /* A new attempt in this dialog clears the failure, so a Callout the dialog draws for it, such
         as a form's error summary, is not hidden behind an old one. */
      document.addEventListener(
        'submit',
        (event) => {
          let dialog = region?.closest('[data-dialog]')
          if (failure === null || !dialog?.contains(event.target as Node)) return
          failure = null
          handle.update()
        },
        { capture: true, signal: handle.signal },
      )
    }

    return () => (
      <div
        mix={[
          regionStyle,
          ref((node) => {
            region = node as HTMLElement
          }),
        ]}
        role="alert"
        {...{ [PAGE_CHANGE_CALLOUT_ATTRIBUTE]: failure === null ? '' : 'shown' }}
      >
        {failure === null ? null : (
          <Callout tone="error">
            <CalloutTitle>{failure.kind === 'write' ? WRITE_FAILED : PAGE_FAILED}</CalloutTitle>
            {failure.kind === 'write' && failure.href !== null ? (
              <CalloutActions>
                <ButtonLink href={failure.href} size="sm" variant="outline">
                  {OPEN_PAGE}
                </ButtonLink>
              </CalloutActions>
            ) : null}
          </Callout>
        )}
      </div>
    )
  },
)
