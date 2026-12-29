import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import type { ButtonTone, ButtonVariant } from '../button-style.ts'
import { ButtonLink } from '../button-link/component.tsx'
import { DIALOG_CANCEL_MARK } from '../dialog-cancel-mark.ts'
import { Button } from '../button/component.tsx'
import { OWN_WAIT_MARK, WAIT_DELAY_MS, watchOwnWaitEnd } from '../own-wait.ts'
import { returnMark } from '../page-change-failures.ts'
import { isRefusedByLockedSelect } from '../select-lock.ts'

export type PendingSubmitProps = {
  /**
   * The submit's name when its label alone does not say what it acts on, as in a row; it starts
   * with the visible label. Dropped while waiting, so the pending sentence is read.
   */
  accessibleLabel?: string
  /**
   * The way back, as a link, drawn before the submit. `hasFocus` where focus starts on it, so
   * Enter on arrival sends nothing. A write with no answer leads where it leads. It carries
   * `DialogCancel`'s mark, so Esc in a `Dialog` presses it; the locked button the wait draws in
   * its place does not.
   */
  cancel?: { hasFocus?: boolean; href: string; label: string }
  /**
   * The label for while the form's field `field` holds other than `stored`, compared as a name is
   * stored (NFC, trimmed), switched while typing. `drawn` is what the server drew into the field,
   * so the first render picks the same label.
   */
  changedLabel?: { drawn: string; field: string; label: string; stored: string }
  /**
   * As `Button`'s: the label stays and the spinner stands at the button's edge, for a submit beside
   * its field. Only the status line says `pendingLabel` then.
   */
  isLabelKept?: boolean
  /**
   * Locked while every field and choice of its form holds what the server drew, as _Uložit
   * změnu_ after a sent vote (Schůzky's `13d`); the first change unlocks it. Without the browser
   * runtime it stays usable.
   */
  isLockedUntilChange?: boolean
  label: string
  /** What the submit says while its form is on its way, `Odesílá se e-mail…`. */
  pendingLabel: string
  /**
   * `sm` in a dialog's row and beside a link, `full-width` under a page's form, `md` beside a line
   * under a page's form (Schůzky's _Odeslat hlas_, `13a`).
   */
  size?: 'full-width' | 'md' | 'sm'
  /** As `Button`'s: `danger` for a dialog that removes or refuses. */
  tone?: ButtonTone
  /** As `Button`'s: `solid` in a dialog, `outline` in a `Callout`, `ghost` beside a link. */
  variant?: ButtonVariant
}

const SCOPE_ATTRIBUTE = 'data-pending-scope'
const LOCK_ATTRIBUTE = 'data-pending-lock'
/**
 * Set on the scope from the press until the wait ends, so no form in it sends a second time. A
 * page may show by it what it says only while its form is on the way.
 */
export const PENDING_SENT_ATTRIBUTE = 'data-pending-sent'
/**
 * Dispatched on the scope, bubbling, as a `CustomEvent<boolean>`: `true` when a submit of it
 * starts to wait, `false` when the wait ends. The scope's other submits lock on it, and an island
 * around the submit follows the wait with it instead of a timer of its own.
 */
export const PENDING_WAIT_EVENT = 'vdm:pending-wait'

/**
 * Spread onto the element a wait covers as one, when it holds more than the submit's own form:
 * a card with two forms and a link (Žádosti's `10b`). Every form in it waits with the one sent,
 * its other submits locked without a spinner, its fields read-only. Without it the wait covers
 * the submit's form.
 */
export const PENDING_SCOPE_MARK = { [SCOPE_ATTRIBUTE]: '' }

/**
 * Spread onto a link inside the scope that the wait locks in its place: the same word, no `href`,
 * `aria-disabled`, as a locked button (Žádosti's `10b`, _Opravit údaje_). With `pendingLockStyle`.
 */
export const PENDING_LOCK_MARK = { [LOCK_ATTRIBUTE]: '' }

/** The look of a link `PENDING_LOCK_MARK` locks: a locked button's (`buttonStyle`'s `:disabled`). */
export const pendingLockStyle = css({
  '&[aria-disabled="true"]': { cursor: 'not-allowed', opacity: 0.5 },
})

/** As an app stores a name: a change of case or of the spaces inside counts, around it not. */
function differs(stored: string, typed: string): boolean {
  return typed.normalize('NFC').trim() !== stored
}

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
 * The scope's choices. A radio or a checkbox has no read-only state, so the wait marks it
 * `aria-disabled` and refuses every change to it instead, keeping its focus as a read-only field
 * does. The design system draws a choice locked by that attribute.
 */
function choiceFields(scope: Element): HTMLInputElement[] {
  return [
    ...scope.querySelectorAll<HTMLInputElement>('input[type="radio"], input[type="checkbox"]'),
  ].filter((field) => !field.disabled && field.getAttribute('aria-disabled') !== 'true')
}

/**
 * The scope's selects. One has no read-only state either and a disabled one would not be sent, so
 * the wait marks it `aria-disabled` with a locked field's look and keeps its list shut.
 */
function selectFields(scope: Element): HTMLSelectElement[] {
  return [...scope.querySelectorAll('select')].filter(
    (field) => !field.disabled && field.getAttribute('aria-disabled') !== 'true',
  )
}

/** Whether every field and choice of the form still holds what the server drew. */
function holdsWhatWasDrawn(form: HTMLFormElement): boolean {
  for (let element of form.elements) {
    if (element instanceof HTMLInputElement) {
      if (element.type === 'radio' || element.type === 'checkbox') {
        if (element.checked !== element.defaultChecked) return false
      } else if (element.value !== element.defaultValue) {
        return false
      }
    } else if (element instanceof HTMLTextAreaElement) {
      if (element.value !== element.defaultValue) return false
    } else if (element instanceof HTMLSelectElement) {
      for (let option of element.options) {
        if (option.selected !== option.defaultSelected) return false
      }
    }
  }
  return true
}

/* The keys that move a radio group's choice without a click. */
const CHOICE_KEYS = new Set(['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp'])

/**
 * The submit of a form whose answer takes seconds, as the design system's `Dialog` waits
 * (09150jo4): from `WAIT_DELAY_MS` after the submit until the page stands again, the submit shows
 * the spinner and `pendingLabel` and is locked, _Zpět_ is a locked button in its link's place,
 * and the form's fields are read-only, marked `data-locked` for their look, and its choices and
 * selects refuse a change, since what was sent is what they held. A click from the submit on sends
 * nothing a second time: the runtime would take it as a new page change that replaces the first.
 * A submit the page's own handler cancels starts nothing. Inside `PENDING_SCOPE_MARK` all of that
 * covers the scope (Žádosti's `10b`).
 *
 * The wait ends at `reloadComplete`, which also comes after an answer that draws the same form in
 * place, as soon as another page change replaces the write, or when the browser brings the page
 * back from its cache, or when the submit itself is drawn no more. Without the browser runtime it
 * is an ordinary form and the browser shows the wait.
 *
 * Its status line is `vdm-sr-only`, absolute: a `Table` holds it while it scrolls sideways, and
 * inside any other container that scrolls sideways the submit's parent needs `position: relative`.
 */
export const PendingSubmit = clientEntry(
  import.meta.url,
  function PendingSubmit(handle: Handle<PendingSubmitProps>) {
    let isSent = false
    let isWaiting = false
    /* Another submit of the scope waits: this one is locked, without a spinner. */
    let isLockedByOther = false
    /* `changedLabel`'s field differs from what is stored; `null` until the first keystroke. */
    let isChanged: boolean | null = null
    /* `isLockedUntilChange`'s form holds what the server drew; known only in the browser. */
    let isUnchanged = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let form: HTMLFormElement | null = null
    let scope: Element | null = null
    let lockedFields: (HTMLInputElement | HTMLTextAreaElement)[] = []
    let lockedChoices: HTMLInputElement[] = []
    let lockedSelects: HTMLSelectElement[] = []
    /* Ends the refusal of a change to a locked choice. */
    let choicesLock: AbortController | null = null
    let lockedLinks: { href: string; link: HTMLAnchorElement }[] = []
    /* Gone in the middle of a wait, when the answer draws the form without this submit: what
       holds it is told the wait ended, and the scope may send again. After the redraw that
       removed it, so an island that holds it can redraw too. */
    handle.signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        if (isSent) scope?.removeAttribute(PENDING_SENT_ATTRIBUTE)
        if (isWaiting) queueMicrotask(unlock)
      },
      { once: true },
    )

    /* The fields and the links sit outside this island, in the page's own markup, so the wait
       reaches them through the scope; it gives back only what it locked. */
    function lock(): void {
      if (scope === null) return
      lockedFields = typedFields(scope).filter((field) => !field.readOnly)
      for (let field of lockedFields) {
        field.readOnly = true
        field.setAttribute('data-locked', '')
      }
      lockedChoices = choiceFields(scope)
      for (let choice of lockedChoices) choice.setAttribute('aria-disabled', 'true')
      lockedSelects = selectFields(scope)
      for (let select of lockedSelects) {
        select.setAttribute('aria-disabled', 'true')
        select.setAttribute('data-locked', '')
      }
      choicesLock = new AbortController()
      /* In the capture phase, before the page's own handlers: a click on the choice or its label,
         Space included, and an arrow in a radio group change nothing while the wait lasts. */
      let refuse = (event: Event): void => {
        let target = event.target
        if (target instanceof HTMLSelectElement && lockedSelects.includes(target)) {
          if (!(event instanceof KeyboardEvent) || isRefusedByLockedSelect(event)) {
            event.preventDefault()
          }
          return
        }
        if (!(target instanceof HTMLInputElement) || !lockedChoices.includes(target)) return
        if (
          event instanceof KeyboardEvent &&
          (target.type !== 'radio' || !CHOICE_KEYS.has(event.key))
        )
          return
        event.preventDefault()
      }
      scope.addEventListener('click', refuse, { capture: true, signal: choicesLock.signal })
      scope.addEventListener('keydown', refuse, { capture: true, signal: choicesLock.signal })
      /* A select opens on the press, before the click. */
      scope.addEventListener(
        'mousedown',
        (event) => {
          if (event.target instanceof HTMLSelectElement) refuse(event)
        },
        { capture: true, signal: choicesLock.signal },
      )
      lockedLinks = [
        ...scope.querySelectorAll<HTMLAnchorElement>(`a[${LOCK_ATTRIBUTE}][href]`),
      ].map((link) => ({ href: link.getAttribute('href') ?? '', link }))
      for (let { link } of lockedLinks) {
        link.removeAttribute('href')
        link.setAttribute('aria-disabled', 'true')
      }
      scope.dispatchEvent(new CustomEvent(PENDING_WAIT_EVENT, { bubbles: true, detail: true }))
    }

    function unlock(): void {
      for (let field of lockedFields) {
        field.readOnly = false
        field.removeAttribute('data-locked')
      }
      lockedFields = []
      choicesLock?.abort()
      choicesLock = null
      for (let choice of lockedChoices) choice.removeAttribute('aria-disabled')
      lockedChoices = []
      for (let select of lockedSelects) {
        select.removeAttribute('aria-disabled')
        select.removeAttribute('data-locked')
      }
      lockedSelects = []
      for (let { href, link } of lockedLinks) {
        link.setAttribute('href', href)
        link.removeAttribute('aria-disabled')
      }
      lockedLinks = []
      scope?.dispatchEvent(new CustomEvent(PENDING_WAIT_EVENT, { bubbles: true, detail: false }))
    }

    function end(): void {
      clearTimeout(timer)
      if (!isSent) return
      isSent = false
      scope?.removeAttribute(PENDING_SENT_ATTRIBUTE)
      if (!isWaiting) return
      unlock()
      isWaiting = false
      handle.update()
    }

    watchOwnWaitEnd(handle, { end, form: () => form })

    /* Read again after every change and every redraw, which may draw new defaults. */
    function checkUnchanged(): void {
      let next =
        handle.props.isLockedUntilChange === true && form !== null && holdsWhatWasDrawn(form)
      if (next === isUnchanged) return
      isUnchanged = next
      handle.update()
    }

    return () => {
      let {
        accessibleLabel,
        cancel,
        changedLabel,
        isLabelKept,
        isLockedUntilChange,
        label,
        pendingLabel,
        size = 'sm',
        tone,
        variant,
      } = handle.props
      let shownLabel =
        changedLabel !== undefined &&
        (isChanged ?? differs(changedLabel.stored, changedLabel.drawn))
          ? changedLabel.label
          : label
      if (form !== null && (isLockedUntilChange === true || isUnchanged)) {
        queueMicrotask(checkUnchanged)
      }

      return (
        <>
          {cancel === undefined ? null : isWaiting ? (
            <Button disabled size="sm" variant="ghost">
              {cancel.label}
            </Button>
          ) : (
            <ButtonLink
              autofocus={cancel.hasFocus === true}
              href={cancel.href}
              {...DIALOG_CANCEL_MARK}
              size="sm"
              variant="ghost"
            >
              {cancel.label}
            </ButtonLink>
          )}
          <Button
            aria-label={isWaiting ? undefined : accessibleLabel}
            disabled={isLockedByOther || (isUnchanged && !isWaiting)}
            isFullWidth={size === 'full-width'}
            isLabelKept={isLabelKept}
            isPending={isWaiting}
            mix={ref((node, signal) => {
              form = (node as HTMLButtonElement).form
              /* Found at the press: when `ref` runs, the island may not stand in the page yet. */
              let scopeOf = (): Element | null => node.closest(`[${SCOPE_ATTRIBUTE}]`) ?? form
              /* On `document`, bubbling, so it runs after the page's own handlers of the form: a
                 submit one of them cancelled (a failed check in the browser) starts no wait and
                 does not count as sent. Cancelling a second submit here still works, since the
                 runtime reads `defaultPrevented` only after the dispatch. */
              document.addEventListener(
                'submit',
                (event) => {
                  if (form === null || event.target !== form || event.defaultPrevented) return
                  scope = scopeOf()
                  if (isSent || scope?.hasAttribute(PENDING_SENT_ATTRIBUTE) === true) {
                    event.preventDefault()
                    return
                  }
                  isSent = true
                  scope?.setAttribute(PENDING_SENT_ATTRIBUTE, '')
                  timer = setTimeout(() => {
                    isWaiting = true
                    lock()
                    handle.update()
                  }, WAIT_DELAY_MS)
                },
                { signal },
              )
              queueMicrotask(checkUnchanged)
              form?.addEventListener('change', checkUnchanged, { signal })
              form?.addEventListener('input', checkUnchanged, { signal })
              form?.addEventListener(
                'input',
                (event) => {
                  let changedLabel = handle.props.changedLabel
                  let field = event.target
                  if (
                    changedLabel === undefined ||
                    !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) ||
                    field.name !== changedLabel.field
                  ) {
                    return
                  }
                  let next = differs(changedLabel.stored, field.value)
                  if (next === isChanged) return
                  isChanged = next
                  handle.update()
                },
                { signal },
              )
              document.addEventListener(
                PENDING_WAIT_EVENT,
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
            pendingLabel={pendingLabel}
            size={size === 'full-width' ? 'md' : size}
            tone={tone}
            type="submit"
            variant={variant}
            {...OWN_WAIT_MARK}
            {...(cancel === undefined ? {} : returnMark(cancel.href))}
          >
            {shownLabel}
          </Button>
          {/* The locked submit loses focus, so the wait is said here. */}
          <span class="vdm-sr-only" role="status">
            {isWaiting ? pendingLabel : ''}
          </span>
        </>
      )
    }
  },
)
