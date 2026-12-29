import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css } from 'remix/component'

import { secondaryButton } from '../../../ui/public/button.ts'
import { beginWaiting } from '../../public/waiting.ts'
import { msUntilMidnight, savedLabel } from './saved-at.ts'

/**
 * The koncept form saving itself, and the one line that says when it last did (`5e`).
 *
 * Two shapes out of one component, because the saving is an improvement and never the
 * mechanism. The server draws *Uložit jako koncept* — the submit the no-script path needs,
 * since `Náhled` refuses a form that does not validate (`6d`) and a half-written koncept
 * could then not be put down at all. Hydration takes that button away and puts the readout
 * in its place: *„uložení je věc stroje, takže se o něm mluví jednou a tiše."*
 *
 * ## What makes it write
 *
 * A field left with a value different from the one last written, which is the moment `9c`
 * (21 Vytvoření faktury) reserved for exactly this — *„opuštění pole je zadaný jinde: kdyby se
 * formulář ukládal sám, byl by to okamžik uložení."* Never a keystroke and never a timer.
 *
 * **Leaving a field is `focusout` and the body it leaves behind, not `change`.** The browser
 * raises `change` from its own record of what the field held when focus arrived, and on this
 * form that record does not survive: the islands redraw their inputs on every keystroke, so the
 * element the value was read into is not always the element it is read out of. Measured — a
 * `change` from the customer's name never reaches the form at all. Comparing the serialised
 * body instead asks the question directly and answers it the same way for a field, a row that
 * was removed and a block the register filled. `change` stays beside it for the controls that
 * change without being left: a select, a radio.
 *
 * **Leaving the page writes too**, and that is the condition the whole no-dialog decision rests
 * on: an autosave that lets the last change go *„ztrátu práce nezruší, jen ji zkrátí na
 * posledních pár sekund."* Three doors, none of them guarded — `pagehide`, a tab going hidden,
 * and the Navigation API's `navigate`, which is what a breadcrumb becomes here. The last one is
 * **observed, never intercepted**: no `beforeunload`, no router guard, no window. A catch of
 * that kind on this form is a defect against the decision of 18 Sep 2026.
 */

interface AutosaveProps extends SerializableProps {
  /** The form it watches and submits — the page's own `FORM_ID`. */
  formId: string
  /** `AUTOSAVE_INTENT`; the island cannot import the form's module. */
  intent: string
}

/** What the server answers a write with. */
type Written = {
  /** Where the form posts from now on — the koncept's own address, once it has one. */
  action: string
  savedAt: string
}

/* The quietest legible step the app has, which is where `5e` puts it: the voice of a hint under
   a field, with no icon, no tag and no colour of its own. Never green and never amber — a save
   that worked is not an event, it is the ordinary state. */
const readoutStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
})

export const AutosaveIsland = clientEntry(
  import.meta.url,
  function AutosaveIsland(handle: Handle<AutosaveProps>) {
    /** False through the server render, which is what draws the no-script submit. */
    let isRunning = false
    /** The last write's moment, and `null` until the first one — `5e` keeps the place empty. */
    let savedAt: string | null = null
    /**
     * The koncept's own address, once a write has answered with one.
     *
     * Until then a new invoice posts to the collection, and the first write is what brings the
     * row into being. {@link hold} exists for the gap between those two facts.
     */
    let action: string | null = null
    /** The body last sent, so that leaving a field unchanged writes nothing. */
    let lastWritten: string | null = null
    /** The write in the air, or `null`. One at a time. */
    let writing: Promise<Written | null> | null = null
    /** Something changed while a write was out, so another one is owed. */
    let isOwed = false
    /** The wait for the readout's own midnight, or `null` when none is owed. */
    let dayTurn: ReturnType<typeof setTimeout> | null = null

    /**
     * Re-draws the readout when the day under it changes, so a write from last night gains its
     * date rather than going on reading as this morning's (`5e`, 19 Sep 2026).
     *
     * One timer to the next midnight, re-armed after it fires — not a tick. That is the whole
     * difference from the relative form `5e` turned down: this rewrites the value at most once a
     * night and never while anyone is reading a number that is still true.
     */
    function redrawAtDayTurn(): void {
      if (dayTurn !== null) clearTimeout(dayTurn)

      dayTurn = setTimeout(() => {
        dayTurn = null
        handle.update()
        redrawAtDayTurn()
      }, msUntilMidnight(new Date()))
    }

    handle.signal.addEventListener('abort', () => {
      if (dayTurn !== null) clearTimeout(dayTurn)
    })

    function form(): HTMLFormElement | null {
      let element = document.getElementById(handle.props.formId)
      return element instanceof HTMLFormElement ? element : null
    }

    /*
     * `application/x-www-form-urlencoded` rather than the multipart `FormData` makes, because
     * the exit write goes out with `keepalive` and that has a size to stay under. The form has
     * no file input, so the string check below throws nothing away.
     */
    function body(element: HTMLFormElement): string {
      let fields = new URLSearchParams()

      for (let [name, value] of new FormData(element)) {
        if (typeof value === 'string') fields.append(name, value)
      }

      fields.set('intent', handle.props.intent)
      return fields.toString()
    }

    async function send(target: string, payload: string): Promise<Written | null> {
      /*
       * `manual`, for the reason the register lookup gives: an expired session answers with a
       * redirect to sign-in, and a followed redirect ends in a page that reports `ok`. Declining
       * to follow leaves that case its own shape — nothing was written, so the readout says
       * nothing new and the next change tries again.
       */
      let response = await fetch(target, {
        body: payload,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        method: 'POST',
        redirect: 'manual',
      }).catch(() => null)

      if (response === null || response.type === 'opaqueredirect' || !response.ok) return null

      return (await response.json()) as Written
    }

    async function write(): Promise<void> {
      if (writing !== null) {
        isOwed = true
        return
      }

      let element = form()
      if (element === null) return

      let payload = body(element)
      if (payload === lastWritten) return

      lastWritten = payload
      /* Not a submission: `Vystavit` pressed while this is out is a different act, not a second
         press, so the wait must not swallow it — the register lookup says the same of itself. */
      let endWaiting = beginWaiting(undefined, { holdsSubmissions: false })
      writing = send(element.action, payload)

      let written = await writing
      writing = null
      endWaiting()

      if (written === null) {
        /* Nothing landed, so the next change must not read as a repeat of it. */
        lastWritten = null
      } else {
        action = written.action
        element.action = written.action
        savedAt = written.savedAt
        redrawAtDayTurn()
        handle.update()
      }

      if (isOwed) {
        isOwed = false
        await write()
      }
    }

    /**
     * The last change before leaving, sent so it survives the document.
     *
     * `keepalive` rather than `fetchLater()`: that one queues a body *ahead of* the exit and
     * activates it when the page hides, so keeping it truthful would mean re-serialising the
     * form on every keystroke — and its own fallback is this call.
     *
     * Nothing is awaited and nothing is held up. A navigation that fires this leaves at the same
     * moment it would have without it.
     */
    function flush(element: HTMLFormElement): void {
      let payload = body(element)
      if (payload === lastWritten) return

      lastWritten = payload
      void fetch(action ?? element.action, {
        body: payload,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        keepalive: true,
        method: 'POST',
      }).catch(() => undefined)
    }

    /**
     * The one press this island delays, and only in the gap where letting it through would cost
     * a second koncept: a write is in the air and no address has come back, so both it and the
     * press would reach the collection and each create a row. The press is handed on the moment
     * the address lands, against the koncept that write just made.
     *
     * `dropRepeatSubmissions` lets the second one by: by then nothing is in flight and no
     * navigation is committed, so it is not read as a repeat.
     */
    function hold(element: HTMLFormElement, event: SubmitEvent): void {
      let pending = writing
      if (pending === null || action !== null) return

      event.preventDefault()
      let submitter = event.submitter
      void pending.then(() => element.requestSubmit(submitter))
    }

    function listen(element: HTMLFormElement): void {
      let signal = handle.signal

      element.addEventListener('focusout', () => void write(), { signal })
      element.addEventListener('change', () => void write(), { signal })
      element.addEventListener('submit', (event) => hold(element, event), { capture: true, signal })

      window.addEventListener('pagehide', () => flush(element), { signal })
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.visibilityState === 'hidden') flush(element)
        },
        { signal },
      )
      /* A breadcrumb here is a frame navigation, which fires no `pagehide` at all. Observed
         only — no `intercept()`, no `preventDefault()`, nothing awaited. */
      window.navigation.addEventListener('navigate', () => flush(element), { signal })
    }

    /* Runs in the browser and never on the server, which is what makes it the switch between the
       two shapes: the no-script submit is what the document carries until this fires. */
    handle.queueTask(() => {
      let element = form()
      if (element === null) return

      isRunning = true
      listen(element)
      handle.update()
    })

    return () => {
      if (!isRunning) {
        /*
         * `formnovalidate` for the reason the same button has it in the head: `Název / jméno` is
         * `required` because an invoice needs it, and a browser that refuses to submit would turn
         * that into a rule about the **koncept**, which `9c` says it is not.
         */
        return (
          <button
            form={handle.props.formId}
            formnovalidate
            mix={secondaryButton}
            name="intent"
            type="submit"
            value="save"
          >
            Uložit jako koncept
          </button>
        )
      }

      /* Empty until the first write of this sitting, including on a koncept opened again: it
         carries no *changed at* to read, and `Uloženo` without a time would claim a write that
         happened three days ago was this one. */
      return (
        <p mix={readoutStyle} role="status">
          {savedAt === null ? '' : savedLabel(savedAt, new Date())}
        </p>
      )
    }
  },
)
