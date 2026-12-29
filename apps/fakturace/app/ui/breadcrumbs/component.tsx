import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { RING } from '../public/focus.ts'

/**
 * The path to what is on screen, per `Adresy a routování 10a`.
 *
 * The trail is built from the segments that are themselves a screen: the root is left out,
 * query parameters never appear, and the first crumb is the section from the panel under
 * the name the panel gives it — one name to one target. The last crumb is not a link and
 * carries the identity of the page.
 *
 * A single level draws nothing: on a screen that *is* a panel item, a path of one step is
 * not a path. Callers express that by passing no crumbs at all.
 *
 * ## A navigation landmark, and why it carries that name
 *
 * `04 Navigace a hlášky`, spec *Drobečky a hlavička stránky*: *„Drobeček je navigační orientační bod
 * a jmenuje se Cesta ke stránce."* The name is not decoration — a landmark is offered as
 * somewhere to jump to, and an unnamed one is the entry nobody can choose. It names the
 * **reach** of the jump in the user's words, which is the rule the same note sets for every
 * landmark after this one: *„Jméno pojmenuje rozsah, ve kterém se skáče."* Hence not
 * *Drobečková navigace*, which repeats the role a reader already speaks, and not *Drobeček*,
 * which is the drawing's word for the thing rather than the app's.
 */

export type Crumb = {
  /** Omitted for the last crumb, which names the page rather than linking anywhere. */
  href?: string
  label: string
}

export type BreadcrumbsProps = {
  crumbs: Crumb[]
}

/*
 * No `role="list"` alongside `list-style: none`, for the reason the panel's list states
 * (`app/ui/panel/component.tsx`): Safari drops list semantics when the markers go, and since
 * 2023 it makes an exception for a list inside `<nav>` — which this one is.
 */
const crumbsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-xs)',
  gap: '9px',
  lineHeight: 'var(--line-height-xs)',
  listStyle: 'none',
  margin: 0,
  padding: 0,

  '& a': {
    /* Nothing is painted on the crumb at rest, so the radius is here for the one thing that
       reads it: `outline` follows `border-radius`, and without one the ring is a rectangle
       among rounded ones. `sm`, the step the other text links take — `actionWord`, a customer's
       name in the table. */
    borderRadius: 'var(--radius-sm)',
    color: 'var(--color-accent-600)',
    textDecoration: 'none',
  },

  '& a:hover': {
    color: 'var(--color-accent-800)',
  },

  /* The link has no style block of its own — it is styled from here as a descendant — so the
     ring is written out rather than spread in from `focusRing`. Same shape, same offset: the
     trail has 9 px between its steps and nothing clips it. */
  '& a:focus-visible': {
    outline: RING,
    outlineOffset: '2px',
  },
})

const crumbStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '9px',
})

const crumbSeparatorStyle = css({ color: 'var(--color-ink-faint)' })

export function Breadcrumbs(handle: Handle<BreadcrumbsProps>) {
  return () => {
    let { crumbs } = handle.props

    if (crumbs.length === 0) return null

    return (
      <nav aria-label="Cesta ke stránce">
        <ol mix={crumbsStyle}>
          {crumbs.map((crumb, index) => (
            <li key={crumb.label} mix={crumbStyle}>
              {index === 0 ? null : (
                <span aria-hidden="true" mix={crumbSeparatorStyle}>
                  /
                </span>
              )}
              {crumb.href === undefined ? crumb.label : <a href={crumb.href}>{crumb.label}</a>}
            </li>
          ))}
        </ol>
      </nav>
    )
  }
}
