import { css } from 'remix/component'

import { focusRing } from './focus.ts'

/**
 * The band that belongs to a record: what it looks like on every screen that record has.
 *
 * *„Pás patří záznamu a jde s ním na každou obrazovku, kde ten záznam je"* (`04 Navigace a hlášky` →
 * **Banner a souhrn chyb**, 19. 8. 2026), and one of those screens is the form, where the band
 * is an island because its bullets go out as the fields are corrected. A shape both a screen and
 * an island draw has to stand in `public/`, because that is the only side of `app/assets.ts`'s
 * boundary the island can reach.
 *
 * Only what both screens draw. The amber band, the body sentence and the action are the
 * doklad's alone and stay with it.
 */

export const bandStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  gap: '18px',
  marginBottom: '20px',
  padding: '15px 17px',
})

export const alarmBandStyle = css({
  background: 'var(--color-danger-fill)',
  color: 'var(--color-danger-ink)',
})

export const bandTitleStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
})

/* The band's own list, because the sentences are the band's body: same size and leading as
   the doklad's `bandBodyStyle`, indented only enough to hang the markers off the text. */
export const bandListStyle = css({
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '3px 0 0',
  opacity: 0.85,
  paddingLeft: '17px',
})

/* Underlined rather than accented: on a tinted surface the mark of a word that does something
   is an underline in that surface's own ink — `Základ a vstupy → 01 · Odkaz a akční slovo`. Both
   red blocks above the form draw their bullets this way. */
export const bandLinkStyle = css({
  borderRadius: 'var(--radius-sm)',
  color: 'inherit',
  textDecoration: 'underline',

  ...focusRing,
})
