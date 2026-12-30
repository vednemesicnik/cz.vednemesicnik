import { getContext } from 'remix/middleware/async-context'
import { createContextKey } from 'remix/router'
import type { RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import { css, unsafeHTML } from 'remix/component'

/**
 * The one-line report of something the screen you land on cannot show you.
 *
 * `9g` draws it: bottom left, at most three stacked, a coloured left edge and nothing
 * else in colour, one optional action. Success disappears after five seconds, a failure
 * stays until it is closed. Never a sound, never a modal.
 *
 * ## When there is one at all
 *
 * Not after every action — after the ones whose **result is not visible where you end
 * up**. Sending an invoice redirects to its detail, where the tag, the time and the
 * address are all on the page and stay there; a sentence that vanishes in five seconds
 * would be a worse record of the same fact, said a third time. Deleting a draft ends on
 * the list with the row simply gone, and an absence is not evidence — that one needs
 * saying.
 *
 * The test is the **outcome of the particular action, not its name**: were "save" ever
 * to end on the form rather than the detail, it would become the same case as Nastavení
 * and earn one, without this rule having to be rewritten.
 *
 * ## Why it survives a redirect
 *
 * Every action here answers with POST-redirect-GET, so the page that reports the outcome
 * is not the one that performed it. The message therefore waits in the session and is
 * read exactly once — the same mechanism the sign-in refusal already uses.
 */

const TOAST_KEY = 'toast'

/**
 * A completion, or with `tone: 'error'` a failure the person could not see happen: a change in
 * Settings refused because its sender no longer administers, reported on the page they are sent to.
 *
 * The server kit's Settings steps leave the same shape under the same key
 * (`@vednemesicnik/server-kit/page-toast.server.ts`), so their reports are drawn here too.
 */
export type Toast = {
  /** Where the one optional action leads. Absent when the page is already the place. */
  href?: string
  /** The action's words. Only meaningful beside `href`. */
  label?: string
  message: string
  tone?: 'error' | 'neutral'
}

type FlashSession = {
  flash?: (key: string, value: unknown) => void
  get?: (key: string) => unknown
  unset?: (key: string) => void
}

/**
 * Leaves a message for the page the browser is about to be sent to.
 *
 * Silently does nothing without a session, which is the right failure: a missing toast
 * is a smaller loss than an action that refuses to complete because it could not boast
 * about itself.
 */
export function flashToast(context: { get: RequestContext['get'] }, toast: Toast): void {
  let session = context.get(Session) as FlashSession | undefined
  session?.flash?.(TOAST_KEY, toast)
}

/**
 * Where the message waits between being read out of the session and being drawn.
 *
 * It has to be read **before the response is built**, not while it is being drawn: the
 * page renders as a stream, so an `unset` during rendering can happen after the session
 * has already been written back — and a toast that fails to clear itself is a toast that
 * appears on every page for ever.
 */
export const Toasts = createContextKey<readonly Toast[]>()

function isToast(value: unknown): value is Toast {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { message?: unknown }).message === 'string'
  )
}

/** Reads the waiting message and clears it, so a reload does not repeat it. */
export function takeToast(context: { get: RequestContext['get'] }): Toast | undefined {
  let session = context.get(Session) as FlashSession | undefined
  let stored = session?.get?.(TOAST_KEY)
  session?.unset?.(TOAST_KEY)

  return isToast(stored) ? stored : undefined
}

const stackStyle = css({
  bottom: '18px',
  display: 'flex',
  flexDirection: 'column',
  gap: '9px',
  left: '18px',
  position: 'fixed',
  // Above the page, below nothing: `9g` is explicit that a toast never blocks.
  zIndex: 40,
})

const toastStyle = css({
  alignItems: 'center',
  background: 'var(--color-notice-bg)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-lg)',
  color: 'var(--color-notice-ink)',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  gap: '11px',
  maxWidth: '420px',
  padding: '12px 14px',

  '&[hidden]': {
    display: 'none',
  },
})

/* The only colour on it, and all that tells a failure from a completion at a glance. */
const dotStyle = css({
  background: 'var(--color-ok-solid)',
  borderRadius: '50%',
  flex: 'none',
  height: '7px',
  width: '7px',

  '[data-tone="error"] > &': { background: 'var(--color-danger-solid)' },
})

const actionStyle = css({
  color: 'var(--color-notice-ink)',
  marginLeft: 'auto',
  textDecoration: 'underline',
  whiteSpace: 'nowrap',
})

const closeStyle = css({
  background: 'none',
  border: 'none',
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  marginLeft: 'auto',
  opacity: 0.6,
  padding: '0 0 0 4px',

  '&:hover': {
    opacity: 1,
  },
})

/**
 * Closing, and the five seconds after which a completion goes by itself; a failure stays.
 *
 * The one script this component cannot do without: a toast has to be able to disappear,
 * and there is no later request for the server to do it in. Everything it needs it reads
 * off the element, so no value is ever part of this source — see `save-to-customer.tsx`
 * for the same rule and why it matters.
 */
const BEHAVIOUR = `<script>(function(){
var t=document.querySelectorAll("[data-toast]");
for(var i=0;i<t.length;i++){(function(el){
var c=el.querySelector("[data-toast-close]");
if(c)c.addEventListener("click",function(){el.hidden=true});
if(el.dataset.tone!=="error")setTimeout(function(){el.hidden=true},5000)
})(t[i])}
})()</script>`

/**
 * Draws whatever the middleware found, wherever the layout puts it.
 *
 * It asks for the messages rather than being handed them, for the reason `CsrfField`
 * does: the alternative was a `toasts` prop threaded from every controller through every
 * page into the layout, for something no page has an opinion about.
 */
export function ToastStack() {
  return () => {
    let toasts = getContext().get(Toasts) ?? []
    if (toasts.length === 0) return null

    return (
      <>
        <div mix={stackStyle}>
          {toasts.slice(0, 3).map((toast, index) => (
            <div
              data-toast
              data-tone={toast.tone}
              key={index}
              mix={toastStyle}
              role={toast.tone === 'error' ? 'alert' : 'status'}
            >
              <span mix={dotStyle} />
              <span>{toast.message}</span>
              {toast.href === undefined || toast.label === undefined ? null : (
                <a href={toast.href} mix={actionStyle}>
                  {toast.label}
                </a>
              )}
              <button aria-label="Zavřít" data-toast-close mix={closeStyle} type="button">
                ✕
              </button>
            </div>
          ))}
        </div>
        <div hidden innerHTML={unsafeHTML(BEHAVIOUR)} />
      </>
    )
  }
}
