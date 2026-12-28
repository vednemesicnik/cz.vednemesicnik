import { getContext } from 'remix/middleware/async-context'
import { createContextKey } from 'remix/router'
import type { RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import { css, unsafeHTML } from 'remix/component'

/**
 * The banner that belongs to the arrival rather than to the screen it lands on.
 *
 * Every other banner in the app is computed: `Layout`'s slot reports the record, and
 * `screen-banner/component.tsx` reports what the browser found out where the reader stood.
 * This one is neither. It is left behind by the request *before* this one, waits in the
 * session, and is read exactly once — the mechanism `flashToast` uses, with the other shape.
 * `9g`, *Odložit se dá i banner, ne jen toast*: *„vrátí člověka zpátky na detail a hlášku
 * odloží do session — stejným mechanismem, jakým se odkládá toast, jen s druhým tvarem."*
 *
 * ## Why not a toast, when it travels like one
 *
 * Because it carries the only way out. `Navigace a hlášky → Toast` retired exactly this shape —
 * *„chyba má jiné místo — banner … nebo věta pod prvkem"* — and a toast takes itself away
 * after five seconds, which would take *Zkusit znovu* with it. A message that closes itself
 * along with the single button that fixes the problem is worse than no message.
 *
 * ## The two departures, both deliberate
 *
 * `Navigace a hlášky → Banner` names them: this is the only banner **not computed from state**, and
 * the only one with a **✕**. Both fall out of the same asymmetry — a successful retry answers
 * with the file and never repaints the page, so nothing would take the banner down. It goes by
 * itself on the next load of the screen, because it was read out of the session on this one,
 * and the ✕ covers the gap in between. Nothing about having been closed is stored: there is no
 * state here to keep, which is why the other banners cannot be closed at all.
 */

const ARRIVAL_KEY = 'arrival-banner'

/** What waits in the session. The same shape as `Toast`, for the same reason it has one. */
export type ArrivalNotice = {
  /** Where the one action leads — for the failed download, the address that just failed. */
  href?: string
  /** The action's words. Only meaningful beside `href`. */
  label?: string
  message: string
}

type FlashSession = {
  flash?: (key: string, value: string) => void
  get?: (key: string) => unknown
  unset?: (key: string) => void
}

/**
 * Leaves the banner for the page the browser is about to be redirected to.
 *
 * Silently does nothing without a session, the way `flashToast` does: a report that fails to
 * be filed is a smaller loss than a refusal that throws on its way to reporting itself.
 */
export function flashArrivalNotice(
  context: { get: RequestContext['get'] },
  notice: ArrivalNotice,
): void {
  let session = context.get(Session) as FlashSession | undefined
  session?.flash?.(ARRIVAL_KEY, JSON.stringify(notice))
}

/**
 * Where the banner waits between being read out of the session and being drawn.
 *
 * Read before the response is built rather than while it is drawn, for the reason spelled out
 * in `toast.tsx`: the page renders as a stream, so an `unset` during rendering can land after
 * the session has already been written back — and a banner that fails to clear itself is a
 * banner on every page for ever.
 */
export const Arrival = createContextKey<ArrivalNotice | undefined>()

/** Reads the waiting banner and clears it, so the next load of the screen is clean. */
export function takeArrivalNotice(context: {
  get: RequestContext['get']
}): ArrivalNotice | undefined {
  let session = context.get(Session) as FlashSession | undefined
  let raw = session?.get?.(ARRIVAL_KEY)
  session?.unset?.(ARRIVAL_KEY)

  if (typeof raw !== 'string') return undefined

  try {
    return JSON.parse(raw) as ArrivalNotice
  } catch {
    // A message nobody can parse is a message nobody needed.
    return undefined
  }
}

/*
 * `7k`'s fourth shape. The drawing writes the ramp — `--color-rose-100`, `-800`, `-600` — and
 * the roles are what the app may say: a primitive is one colour in both schemes, so citing one
 * stops the theme at this element's edge. `tokens.test.ts` enforces it.
 *
 * The left line rather than a border on all four sides is the dividing line `04 Navigace a hlášky` draws
 * between the two kinds: *„Souhrn chyb je ohraničený rámečkem, jednověté bannery nese levá
 * linka."* That is why this does not reuse `public/banner.ts`, which is the framed one.
 */
const noticeStyle = css({
  alignItems: 'center',
  background: 'var(--color-danger-fill)',
  borderLeft: '3px solid var(--color-danger-solid)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '12px',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '18px',
  padding: '12px 15px',

  /* `display: flex` beats the attribute on its own, so the ✕ needs this to take it away. */
  '&[hidden]': {
    display: 'none',
  },
})

/*
 * Underlined rather than accent-coloured, and it is a rule rather than this banner's taste:
 * `Navigace a hlášky → Banner`, *„na tónované ploše akcent použít nelze, takže znamením je
 * podtržení"*. The accent word without an underline belongs to the grey banner, whose surface
 * is neutral.
 */
const actionStyle = css({
  color: 'inherit',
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
  opacity: 0.6,
  padding: '0 0 0 4px',

  '&:hover': {
    opacity: 1,
  },
})

/*
 * Closing, and nothing else — no timer, because `7k` forbids one: *„Časovač nemá: Zkusit znovu
 * vede na tutéž adresu a musí zůstat po ruce."* That is the single line by which this differs
 * from `toast.tsx`'s script, which is why the two are not shared: what they have in common is
 * one `addEventListener`, and what they disagree about is the whole reason each exists.
 *
 * Everything it needs it reads off the element, so no value is ever part of this source.
 */
const BEHAVIOUR = `<script>(function(){
var b=document.querySelector("[data-arrival-banner]");
if(!b)return;
var c=b.querySelector("[data-arrival-banner-close]");
if(c)c.addEventListener("click",function(){b.hidden=true})
})()</script>`

/**
 * Draws whatever the middleware found, wherever the layout puts it.
 *
 * It asks for the notice rather than being handed it, for the reason `ToastStack` does: the
 * alternative was a prop threaded from the one controller that defers one, through every page,
 * into the layout — for something no page has an opinion about.
 *
 * No live region. Unlike `ScreenBanner`, this arrives with the document rather than appearing
 * in a page that is already standing, so there is nothing for a region to announce late.
 */
export function ArrivalBanner() {
  return () => {
    let notice = getContext().get(Arrival)
    if (notice === undefined) return null

    return (
      <>
        <div data-arrival-banner mix={noticeStyle}>
          <span>{notice.message}</span>
          {notice.href === undefined || notice.label === undefined ? null : (
            <a href={notice.href} mix={actionStyle}>
              {notice.label}
            </a>
          )}
          <button aria-label="Zavřít" data-arrival-banner-close mix={closeStyle} type="button">
            ✕
          </button>
        </div>
        <div hidden innerHTML={unsafeHTML(BEHAVIOUR)} />
      </>
    )
  }
}
