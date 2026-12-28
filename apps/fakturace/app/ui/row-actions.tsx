import type { Handle } from 'remix/component'
import { css, Fragment, unsafeHTML } from 'remix/component'

import { CsrfField } from './csrf-field.tsx'
import type { InvoiceAction, InvoiceActions } from './invoice-actions.ts'
import { popoverAnchorName } from './invoice-actions.ts'
import { rowActionButton, secondaryButton } from './public/button.ts'
import { Divider } from './public/divider/component.tsx'
import { menuItem, menuPanel } from './public/menu-style.ts'

/**
 * The actions on an invoice, in the two shapes the design gives them: "⋯" beside
 * the one action a table row is asking for, and a labelled "Další akce" dropdown on
 * the document's own page.
 *
 * Both draw the same list from `invoiceActions`, in the same order, with the same
 * rules between the same three groups. That is the point of 12b — the detail is not
 * a second, longer inventory of what can be done, it is the same menu with the
 * primary action lifted out and "Otevřít doklad" dropped.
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
 *
 * The design has a row's menu appear only on hover. It is drawn permanently here on
 * purpose: a hover-only control is unreachable by keyboard and invisible on a
 * tablet, and the design's own keyboard note asks for exactly that not to happen.
 * What is honoured is the shape — one action, then the ellipsis, so every row is
 * the same height.
 */

const wrapStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '6px',
  justifyContent: 'flex-end',
  whiteSpace: 'nowrap',
})

/** Each action posts on its own, so nothing here can nest inside another form. */
const inlineFormStyle = css({ display: 'inline-flex' })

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
 * Written from the summary's own block, and mixed after the button tuple, because that is the
 * only thing that settles it: each `css({})` is its own cascade layer, and the tone paints
 * `background` flat. Declared on the `<details>` instead, it would win or lose depending on
 * which of the two the page happened to emit first.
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
 * island's JavaScript is compiled for the floor in `.browserslistrc`. Same rule as `toast.tsx` and
 * `save-to-customer.tsx`, and the reason both of those are `var` and `function` too.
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
 * A click on another row's trigger is outside the first menu, which closes it without needing
 * any `<details name>` grouping.
 *
 * **Focus is handed back exactly when it would otherwise be lost**, which is the one condition
 * worth testing rather than guessing at from the gesture: `c` restores only if the menu it is
 * closing still holds `activeElement`. A click that landed on something focusable has already
 * moved focus out, so nothing is restored and the hand keeps what it chose; a click on bare
 * background has not, and without this the `<details>` would close around the focused item and
 * the next Tab would restart at the top of the document.
 *
 * `i` collects what the arrows walk. Every item is an anchor, a button or — in the split
 * button's panel, where `5d` puts *Zapamatovat u odběratele* — a checkbox, and the `<summary>`
 * is none of the three, so no marking is needed. Hidden inputs are excluded by hand: the act's
 * form carries one for the CSRF token, and `focus()` on it would do nothing, leaving an arrow
 * press that visibly did not move. Starting at `-1` when focus is still on the trigger is what
 * makes the first Down land on the first item.
 *
 * `b` is the row a panel with a **choice** in it should start on, and it is why arriving from
 * the trigger is not always the first item: the split button's panel is a radio group, and an
 * arrow pressed on it should land where Tab lands — on what is picked, not at the top. A menu
 * with nothing checked has no such row and keeps the old ends, which is the row menu's own
 * contract (`Řádek tabulky → Menu řádku`: Down from the trigger to the first item, Up to the last).
 *
 * `o` finds the menu the arrows belong to. It prefers the one holding focus and falls back to
 * the only one open, because Safari does not focus a `<summary>` a mouse clicked: without the
 * fallback the arrows would simply do nothing there on a menu opened by hand.
 *
 * **`k` is how a keyboard-opened menu is told from a clicked one**, so that only the first
 * takes focus into itself, as `Řádek tabulky → Menu řádku` asks — onto the picked row where there
 * is one, and onto the first item otherwise. A keyboard activation reaches the listener as a
 * click with `detail === 0` — there is no other honest signal, since the summary takes focus
 * either way.
 *
 * **The popover branch is a repair, not a policy.** A popover hands focus back to its invoker,
 * and in the table that invoker is a menu item inside a `<details>` this script has since
 * closed — so the browser gives focus to nothing. `data-anchor` names the trigger the panel
 * belongs to. It only steps in where focus really was dropped: anywhere the browser managed it,
 * `activeElement` is neither `body` nor inside the closing panel, and this leaves it alone. A
 * `<details>` fires `toggle` too, which is why the attribute decides which branch runs, and
 * `toggle` does not bubble, which is why this listens in the capture phase.
 */
const DISMISS = `<script>(function(){
function i(m){return m.querySelectorAll("a[href],button,input:not([type=hidden])")}
function b(m){return m.querySelector("input:checked")}
function f(m){var s=m.querySelector("summary");if(s)s.focus()}
function c(t){var m=document.querySelectorAll("[data-menu][open]");
for(var j=0;j<m.length;j++)if(!m[j].contains(t)){
var h=m[j].contains(document.activeElement);m[j].open=false;if(h)f(m[j])}}
function o(){var m=document.querySelectorAll("[data-menu][open]");
for(var j=0;j<m.length;j++)if(m[j].contains(document.activeElement))return m[j];
return m.length===1?m[0]:null}
function w(m,d){var it=i(m),n=it.length;if(!n)return;var at=-1;
for(var j=0;j<n;j++)if(it[j]===document.activeElement)at=j;
if(at<0){var s=b(m);if(s){s.focus();return}}
it[at<0?(d>0?0:n-1):(at+d+n)%n].focus()}
var k=false;
document.addEventListener("click",function(e){k=e.detail===0;c(e.target)});
document.addEventListener("focusin",function(e){c(e.target)});
document.addEventListener("toggle",function(e){var t=e.target;if(!t.getAttribute)return;
if(t.getAttribute("data-menu")!==null){
if(e.newState==="open"&&k){var s=b(t)||i(t)[0];if(s)s.focus()}return}
if(e.newState!=="closed"||t.getAttribute("popover")===null)return;
var a=document.activeElement;if(a&&a!==document.body&&!t.contains(a))return;
var s=document.querySelector('[data-anchor="'+t.id+'"]');if(s)s.focus()},true);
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
 * skipped, and Escape returns focus **to the trigger the menu was opened from** — the row's
 * "⋯" in a table, *Další akce* in the doklad's head. That last part is phrased around the
 * trigger and not around "⋯" on purpose, and so is the code: `summary` is what it looks for.
 *
 * **Once per document, not once per menu.** One listener on `document` serves every open menu
 * on the page, and `invoice-list.tsx` draws a `RowActions` per invoice — which is why this is
 * the layout's to render, beside `<ToastStack />`, rather than something each menu carries.
 *
 * Not an island: `clientEntry` would hydrate a component per table row for a gesture that
 * belongs to the document, and would pull this file into a scan for controlled inputs it has
 * none of. With scripting off nothing changes — the menu still opens, still closes on a second
 * click, and Tab still walks the items in order.
 */
export function MenuDismiss() {
  return () => <div hidden innerHTML={unsafeHTML(DISMISS)} />
}

export type RowActionsProps = {
  actions: InvoiceActions
}

/**
 * The popover this menu opens, if it opens one.
 *
 * Read off the menu rather than asked of the caller: the panel and the trigger have to agree
 * on one name, and the action already carries it. A menu offers at most one — `Navigace a hlášky →
 * Popover`, *"na jedné ploše nejvýš jeden"*.
 */
function popoverOf(groups: InvoiceAction[][]): string | undefined {
  for (let group of groups) {
    for (let action of group) if (action.popover !== undefined) return action.popover
  }

  return undefined
}

/** A table row: the primary action, then "⋯". */
export function RowActions(handle: Handle<RowActionsProps>) {
  return () => {
    let { actions } = handle.props

    if (actions.primary === null && actions.menu.length === 0) return null

    /* The "⋯" is what the panel hangs from and what focus comes back to when it closes — in a
       table the item that invoked it is inside this menu, and this menu will have closed. */
    let panel = popoverOf(actions.menu)

    return (
      <div mix={wrapStyle}>
        {actions.primary === null ? null : <PrimaryAction action={actions.primary} />}

        {actions.menu.length === 0 ? null : (
          <details data-menu mix={detailsStyle}>
            <summary
              aria-label="Další akce"
              data-anchor={panel}
              mix={[rowActionButton, openTriggerStyle]}
              style={panel === undefined ? undefined : { anchorName: popoverAnchorName(panel) }}
            >
              ⋯
            </summary>
            <Menu groups={actions.menu} />
          </details>
        )}
      </div>
    )
  }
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
   * the caller knows where the act answers. On a table the same act lands on the doklad,
   * which is a different screen and a real navigation — so `RowActions` asks for nothing.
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
 * The same menu as the row's "⋯", under a label — on a page with room for one, an
 * ellipsis makes the reader guess.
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

function PrimaryAction(handle: Handle<{ action: InvoiceAction }>) {
  return () => {
    let { action } = handle.props
    let label = action.short ?? action.label

    if (action.href !== undefined) {
      return (
        <a
          data-ask={action.asksFirst === true ? '' : undefined}
          href={action.href}
          mix={rowActionButton}
          data-rmx-document={action.isDownload === true ? '' : undefined}
        >
          {label}
        </a>
      )
    }

    return (
      <form action={action.post} method="post" mix={inlineFormStyle}>
        <CsrfField />
        <button mix={rowActionButton} type="submit">
          {label}
        </button>
      </form>
    )
  }
}

function MenuItem(handle: Handle<{ action: InvoiceAction; keepsEntry?: boolean }>) {
  return () => {
    let { action, keepsEntry = false } = handle.props
    let style = [menuItem, action.danger === true ? dangerItemStyle : null]
    /* Both attributes turn on the same fact — see `DropdownActionsProps.keepsEntry`. */
    let landsHere = keepsEntry && action.isDeparture !== true

    /* The panel it opens is rendered by the page, not from here: the menu is the same
       component on the row and on the detail, and only one of the two has anywhere to put
       a form. */
    if (action.popover !== undefined) {
      return (
        <button mix={style} popovertarget={action.popover} type="button">
          {action.label}
        </button>
      )
    }

    if (action.href !== undefined) {
      return (
        <a
          data-ask={action.asksFirst === true ? '' : undefined}
          href={action.href}
          mix={style}
          data-rmx-document={action.isDownload === true ? '' : undefined}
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
