import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

export type FreshOnReturnProps = {
  /** What the names of the hidden fields with the drawn values start with. */
  drawnPrefix: string
}

/** The values `form` says it was drawn with, as one text to compare. */
function drawnValues(form: HTMLFormElement | null, prefix: string): string {
  let fields = [...(form?.querySelectorAll<HTMLInputElement>('input[type="hidden"]') ?? [])]
  return JSON.stringify(
    fields.filter(({ name }) => name.startsWith(prefix)).map(({ name, value }) => [name, value]),
  )
}

/**
 * Inside a form that says which values it was drawn with. Once it was sent and the browser brings
 * its page back from the back/forward cache, those values may be from before the save, and a change
 * put back would read as no change and be left out. So the page loads again when the server draws
 * the form with other values; after a save that failed or was refused it stays as it was typed. A
 * page the browser does not keep there comes from the server anyway: the save, sent to the same
 * address, drops the stored one. Draws nothing.
 */
export const FreshOnReturn = clientEntry(
  import.meta.url,
  function FreshOnReturn(handle: Handle<FreshOnReturnProps>) {
    let isSent = false

    async function loadIfChanged(form: HTMLFormElement, signal: AbortSignal): Promise<void> {
      let { drawnPrefix } = handle.props
      let page: string
      try {
        let response = await fetch(window.location.href, { cache: 'no-store', signal })
        if (!response.ok || response.redirected) return
        page = await response.text()
      } catch {
        /* Without an answer what was typed is all there is. */
        return
      }
      let drawn = new DOMParser()
        .parseFromString(page, 'text/html')
        .querySelector<HTMLFormElement>(`form[action="${form.getAttribute('action')}"]`)
      if (drawn === null) return
      if (drawnValues(drawn, drawnPrefix) === drawnValues(form, drawnPrefix)) return
      /* A link rather than `location.reload()`, which the runtime would answer within the page,
         where the islands keep their rows, and which keeps typed fields. */
      let link = document.createElement('a')
      link.href = window.location.href
      link.setAttribute('data-rmx-document', '')
      document.body.append(link)
      link.click()
    }

    return () => (
      <span
        hidden
        mix={ref((node, signal) => {
          let formOf = () => (node as HTMLElement).closest('form')
          /* Bubbling on `document`, after the page's own handlers: a submit one of them cancelled
             sends nothing. */
          document.addEventListener(
            'submit',
            (event) => {
              if (!event.defaultPrevented && event.target === formOf()) isSent = true
            },
            { signal },
          )
          window.addEventListener(
            'pageshow',
            (event) => {
              let form = formOf()
              if (event.persisted && isSent && form !== null) void loadIfChanged(form, signal)
            },
            { signal },
          )
        })}
      />
    )
  },
)
