import { css } from 'remix/component'

import { focusRing } from '../../../ui/public/focus.ts'

/*
 * What more than one file of this page draws with.
 *
 * They stand apart rather than in `component.tsx` because the page imports its parts, so a part
 * reaching back for a style would close a cycle — and `css()` runs at module level, which makes
 * that a `ReferenceError` on load rather than a render that can be traced.
 */

/*
 * Both tables the doklad *reads*: the items card and the one inside an opened version.
 *
 * The header is the app's only small caps, and that is a decision with a boundary drawn
 * around it (13 Aug 2026): it belongs to a header over columns of figures that is not meant to
 * be read as text. **The form's item table keeps a plain header** — there the words label
 * fields somebody is filling in, and they belong to the rhythm of field labels.
 */
export const itemsTableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  width: '100%',

  /*
   * No `text-align` here, and that is the point: the three columns of figures carry
   * `numericStyle`, and each `css()` block is its own cascade layer — a rule on `& th` would
   * fight that one across layers, where the winner is whichever layer was inserted last rather
   * than whatever the code appears to say. Only the description column needs a declaration at
   * all, because `th` alone would centre it.
   */
  '& th': {
    borderBottom: '1px solid var(--color-divider)',
    color: 'var(--color-ink-soft)',
    fontSize: 'var(--font-size-2xs)',
    fontWeight: 400,
    letterSpacing: 'var(--tracking-caps)',
    lineHeight: 'var(--line-height-2xs)',
    padding: '0 4px 7px',
    textTransform: 'uppercase',
  },

  '& th:first-child': { textAlign: 'start' },

  '& td': {
    borderBottom: '1px solid var(--color-divider)',
    padding: '9px 4px',
  },
})

/*
 * Both blocks of the doklad's own fields: the *Údaje* card and the panel of an opened
 * version. One grid rather than two, because the whole point of the pair is that they are read
 * line against line — `7l`, *"tytéž popisky, totéž pořadí a týž popiskový sloupec"*. Two copies
 * would line up until the first of them was touched.
 */
export const fieldsStyle = css({
  columnGap: '40px',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  lineHeight: 'var(--line-height-xs)',
  maxWidth: '900px',
  rowGap: '6px',

  '@media (max-width: 640px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
})

/** One half of {@link fieldsStyle} — the labels in a column of their own, so the values align. */
export const fieldColumnStyle = css({
  /* The two halves share the outer row's height, and a corrective document's are uneven: without
     this the shorter half spreads its rows over the other's. */
  alignContent: 'start',
  columnGap: '16px',
  display: 'grid',
  gridTemplateColumns: '136px minmax(0, 1fr)',
  rowGap: '6px',

  '& dd': { margin: 0 },
})

export const numericStyle = css({ textAlign: 'end' })

export const lineTotalStyle = css({ fontWeight: 600, textAlign: 'end' })

/** The grey a word is set in when it labels the figure beside it rather than being read itself. */
export const mutedStyle = css({ color: 'var(--color-ink-soft)' })

/* `Základ a vstupy → 01 · Odkaz a akční slovo` at the hit area a line of text allows — 2/7 px rather
   than `actionWord`'s 4/8, because the word sits in a row of fields, totals or history and a taller
   target would push the lines apart. It wraps, too: a name is a name, not a figure. Its own block
   rather than `actionWord` with an override, since each `css()` is a cascade layer and the later
   one wins whatever the specificity says. */
export const inlineLinkStyle = css({
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-accent-700)',
  margin: '-2px -7px',
  padding: '2px 7px',
  textDecoration: 'none',

  '&:hover': { background: 'var(--color-accent-100)' },

  ...focusRing,
})
