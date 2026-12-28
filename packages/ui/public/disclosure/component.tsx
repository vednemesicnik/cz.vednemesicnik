import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { IconChevronRight } from '../icon-chevron-right/component.tsx'
import { PHONE } from '../page-column.ts'

export type DisclosureProps = Omit<Props<'details'>, 'children' | 'class' | 'open'> & {
  /** What opens under the line, its parts 12 px apart. */
  children?: RemixNode
  /** Open from the start, only for the reader's own text: one not saved, or a reply just sent. */
  isOpen?: boolean
  /** The line that stands for the content: it names it and never changes with the state. */
  summary: RemixNode
  /**
   * `link` is an offer to whoever needs it, in the look of `Link`; `quiet` names a part of a
   * record, such as a quoted e-mail or a former wording.
   */
  variant?: 'link' | 'quiet'
}

/* The design system's `.vdm-disclosure`: `quiet` has a lower line on a computer, so that a history
   or a card does not stretch. */
const disclosureStyle = css({
  '--vdm-disclosure-line': '44px',
  fontFamily: 'var(--font-family)',

  '&[data-variant="quiet"]': { '--vdm-disclosure-line': '33px' },
  [PHONE]: { '&[data-variant="quiet"]': { '--vdm-disclosure-line': '44px' } },
})

/* Its `__summary`, as wide as its words. In a callout it takes the ink of the text, hovered too. */
const summaryStyle = css({
  alignItems: 'flex-start',
  boxSizing: 'border-box',
  color: 'var(--link-strong)',
  cursor: 'pointer',
  display: 'flex',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-medium)',
  gap: '8px',
  lineHeight: 1.5,
  listStyle: 'none',
  maxWidth: '100%',
  paddingBlock: 'calc((var(--vdm-disclosure-line) - 1lh) / 2)',
  width: 'fit-content',

  '&::-webkit-details-marker': { display: 'none' },
  '&:focus-visible': { outline: 'none' },
  '[data-variant="quiet"] > &': { color: 'var(--text-secondary)' },
  '[data-variant="quiet"] > &:hover': { color: 'var(--text-primary)' },
  '[data-callout] [data-disclosure] > &': { color: 'inherit' },
})

/* Its `__chevron`, as high as the first line, so it stays by it when the summary wraps. */
const chevronStyle = css({
  flex: 'none',
  height: '1lh',
  transition: 'rotate 150ms ease-out',
  width: '16px',

  '[data-disclosure][open] > summary > &': { rotate: '90deg' },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
})

/* Its `__text`, which carries the focus ring: round the whole line it would run over the line above. */
const textStyle = css({
  minWidth: 0,
  overflowWrap: 'anywhere',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  textWrap: 'pretty',

  'summary:hover > &': { textDecorationThickness: '2px' },
  '[data-variant="quiet"] > summary > &': { textDecoration: 'none' },
  'summary:focus-visible > &': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
  },
})

/* Its `__content`. */
const contentStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  minWidth: 0,
  paddingTop: '4px',
})

/**
 * The design system's `Disclosure`: one line that opens more content in place, for what only some
 * readers need. A native `<details>`, so it opens without the browser runtime and by keyboard. The
 * line is a prop, since it has to be the `<details>`' first child. Its other attributes reach the
 * `<details>` as they are; a `mix` adds what belongs to the place, such as a rule beside a quote.
 */
export function Disclosure(handle: Handle<DisclosureProps>) {
  return () => {
    let { children, isOpen, mix, summary, variant = 'link', ...attributes } = handle.props
    return (
      <details
        {...attributes}
        data-disclosure=""
        data-variant={variant}
        mix={[disclosureStyle, mix]}
        /* Never `false`: an update of the page would shut what the reader opened. */
        open={isOpen === true ? true : undefined}
      >
        <summary mix={summaryStyle}>
          <IconChevronRight mix={chevronStyle} />
          <span mix={textStyle}>{summary}</span>
        </summary>
        <div mix={contentStyle}>{children}</div>
      </details>
    )
  }
}
