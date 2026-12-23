import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type QueueItemHeadProps = Omit<Props<'div'>, 'children' | 'class' | 'title'> & {
  /**
   * The id of what the message is about, which the card's buttons name in `aria-describedby`.
   * The page's key for it, `reply-{id}-about`, since an island on the card reaches it by that
   * string.
   */
  aboutId?: string
  /** The message's state: a `StatusTag`, which the head stands beside the text or under it. */
  children?: RemixNode
  /** What kind of thing it is about, over the title: _Obrazová díla · 2 díla · VDM_2026_5_. */
  kind?: string
  /** Who sent it and when, or the address of the person the title names. */
  meta: RemixNode
  /** The card's visible title, never the `<div>`'s tooltip, which the props leave out. */
  title: string
  /** Where the title leads; without it the title is text. */
  titleHref?: string
}

/*
 * The design system's `.vdm-queue-item__head`. It decides by its own width, the same for every
 * card on a screen: from 438 px (280 px of text, the 16 px gap and 142 px, the widest tag) the
 * tag stands at the end beside the text, below it under the text at the start. `StatusTag` reads
 * `[data-queue-item-head]` for its side of that rule.
 */
const headStyle = css({
  alignItems: 'flex-start',
  containerType: 'inline-size',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
})

const aboutStyle = css({
  display: 'flex',
  flex: '1 1 100%',
  flexDirection: 'column',
  gap: '4px',
  minWidth: 0,

  '@container (width >= 438px)': { flexBasis: 0 },
})

const kindStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-xs)',

  '[data-queue-item][data-settled] &': { color: 'var(--text-secondary)' },
})

const titleStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.35,
  overflowWrap: 'anywhere',
  textDecoration: 'none',
  textWrap: 'pretty',
  width: 'fit-content',

  '&:is(a):hover': {
    color: 'var(--link-strong)',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
  '&:is(a):focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

const metaStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.45,
  overflowWrap: 'anywhere',
})

/**
 * The head of a `QueueItem`: what the message is about, its title, who sent it and when, and its
 * state beside or under them. Its other attributes reach the head's `<div>` as they are.
 */
export function QueueItemHead(handle: Handle<QueueItemHeadProps>) {
  return () => {
    let { aboutId, children, kind, meta, mix, title, titleHref, ...attributes } = handle.props
    return (
      <div {...attributes} data-queue-item-head="" mix={[headStyle, mix]}>
        <div id={aboutId} mix={aboutStyle}>
          {kind === undefined ? null : <span mix={kindStyle}>{kind}</span>}
          {titleHref === undefined ? (
            <span mix={titleStyle}>{title}</span>
          ) : (
            <a href={titleHref} mix={titleStyle}>
              {title}
            </a>
          )}
          <span mix={metaStyle}>{meta}</span>
        </div>
        {children}
      </div>
    )
  }
}
