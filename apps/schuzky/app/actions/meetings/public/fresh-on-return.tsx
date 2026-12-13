import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

/**
 * Inside a form that says which values it was drawn with: once it was sent and the browser brings
 * its page back from the back/forward cache, the page loads again. Those values are from before the
 * save, so a change put back would read as no change and be left out. A page left without sending
 * comes back as it was typed. Draws nothing.
 */
export const FreshOnReturn = clientEntry(import.meta.url, function FreshOnReturn(_handle: Handle) {
  let isSent = false
  return () => (
    <span
      hidden
      mix={ref((node, signal) => {
        /* Bubbling on `document`, after the page's own handlers: a submit one of them cancelled
             sends nothing. */
        document.addEventListener(
          'submit',
          (event) => {
            if (!event.defaultPrevented && event.target === (node as HTMLElement).closest('form')) {
              isSent = true
            }
          },
          { signal },
        )
        window.addEventListener(
          'pageshow',
          (event) => {
            if (!event.persisted || !isSent) return
            /* A link rather than `location.reload()`, which the runtime would answer within the
                 page, where the islands keep their rows, and which keeps typed fields. */
            let link = document.createElement('a')
            link.href = window.location.href
            link.setAttribute('data-rmx-document', '')
            document.body.append(link)
            link.click()
          },
          { signal },
        )
      })}
    />
  )
})
