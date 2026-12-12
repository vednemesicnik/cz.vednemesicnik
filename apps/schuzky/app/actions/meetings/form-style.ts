import { css } from 'remix/component'

/* The look _Nová schůzka_ (`12a`) and _Upravit schůzku_ (`14f`) share. */

/** The form at the design system's form measure, at the page's left edge, as Nastavení. */
export const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

export const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/** The hairline between the sections, as the design system's detail column draws it. */
export const partStyle = css({ borderTop: '1px solid var(--border)', paddingTop: '24px' })

/** A short value in a short box; its label and hint keep the column's width. */
export const shortInputStyle = css({ maxWidth: '12rem' })

export const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
})

export const noteStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  margin: 0,
})

/** A note over the form that takes focus when the page comes back with it, without a ring: the
    tint says it, and nothing in it can be pressed. */
export const messageStyle = css({ '&:focus': { outline: 'none' } })
