import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { OWN_WAIT_MARK, WAIT_DELAY_MS, watchOwnWaitEnd } from '../own-wait.ts'

export type PendingSubmitProps = {
  /**
   * The way back, as a link, drawn before the submit. `hasFocus` where focus starts on it, so
   * Enter on arrival sends nothing.
   */
  cancel?: { hasFocus?: boolean; href: string; label: string }
  /** `primary` or `danger` in a dialog, `outline` in a `Callout`. */
  emphasis: 'danger' | 'outline' | 'primary'
  label: string
  /** What the submit says while its form is on its way, `Odesílá se e-mail…`. */
  pendingLabel: string
}

const LOCKED_FIELD = 'vdm-field__input--locked'

/** The fields of the form a person types into, which the wait makes read-only. */
function typedFields(form: HTMLFormElement): (HTMLInputElement | HTMLTextAreaElement)[] {
  return [...form.elements].filter(
    (element): element is HTMLInputElement | HTMLTextAreaElement =>
      element instanceof HTMLTextAreaElement ||
      (element instanceof HTMLInputElement &&
        !['button', 'checkbox', 'file', 'hidden', 'image', 'radio', 'reset', 'submit'].includes(
          element.type,
        )),
  )
}

/**
 * The action row of a form whose answer takes seconds, as the design system's `Dialog` waits
 * (09150jo4): from `WAIT_DELAY_MS` after the submit until the page stands again, the submit shows
 * the spinner and `pendingLabel` and is locked, _Zrušit_ is a locked button in its link's place,
 * and the form's fields are read-only, since what was sent is what they held. A click from the
 * submit on sends nothing a second time: the runtime would take it as a new page change that
 * replaces the first.
 *
 * The wait ends at `reloadComplete`, which also comes after an answer that draws the same form in
 * place, as soon as another page change replaces the write, or when the browser brings the page
 * back from its cache. Without the browser runtime it is an ordinary form and the browser shows
 * the wait.
 */
export const PendingSubmit = clientEntry(
  import.meta.url,
  function PendingSubmit(handle: Handle<PendingSubmitProps>) {
    let isSent = false
    let isWaiting = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let form: HTMLFormElement | null = null
    let lockedFields: (HTMLInputElement | HTMLTextAreaElement)[] = []
    handle.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

    /* The fields sit outside this island, in the form's own markup, so the wait reaches them
       through the form; it gives back only what it locked. */
    function lockFields(): void {
      if (form === null) return
      lockedFields = typedFields(form).filter((field) => !field.readOnly)
      for (let field of lockedFields) {
        field.readOnly = true
        if (field.classList.contains('vdm-field__input')) field.classList.add(LOCKED_FIELD)
      }
    }

    function unlockFields(): void {
      for (let field of lockedFields) {
        field.readOnly = false
        field.classList.remove(LOCKED_FIELD)
      }
      lockedFields = []
    }

    function end(): void {
      clearTimeout(timer)
      if (!isSent) return
      isSent = false
      unlockFields()
      if (!isWaiting) return
      isWaiting = false
      handle.update()
    }

    watchOwnWaitEnd(handle, { end, form: () => form })

    return () => {
      let { cancel, emphasis, label, pendingLabel } = handle.props

      return (
        <>
          {cancel === undefined ? null : isWaiting ? (
            <button class="vdm-btn vdm-btn--ghost vdm-btn--sm" disabled type="button">
              {cancel.label}
            </button>
          ) : (
            <ButtonLink
              autofocus={cancel.hasFocus === true}
              emphasis="ghost"
              href={cancel.href}
              size="sm"
            >
              {cancel.label}
            </ButtonLink>
          )}
          <button
            class={`vdm-btn vdm-btn--${emphasis} vdm-btn--sm`}
            disabled={isWaiting}
            mix={ref((node, signal) => {
              form = (node as HTMLButtonElement).form
              form?.addEventListener(
                'submit',
                (event) => {
                  if (isSent) {
                    event.preventDefault()
                    return
                  }
                  isSent = true
                  timer = setTimeout(() => {
                    isWaiting = true
                    lockFields()
                    handle.update()
                  }, WAIT_DELAY_MS)
                },
                { signal },
              )
              /* Without the Navigation API the form posts natively and no page change ends the
                 wait; a page the browser brings back from its cache on Back would stand locked.
                 Here, since `ref` runs only in the browser. */
              window.addEventListener(
                'pageshow',
                (event) => {
                  if (event.persisted) end()
                },
                { signal },
              )
            })}
            type="submit"
            {...OWN_WAIT_MARK}
          >
            {isWaiting ? (
              <>
                <span aria-hidden="true" class="vdm-spinner"></span>
                {pendingLabel}
              </>
            ) : (
              label
            )}
          </button>
          {/* The locked submit loses focus, so the wait is said here. */}
          <span class="vdm-sr-only" role="status">
            {isWaiting ? pendingLabel : ''}
          </span>
        </>
      )
    }
  },
)
