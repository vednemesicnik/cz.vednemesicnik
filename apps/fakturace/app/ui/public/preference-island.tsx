import type { Handle, SerializableProps } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'

import { couldNotSave } from './preference-message.ts'

/**
 * A named preference as buttons that each post themselves, hydrated so that choosing one
 * does not reload the page.
 *
 * Without this the switch is a plain form: POST, 303, and the browser fetches the screen
 * again. That is correct and it is the fallback, but it costs two things. On the account it
 * costs the scroll position, and changing a colour is not a good reason to lose your place.
 * On Fakturace it costs more: `9a` stands QR platba **below** `Uložit` and outside the form,
 * so a navigation there would throw away whatever is typed and unsaved in the fields above
 * it. A fetch that does not navigate is what makes that arrangement safe to draw.
 *
 * So the click paints first and posts second. For the theme that painting is literal —
 * `data-theme` on `<html>`, the same attribute the server writes, a round trip earlier;
 * for every other preference the button's own position is the whole of it.
 *
 * **Without JavaScript nothing here happens and the form submits as a form.** That is the
 * point of hydrating the buttons rather than replacing them: the fallback is not a second
 * implementation, it is the absence of this one.
 *
 * ## Why a frame is not the shape here
 *
 * A named frame reloading itself is the runtime's own answer to "repaint without navigating",
 * and it is the wrong one for a switch. `resolve-frame.ts` renders every HTML answer whatever
 * its status, so `requireEditor()` bouncing an expired session to the sign-in page would
 * render as a page and the switch would have no way to know that nothing was stored. `9g`
 * makes the position the whole confirmation, which means the position has to be able to be
 * wrong — and the `204` is what leaves exactly one shape that means success. The collapsing
 * below is the second reason: a frame navigation has no notion of one request at a time.
 */

const groupStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: '10px',
  display: 'inline-flex',
  gap: '2px',
  /* Pushed to the right edge of its row, so stacked preferences line their segments up with
     each other however long the labels on the left run — which is how `9i` draws them. */
  marginLeft: 'auto',
  padding: '3px',
})

const optionStyle = css({
  background: 'none',
  border: 0,
  borderRadius: '7px',
  color: 'var(--color-neutral-700)',
  cursor: 'pointer',
  display: 'inline-flex',
  font: 'inherit',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  padding: '5px 11px',
  whiteSpace: 'nowrap',

  '&:hover': {
    background: 'var(--color-hover-quiet)',
    color: 'var(--color-text)',
  },

  '&[aria-pressed="true"]': {
    background: 'var(--color-surface-raised)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-text)',
  },

  '&[aria-pressed="true"]:hover': {
    background: 'var(--color-surface-raised)',
  },
})

/* `9g` puts the failure of a single control beside it — never a toast, which would
   outlive nothing and disappear before the wrong colour did. Same size as an error under a
   field, and right-aligned because the spec aligns the sentence with what it belongs to:
   under a field left, under a switch right. `--color-danger-ink` rather than the literal
   rose-800 the spec writes — the design has no dark theme, and this token is that value
   in light.

   One slot with `previewStyle` below it: where a switch draws a specimen, the sentence takes
   that specimen's place rather than standing under it, so a refused save costs the block no
   height. */
const errorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '6px 0 0',
  textAlign: 'end',
  width: '100%',
})

/* The line the choice will print, in the composition the sheet gives it: the word muted, the
   name in bold (`invoice-sheet.tsx`, the signature band). The rung is the nearest one to both
   the drawing and the sheet's own 9.75 pt, which is `xs` — and one above the sentence that
   replaces it, because a specimen is not a footnote. */
const previewStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '7px',
  justifyContent: 'flex-end',
  lineHeight: 'var(--line-height-xs)',
  margin: '6px 0 0',
  width: '100%',
})

const previewWordStyle = css({ color: 'var(--color-ink-soft)' })

const previewNameStyle = css({ fontWeight: 600 })

export type PreferenceOption = { label: string; value: string }

/**
 * The attribute the server would have written, written here instead.
 *
 * "Podle systému" removes it rather than setting a third value: `color-scheme: light dark`
 * in the token sheet means an absent attribute already follows the OS, and follows it live.
 */
function paintTheme(value: string): void {
  let root = document.documentElement

  if (value === 'light' || value === 'dark') root.dataset.theme = value
  else delete root.dataset.theme
}

interface PreferenceIslandProps extends SerializableProps {
  /** The value one of `options` carries; whatever the server last confirmed. */
  current: string
  /** Where the value holds, for a switch whose label lends no subject — *na dokladu*. */
  holds?: string
  options: PreferenceOption[]
  /** The whitelisted key `preference` dispatches on — `theme`, `qr`. */
  preference: string
  /** The name the chosen word stands in front of, on a switch that shows what it will print. */
  previewName?: string
  /** The preference's name in the accusative, for the sentence a refused save leaves. */
  subject?: string
}

export const PreferenceIsland = clientEntry(
  import.meta.url,
  function PreferenceIsland(handle: Handle<PreferenceIslandProps>) {
    let { holds, options, preference, previewName, subject } = handle.props
    let chosen = handle.props.current
    let error: string | undefined

    /*
     * One request at a time, and the clicks in between are collapsed.
     *
     * Two POSTs in flight can reach the action in the order they were sent and still be
     * *processed* the other way round, which leaves the cookie holding one colour and the
     * switch showing the other. Nothing on the client can order them: aborting the older
     * one does not un-run it, because a fetch that is abandoned is not a request that was
     * withdrawn — the server may already have written the cookie.
     *
     * So the client never has two. While one is in flight, a click only records what the
     * person now wants; when the answer lands, whatever they last asked for is sent, once.
     * Ten clicks are at most two requests, and the last of them is always the one the
     * cookie ends on.
     */
    let confirmed = handle.props.current
    let sending = false
    let wanted: string | null = null

    function send(form: HTMLFormElement, value: string): void {
      sending = true

      let body = new FormData(form)
      body.set('value', value)

      /*
       * `Accept` asks the action for the answer this caller can actually use: the colour
       * is already painted, so `204` and nothing else. The form's own submit still gets
       * the redirect it needs.
       *
       * `manual` is what makes that answer worth asking for. Every failure this can have
       * — an expired session bounced to sign-in, a rejected token — is a redirect, and a
       * followed redirect ends in a page that reports `ok`. Declining to follow leaves
       * exactly one shape that means success, and everything else lands in `catch`.
       */
      fetch(form.action, {
        body,
        headers: { Accept: 'application/json' },
        method: 'POST',
        redirect: 'manual',
      })
        .then((response) => {
          if (!response.ok) throw new Error(String(response.status))
          confirmed = value
        })
        .catch(() => {})
        .finally(() => {
          sending = false

          let next = wanted
          wanted = null

          // Clicked while this was in the air: sent now, and only the last of them.
          if (next !== null && next !== confirmed) {
            send(form, next)
            return
          }

          /*
           * Nothing left to try, so the switch has to stop showing a hope. `9g` makes its
           * position the whole confirmation, which means the position must be what the
           * server took — and when it is not, the reason belongs beside the control, never
           * in a toast that would outlive nothing.
           *
           * Derived rather than flagged: whatever was attempted and did not become
           * `confirmed` is exactly what failed, however many attempts ago that was.
           */
          if (chosen !== confirmed) {
            chosen = confirmed
            if (preference === 'theme') paintTheme(confirmed)
            error = couldNotSave({ holds, subject }, options, confirmed)
          }

          handle.update()
        })
    }

    function choose(button: HTMLButtonElement, form: HTMLFormElement): void {
      chosen = button.value
      error = undefined
      if (preference === 'theme') paintTheme(chosen)
      handle.update()

      if (sending) wanted = button.value
      else send(form, button.value)
    }

    return () => (
      <>
        <div mix={groupStyle}>
          {options.map((option) => (
            <button
              aria-pressed={chosen === option.value ? 'true' : 'false'}
              key={option.value}
              mix={[
                optionStyle,
                on('click', (event) => {
                  let form = event.currentTarget.form
                  /* No form to read the token out of — let the browser do whatever it
                     would have done, rather than swallowing the click. */
                  if (form === null) return

                  event.preventDefault()
                  choose(event.currentTarget, form)
                }),
              ]}
              name="value"
              type="submit"
              value={option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
        {error !== undefined ? (
          <p mix={errorStyle} role="alert">
            {error}
          </p>
        ) : previewName === undefined ? null : (
          <p mix={previewStyle}>
            <span mix={previewWordStyle}>{chosen}:</span>
            <span mix={previewNameStyle}>{previewName}</span>
          </p>
        )}
      </>
    )
  },
)
