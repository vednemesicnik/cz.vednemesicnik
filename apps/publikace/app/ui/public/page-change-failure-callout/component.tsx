import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import {
  OPEN_PAGE,
  PAGE_CHANGE_CALLOUT_ATTRIBUTE,
  PAGE_FAILED,
  WRITE_FAILED,
} from '../page-change.ts'
import {
  type PageChangeFailure as Failure,
  watchPageChangeFailures,
} from '@vednemesicnik/ui/public/page-change-failures.ts'

/* Empty, the region would add the body's 12 px gap above the first paragraph; the margin takes it
   back. It stays in the tree, so the Callout put into it is announced. */
const regionStyle = css({
  [`&:not([${PAGE_CHANGE_CALLOUT_ATTRIBUTE}="shown"])`]: { marginBlockEnd: '-12px' },
})

/**
 * The failure of a page change while a dialog stands at its own address (`32c`): an error Callout
 * at the top of the dialog's body, where the dialog's own errors stand (`11c`), because the page
 * under the dialog is `inert` and its toast could be neither heard nor pressed. The same sentences
 * as the toast, as the Callout's title; after a write, _Otevřít stránku_ leads where the dialog's
 * _Zrušit_ does, and after a failed _Zrušit_ there is no action, since _Zrušit_ is right there.
 * The alert region is there, empty, from the dialog's first render, so the Callout is announced;
 * focus stays where it was, and a long body scrolls to show the Callout.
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
            <p class="vdm-callout__title" style={{ margin: 0 }}>
              {failure.kind === 'write' ? WRITE_FAILED : PAGE_FAILED}
            </p>
            {failure.kind === 'write' && failure.href !== null ? (
              <div class="vdm-callout__actions">
                <ButtonLink href={failure.href} size="sm" variant="outline">
                  {OPEN_PAGE}
                </ButtonLink>
              </div>
            ) : null}
          </Callout>
        )}
      </div>
    )
  },
)
