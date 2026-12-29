import type { Handle } from 'remix/component'
import { css, unsafeHTML } from 'remix/component'

/**
 * The offer to put a corrected e-mail address on the customer's card.
 *
 * ## When it appears
 *
 * Only once the address has actually been **changed in this window** — not merely
 * because it differs from the card. `5a` lets a one-off address be typed onto a single
 * invoice on purpose, and it arrives here as the field's starting value; offering to
 * write that deliberate exception back onto the card, ticked in advance and without
 * anybody touching the field, would quietly undo it.
 *
 * That is a fact about what somebody typed, so the server cannot decide it while
 * rendering — this is the one row on these screens that needs a script. The condition is
 * re-checked on submit, which is what actually protects the card: with the script blocked
 * the row stays hidden and nothing is written, which is the safe way round.
 *
 * ## Why the values travel as `data-` attributes
 *
 * Because the alternative is a stored cross-site scripting hole. Interpolating them into
 * the script body with `JSON.stringify` looks safe and is not: it escapes for *JavaScript*
 * and the browser is parsing *HTML* first, so an address containing `</script>` closes the
 * element early and everything after it is markup. Both values here are typed by a person
 * — the invoice's delivery address and the customer's own — so that is reachable, and one
 * editor could leave it for the next.
 *
 * Attributes go through the renderer's ordinary HTML escaping, so the script body ends up
 * a constant with nothing interpolated into it at all.
 */

const rowStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '9px',
  lineHeight: 'var(--line-height-xs)',

  /*
   * `display: flex` above outranks the browser's own `[hidden] { display: none }`, so
   * without this the row is hidden in name only: the property is set, the attribute is
   * there, and it is still on screen. Any styled element that means to honour `hidden`
   * has to say so itself.
   */
  '&[hidden]': {
    display: 'none',
  },
})

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

/** Reads everything it needs off the row, so no value is ever part of this source. */
const TOGGLE = `<script>(function(){
var r=document.getElementById("save-to-customer");
if(!r)return;
var f=document.getElementById(r.getAttribute("data-field"));
if(!f)return;
var o=r.getAttribute("data-opened"),c=r.getAttribute("data-card");
function t(){var v=f.value.trim();r.hidden=v===""||v===o||v===c}
f.addEventListener("input",t);t()
})()</script>`

export type SaveToCustomerProps = {
  /** The address on the customer's card — the one the offer would replace. */
  cardEmail: string
  /** `id` of the address input this watches. */
  field: string
  /** The address the form opened with, which is what "changed" is measured against. */
  openedWith: string
}

export function SaveToCustomer(handle: Handle<SaveToCustomerProps>) {
  return () => {
    let { cardEmail, field, openedWith } = handle.props

    return (
      <>
        {/*
          Ticked in advance because a wrong address is almost always permanently wrong,
          and it names the address it would replace: on the ordinary send screen there is
          no red band saying the old one failed, so a silent pre-ticked overwrite could
          let a one-off to a colleague evict the bookkeeper's good address unannounced.
        */}
        <label
          data-card={cardEmail}
          data-field={field}
          data-opened={openedWith}
          hidden
          id="save-to-customer"
          mix={rowStyle}
        >
          <input checked name="saveToCustomer" type="checkbox" value="yes" />
          <span>
            Uložit novou adresu i u odběratele{' '}
            <span mix={mutedStyle}>
              nahradí <span class="num">{cardEmail}</span>
            </span>
          </span>
        </label>
        <div hidden innerHTML={unsafeHTML(TOGGLE)} />
      </>
    )
  }
}
