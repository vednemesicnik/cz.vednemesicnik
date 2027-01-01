import type { Handle } from 'remix/component'
import { css, Fragment, unsafeHTML } from 'remix/component'

import { CsrfField } from './csrf-field.tsx'
import type { InvoiceAction } from './invoice-actions.ts'
import { secondaryButton } from './public/button.ts'
import { Divider } from './public/divider/component.tsx'
import { menuItem, menuPanel } from './public/menu-style.ts'

/**
 * The actions on an invoice in a labelled _Další akce_ dropdown on the document's own page. It
 * draws the list of `invoiceActions`, as the menu of a table row does (12b), with the primary
 * action lifted out and _Otevřít doklad_ dropped.
 *
 * ## Why `<details>` and not a menu widget
 *
 * Because it works with scripting off, and because the browser already implements
 * the parts that are easy to get wrong — focus returning to the summary, the open
 * state surviving a re-render. What it does not implement is any way out of the menu
 * other than a second click on the very control that opened it: Escape closes an open
 * `<details>` in Chrome and in no other engine, a click anywhere else has never closed one
 * anywhere, and no engine walks the items with the arrow keys `Řádek tabulky → Menu řádku` asks
 * for.
 * `MenuDismiss` is the gestures the browser is missing.
 *
 * `popover` and `popovertarget` would be all of this and no script at all. One thing holds
 * it off: a popover sits in the top layer, where `menuPanel`'s `position: absolute` stops
 * meaning anything, and putting the panel back under its trigger needs anchor positioning,
 * which the floor in `.browserslistrc` does not reach. Worth revisiting when it does; the
 * markup change is small and `MenuDismiss` goes away.
 */

const detailsStyle = css({
  position: 'relative',

  '& > summary': {
    listStyle: 'none',
  },

  '& > summary::-webkit-details-marker': {
    display: 'none',
  },
})

/*
 * While the menu stands, its trigger says so. On `[open]` rather than on `:hover`, and that is
 * the whole point of the state: the menu outlives the pointer, and a trigger that went back to
 * rest would leave the panel below it looking like it belonged to nothing.
 *
 * The caret does not turn and the hover does not add itself on top — the tint and the visible
 * panel already say it once. `Řádek tabulky → Spouštěč menu`.
 *
 * Written from the summary's own block. It outranks the tone, `:hover` and `:active` included,
 * because `button.ts` keeps the tones in the layer `defaults`.
 */
const openTriggerStyle = css({
  '&:is(details[open] > *)': {
    background: 'var(--color-control-open)',
  },
})

const dangerItemStyle = css({
  color: 'var(--color-danger-ink)',

  '&:hover': {
    background: 'var(--color-danger-fill)',
  },
})

/** The dropdown's own trigger, sized like the other buttons in the page head. */
const dropdownButtonStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  gap: '7px',
})

const caretStyle = css({
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  opacity: 0.7,
})

const dropdownMenuStyle = css({ minWidth: '266px' })

/**
 * Hand-written ES5, because it is a string in the source and nothing compiles it: only an
 * island's JavaScript is compiled for the floor in `.browserslistrc`. Same rule as
 * `save-to-customer.tsx`, and the reason that one is `var` and `function` too.
 *
 * `c` closes every open menu the event did not happen inside. Escape passes `null`, because
 * `contains(null)` is false for every menu and that is exactly "close them all".
 *
 * **A click on a `<summary>` still toggles**, and the reason is worth stating exactly, because
 * the plausible one is wrong: a summary's activation behaviour runs *after* dispatch, not
 * before. So on the click that opens a menu, that menu is still closed here and `[open]` does
 * not match it; on the click that closes one, it is still open but contains the target. Either
 * way this leaves it alone and the browser does the toggling. Listening on `mousedown` or in
 * the capture phase would break exactly that.
 *
 * **Focus is handed back exactly when it would otherwise be lost**, which is the one condition
 * worth testing rather than guessing at from the gesture: `c` restores only if the menu it is
 * closing still holds `activeElement`. A click that landed on something focusable has already
 * moved focus out, so nothing is restored and the hand keeps what it chose; a click on bare
 * background has not, and without this the `<details>` would close around the focused item and
 * the next Tab would restart at the top of the document.
 *
 * `i` collects what the arrows walk. Every item is an anchor or a button, and the `<summary>`
 * is neither, so no marking is needed. Starting at `-1` when focus is still on the trigger is what
 * makes the first Down land on the first item, and the first Up on the last.
 *
 * `o` finds the menu the arrows belong to. It prefers the one holding focus and falls back to
 * the only one open, because Safari does not focus a `<summary>` a mouse clicked: without the
 * fallback the arrows would simply do nothing there on a menu opened by hand.
 *
 * **`k` is how a keyboard-opened menu is told from a clicked one**, so that only the first
 * takes focus into itself, as `Řádek tabulky → Menu řádku` asks. A keyboard activation reaches the listener as a
 * click with `detail === 0` — there is no other honest signal, since the summary takes focus
 * either way. `toggle` does not bubble, which is why this listens in the capture phase.
 */
const DISMISS = `<script>(function(){
function i(m){return m.querySelectorAll("a[href],button")}
function f(m){var s=m.querySelector("summary");if(s)s.focus()}
function c(t){var m=document.querySelectorAll("[data-menu][open]");
for(var j=0;j<m.length;j++)if(!m[j].contains(t)){
var h=m[j].contains(document.activeElement);m[j].open=false;if(h)f(m[j])}}
function o(){var m=document.querySelectorAll("[data-menu][open]");
for(var j=0;j<m.length;j++)if(m[j].contains(document.activeElement))return m[j];
return m.length===1?m[0]:null}
function w(m,d){var it=i(m),n=it.length;if(!n)return;var at=-1;
for(var j=0;j<n;j++)if(it[j]===document.activeElement)at=j;
it[at<0?(d>0?0:n-1):(at+d+n)%n].focus()}
var k=false;
document.addEventListener("click",function(e){k=e.detail===0;c(e.target)});
document.addEventListener("focusin",function(e){c(e.target)});
document.addEventListener("toggle",function(e){var t=e.target;if(!t.getAttribute)return;
if(t.getAttribute("data-menu")!==null&&e.newState==="open"&&k){
var s=i(t)[0];if(s)s.focus()}},true);
document.addEventListener("keydown",function(e){
if(e.key==="Escape"){c(null);return}
if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;
var m=o();if(!m)return;
e.preventDefault();w(m,e.key==="ArrowDown"?1:-1)})
})()</script>`

/**
 * The gestures a `<details>` menu does not have.
 *
 * Three of them close it — a click outside, focus leaving it, Escape from anywhere — and two
 * move inside it. `Řádek tabulky → Menu řádku` carries the contract: the arrows walk the items and
 * **wrap at either end**, opening from the keyboard lands on the first item, the rules are
 * skipped, and Escape returns focus to the trigger, the menu's `summary`.
 *
 * **Once per document, not once per menu.** One listener on `document` serves every open menu
 * on the page, which is why this is the layout's to render rather than something each menu carries.
 *
 * Not an island: `clientEntry` would hydrate a component per menu for a gesture that
 * belongs to the document, and would pull this file into a scan for controlled inputs it has
 * none of. With scripting off nothing changes — the menu still opens, still closes on a second
 * click, and Tab still walks the items in order.
 */
export function MenuDismiss() {
  return () => <div hidden innerHTML={unsafeHTML(DISMISS)} />
}

export type DropdownActionsProps = {
  groups: InvoiceAction[][]
  /**
   * Whether the surface drawing this menu is where its acts land again.
   *
   * The client runtime decides how the entry is written from the URL a form **posts to**,
   * which for every act here is `/invoices/issued/:id/<act>` — never the address of a
   * screen. So it reads the submission as a move to somewhere else: it pushes an entry, and
   * the `303` that follows replaces that entry with wherever the act answered. On the
   * doklad, where the answer is `toDetail` and the reader has not gone anywhere, that leaves
   * the same URL in the history twice and Back appears to do nothing.
   *
   * `data-rmx-history="replace"` is the one thing only the caller knows to ask for, because only
   * the caller knows where the act answers.
   *
   * It is the surface's half of the answer and not the whole of it: an act carrying
   * `isDeparture` leaves this screen even when the screen is the doklad, and keeps its own
   * entry. Both halves have to hold.
   *
   * Never `data-rmx-history="push"`: a form posting to the address it was rendered at already
   * replaces, and that was settled on 2026-08-22.
   *
   * **The same answer settles the scroll**, so `data-rmx-reset-scroll="false"` travels with it.
   * An act that lands on this screen again repaints it around the reader, and taking them to the
   * top of it is an answer to a question nobody asked. One that leaves is a new screen, which
   * starts where a screen starts.
   *
   * The attribute is easily taken for inert, because a press on a control
   * the reader had scrolled past takes the page up to that control before it submits anything —
   * the click's doing, with the attribute or without it. Measured against a control on screen,
   * which is the only press a person can make, the position holds at every width.
   */
  keepsEntry?: boolean
}

/**
 * The page head's "Další akce ▾".
 *
 * Under a label rather than the row's "⋯": on a page with room for one, an ellipsis makes the
 * reader guess.
 */
export function DropdownActions(handle: Handle<DropdownActionsProps>) {
  return () => {
    let { groups, keepsEntry = false } = handle.props

    if (groups.length === 0) return null

    return (
      <details data-menu mix={detailsStyle}>
        <summary mix={[secondaryButton, dropdownButtonStyle, openTriggerStyle]}>
          Další akce
          <span aria-hidden="true" mix={caretStyle}>
            ▾
          </span>
        </summary>
        <Menu groups={groups} keepsEntry={keepsEntry} wide />
      </details>
    )
  }
}

function Menu(handle: Handle<{ groups: InvoiceAction[][]; keepsEntry?: boolean; wide?: boolean }>) {
  return () => {
    let { groups, keepsEntry = false, wide = false } = handle.props

    return (
      <div mix={[menuPanel, wide ? dropdownMenuStyle : null]}>
        {groups.map((group, index) => (
          <Fragment key={index}>
            {/* The one line in the app that is announced: these groups have no headings and
                are not going to get any, so nothing but the rule says the actions below it
                are a different group. `Navigace a hlášky → Oddělovač`. */}
            {index === 0 ? null : <Divider spacing="tight" />}
            <div>
              {group.map((action) => (
                <MenuItem action={action} keepsEntry={keepsEntry} key={action.label} />
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    )
  }
}

function MenuItem(handle: Handle<{ action: InvoiceAction; keepsEntry?: boolean }>) {
  return () => {
    let { action, keepsEntry = false } = handle.props
    let style = [menuItem, action.danger === true ? dangerItemStyle : null]
    /* Both attributes turn on the same fact — see `DropdownActionsProps.keepsEntry`. */
    let landsHere = keepsEntry && action.isDeparture !== true

    if (action.href !== undefined) {
      return (
        <a
          href={action.href}
          mix={style}
          data-rmx-document={
            action.isDownload === true || action.asksFirst === true ? '' : undefined
          }
        >
          {action.label}
        </a>
      )
    }

    return (
      <form
        action={action.post}
        method="post"
        data-rmx-history={landsHere ? 'replace' : undefined}
        data-rmx-reset-scroll={landsHere ? 'false' : undefined}
      >
        <CsrfField />
        <button mix={style} type="submit">
          {action.label}
        </button>
      </form>
    )
  }
}
