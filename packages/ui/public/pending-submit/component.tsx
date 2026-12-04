import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { OWN_WAIT_MARK, WAIT_DELAY_MS, watchOwnWaitEnd } from '../own-wait.ts'

export type PendingSubmitProps = {
  /**
   * The way back, as a link, drawn before the submit. `hasFocus` where focus starts on it, so
   * Enter on arrival sends nothing.
   */
  cancel?: { hasFocus?: boolean; href: string; label: string }
  /** `primary` or `danger` in a dialog, `outline` in a `Callout`, `ghost` beside a link. */
  emphasis: 'danger' | 'ghost' | 'outline' | 'primary'
  label: string
  /** What the submit says while its form is on its way, `Odesílá se e-mail…`. */
  pendingLabel: string
  /** `sm` in a dialog's row and beside a link, `full-width` under a page's form. */
  size?: 'full-width' | 'sm'
}

const LOCKED_FIELD = 'vdm-field__input--locked'

const SCOPE_ATTRIBUTE = 'data-pending-scope'
const LOCK_ATTRIBUTE = 'data-pending-lock'
/* Set on the scope from the press until the wait ends, so no form in it sends a second time. */
const SENT_ATTRIBUTE = 'data-pending-sent'
/* Tells the scope's other submits that one of them waits (`true`) or stopped waiting. */
const WAIT_EVENT = 'vdm:pending-wait'

/**
 * Spread onto the element a wait covers as one, when it holds more than the submit's own form:
 * a card with two forms and a link (Účty's `10b`). Every form in it waits with the one sent,
 * its other submits locked without a spinner, its fields read-only. Without it the wait covers
 * the submit's form.
 */
export const PENDING_SCOPE_MARK = { [SCOPE_ATTRIBUTE]: '' }

/**
 * Spread onto a link inside the scope that the wait locks in its place: the same word, no `href`,
 * `aria-disabled`, as a locked button (Účty's `10b`, _Opravit údaje_). With `pendingLockStyle`.
 */
export const PENDING_LOCK_MARK = { [LOCK_ATTRIBUTE]: '' }

/** The look of a link `PENDING_LOCK_MARK` locks: a locked button's (`.vdm-btn:disabled`). */
export const pendingLockStyle = css({
  '&[aria-disabled="true"]': { cursor: 'not-allowed', opacity: 0.5 },
})

/** The fields of the scope a person types into, which the wait makes read-only. */
function typedFields(scope: Element): (HTMLInputElement | HTMLTextAreaElement)[] {
  return [...scope.querySelectorAll('input, textarea')].filter(
    (element): element is HTMLInputElement | HTMLTextAreaElement =>
      element instanceof HTMLTextAreaElement ||
      (element instanceof HTMLInputElement &&
        !['button', 'checkbox', 'file', 'hidden', 'image', 'radio', 'reset', 'submit'].includes(
          element.type,
        )),
  )
}

/**
 * The submit of a form whose answer takes seconds, as the design system's `Dialog` waits
 * (09150jo4): from `WAIT_DELAY_MS` after the submit until the page stands again, the submit shows
 * the spinner and `pendingLabel` and is locked, _Zrušit_ is a locked button in its link's place,
 * and the form's fields are read-only, since what was sent is what they held. A click from the
 * submit on sends nothing a second time: the runtime would take it as a new page change that
 * replaces the first. Inside `PENDING_SCOPE_MARK` all of that covers the scope (Účty's `10b`).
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
    /* Another submit of the scope waits: this one is locked, without a spinner. */
    let isLockedByOther = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let form: HTMLFormElement | null = null
    let scope: Element | null = null
    let lockedFields: (HTMLInputElement | HTMLTextAreaElement)[] = []
    let lockedLinks: { href: string; link: HTMLAnchorElement }[] = []
    handle.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

    /* The fields and the links sit outside this island, in the page's own markup, so the wait
       reaches them through the scope; it gives back only what it locked. */
    function lock(): void {
      if (scope === null) return
      lockedFields = typedFields(scope).filter((field) => !field.readOnly)
      for (let field of lockedFields) {
        field.readOnly = true
        if (field.classList.contains('vdm-field__input')) field.classList.add(LOCKED_FIELD)
      }
      lockedLinks = [
        ...scope.querySelectorAll<HTMLAnchorElement>(`a[${LOCK_ATTRIBUTE}][href]`),
      ].map((link) => ({ href: link.getAttribute('href') ?? '', link }))
      for (let { link } of lockedLinks) {
        link.removeAttribute('href')
        link.setAttribute('aria-disabled', 'true')
      }
      scope.dispatchEvent(new CustomEvent(WAIT_EVENT, { bubbles: true, detail: true }))
    }

    function unlock(): void {
      for (let field of lockedFields) {
        field.readOnly = false
        field.classList.remove(LOCKED_FIELD)
      }
      lockedFields = []
      for (let { href, link } of lockedLinks) {
        link.setAttribute('href', href)
        link.removeAttribute('aria-disabled')
      }
      lockedLinks = []
      scope?.dispatchEvent(new CustomEvent(WAIT_EVENT, { bubbles: true, detail: false }))
    }

    function end(): void {
      clearTimeout(timer)
      if (!isSent) return
      isSent = false
      scope?.removeAttribute(SENT_ATTRIBUTE)
      if (!isWaiting) return
      unlock()
      isWaiting = false
      handle.update()
    }

    watchOwnWaitEnd(handle, { end, form: () => form })

    return () => {
      let { cancel, emphasis, label, pendingLabel, size = 'sm' } = handle.props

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
            class={`vdm-btn vdm-btn--${emphasis} vdm-btn--${size}`}
            disabled={isWaiting || isLockedByOther}
            mix={ref((node, signal) => {
              form = (node as HTMLButtonElement).form
              /* Found at the press: when `ref` runs, the island may not stand in the page yet. */
              let scopeOf = (): Element | null => node.closest(`[${SCOPE_ATTRIBUTE}]`) ?? form
              form?.addEventListener(
                'submit',
                (event) => {
                  scope = scopeOf()
                  if (isSent || scope?.hasAttribute(SENT_ATTRIBUTE) === true) {
                    event.preventDefault()
                    return
                  }
                  isSent = true
                  scope?.setAttribute(SENT_ATTRIBUTE, '')
                  timer = setTimeout(() => {
                    isWaiting = true
                    lock()
                    handle.update()
                  }, WAIT_DELAY_MS)
                },
                { signal },
              )
              document.addEventListener(
                WAIT_EVENT,
                (event) => {
                  if (isWaiting || event.target !== scopeOf()) return
                  isLockedByOther = (event as CustomEvent<boolean>).detail
                  handle.update()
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
