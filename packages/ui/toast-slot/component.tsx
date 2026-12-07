import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { PAGE, PHONE, PHONE_PAGE } from '../page-column.ts'
import { TOAST_ATTRIBUTE } from '../public/toast-attributes.ts'
import { TOAST_OFFSET, TOAST_SLOT_ATTRIBUTE, toastScrollPadding } from '../toast-room.ts'

/* On a phone, with no panel, the toast stands 16 px from the window's edge (`11f`). */
const PHONE_TOAST_INSET = 16

export type ToastSlotProps = {
  children?: RemixNode
  /** The tallest toast the app draws, in px: the room focus scrolls clear of (`11f`). */
  tallest: number
}

/*
 * With no toast, the slot holds only the empty live regions, which must be in the page before a
 * message is put into them, or a screen reader skips the message; the margin takes back the gap it adds.
 *
 * With a toast, from the server or drawn by the browser into the empty regions, the toast is its
 * own spacer: it stands last in the page, `sticky` 18 px above the window's edge, and the page's
 * bottom padding moves above it (`TOAST_ROOM`). Scrolled to the end, it is where `fixed` would
 * have put it, with the last content the usual 40 / 32 px above it. The padding above it adds to
 * the page's gap up to that bottom padding; it is padding rather than margin so that the `auto`
 * margin can take the rest of a page shorter than the window, where `sticky` alone would leave
 * the toast right under the last content. The page fills the window's height (the grid of
 * `AppShell`), so the slot then stands at its bottom. The inline margins pull it from the page's
 * padding to the toast's own offset, at most the page's width less 18 px on each side (`33a`).
 * `alignSelf: start` keeps it as wide as its toast. It lets taps through; a toast with an action
 * or a close button takes them back (`zulb5phd`, `11g`).
 */
const toastSlotStyle = css({
  marginBlockStart: `-${PAGE.gap}px`,
  [PHONE]: { marginBlockStart: `-${PHONE_PAGE.gap}px` },

  [`&:has([${TOAST_ATTRIBUTE}])`]: {
    alignSelf: 'start',
    bottom: `${TOAST_OFFSET}px`,
    marginBlockStart: 'auto',
    marginInline: `${TOAST_OFFSET - PAGE.inline}px`,
    paddingBlockStart: `${PAGE.bottom - PAGE.gap}px`,
    pointerEvents: 'none',
    position: 'sticky',
    zIndex: 'var(--z-notification)',
    [PHONE]: {
      marginInline: `${PHONE_TOAST_INSET - PHONE_PAGE.inline}px`,
      paddingBlockStart: `${PHONE_PAGE.bottom - PHONE_PAGE.gap}px`,
    },
  },
})

/**
 * The place at the end of the page column where its toasts stand (`11f`), last in the column that
 * spreads `TOAST_ROOM`, with the style sheet that lets focus scroll clear of them.
 */
export function ToastSlot(handle: Handle<ToastSlotProps>) {
  return () => (
    <div mix={toastSlotStyle} {...{ [TOAST_SLOT_ATTRIBUTE]: '' }}>
      <style>{toastScrollPadding(handle.props.tallest)}</style>
      {handle.props.children}
    </div>
  )
}
