import { css } from 'remix/component'

/*
 * `tight` because 04 gives it to headings from `md` up by role rather than by size, and a
 * question's title is a heading that happens to sit one step below a screen's.
 */
export const questionTitleStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  letterSpacing: 'var(--tracking-tight)',
  lineHeight: 'var(--line-height-md)',
  margin: 0,
})

/** The sentence under the title. */
export const questionBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/**
 * The plane the card stands on: the `<dialog>` element itself, filling the window.
 *
 * **The dimming is the element's own background and not `::backdrop`.** `::backdrop` neither
 * inherits nor is inherited, so `var(--color-overlay)` reaches it in no browser this app
 * promises — and a second literal for the same colour is how a token comes to have two
 * values. Sizing the element to the window instead costs nothing the modal gives us:
 * `showModal()` still puts it in the top layer, still makes the rest of the document inert,
 * still traps focus and still answers Escape.
 *
 * A click on this plane is a click on the dialog rather than on its backdrop, which is the
 * other half of why it is drawn here: `closedby` defaults to `closerequest` for a modal, so
 * the card does not light-dismiss — *„klik mimo nezavírá"* falls out of the platform.
 */
export const cardSurfaceStyle = css({
  alignItems: 'flex-start',
  background: 'var(--color-overlay)',
  border: 'none',
  display: 'none',
  height: '100dvh',
  justifyContent: 'center',
  maxHeight: 'none',
  maxWidth: 'none',
  padding: '10vh 20px 20px',
  width: '100vw',

  /* A `<dialog>` is `display: none` until it opens, and a `display` of ours would override
     that and leave the card on the page. Only the open state gets the box. */
  '&[open]': { display: 'flex' },

  /* The card is what scrolls, not the window behind it: a question with six fields is
     taller than a short window, and the plane it stands on has nowhere to go. */
  overflow: 'auto',
})

export const cardBoxStyle = css({
  /* `--color-surface-raised`, not `--color-surface`: the card floating over a dimmed page is
     not part of the page's own stack of greys. */
  background: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  height: 'fit-content',
  maxWidth: '440px',
  padding: '24px 26px',
  position: 'relative',
  width: '100%',
})
