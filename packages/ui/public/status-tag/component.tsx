import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/**
 * The tones the design system's `StatusTag` takes, by who is on the move: gray nobody, amber
 * waiting for you, green outline done in the newsroom, green fill done, red something went wrong
 * and waits for you, blue in motion.
 */
export type StatusTone = 'done' | 'done-outline' | 'neutral' | 'problem' | 'running' | 'waiting'

export type StatusTagProps = Omit<Props<'span'>, 'children' | 'class'> & {
  children?: RemixNode
  /** The line under the tag, and beside it in a `DetailHeader`: _založen 10. 11._ (`12a`). */
  detail?: string
  /** The line beside the tag rather than under it: an author's clause in the open row (`12b`). */
  isInline?: boolean
  /** On a tinted surface, such as a decided card of _Ke kontrole_ (`13b`): filled with the page. */
  isOnTint?: boolean
  tone: StatusTone
}

/* A tone names the design system's state whose colours the tag takes. */
function stateColours(state: string) {
  return {
    '--vdm-status-fill': `var(--state-${state}-bg)`,
    '--vdm-status-ink': `var(--state-${state}-text)`,
    '--vdm-status-line': `var(--state-${state}-border)`,
  }
}

/* The design system's `.vdm-status` (`ds/components/bundle.css`), read from the attributes the
   component writes. The tone sets the colours and the tag reads them. */
const statusTagStyle = css({
  alignItems: 'flex-start',
  display: 'inline-flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '4px',
  verticalAlign: 'middle',

  '&[data-tone="done"]': stateColours('published'),
  '&[data-tone="done-outline"]': stateColours('approved'),
  '&[data-tone="neutral"]': stateColours('draft'),
  '&[data-tone="problem"]': stateColours('problem'),
  '&[data-tone="running"]': stateColours('running'),
  '&[data-tone="waiting"]': stateColours('pending'),
  /* After the tones, which it overrides: the tag keeps its outline on a page-colour fill. */
  '&[data-on-tint]': { '--vdm-status-fill': 'var(--bg-primary)' },

  '&[data-inline]': { alignItems: 'center', flexDirection: 'row', gap: '8px' },

  /* The containers the design system styles around the tag. Beside a record's title the tag and its
     detail stand on one line, also where a page wraps the tag, as in `ByWidth`. A queue card's head
     puts the tag at its end from 438 px, flush to the end, in what 280 px of text leave. */
  '[data-detail-header-about] &': {
    alignItems: 'center',
    flex: '0 1 auto',
    flexDirection: 'row',
    gap: '8px',
    minWidth: 0,
  },
  '[data-phone-row-about] > &': {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: '2px 8px',
  },
  '@container (width >= 438px)': {
    '[data-queue-item-head] > &': { flex: '0 1 auto', maxWidth: 'calc(100% - 296px)' },
    '[data-queue-item-head] > &:not([data-inline])': { alignItems: 'flex-end', textAlign: 'end' },
  },
})

const tagStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--vdm-status-fill)',
  border: '1px solid var(--vdm-status-line)',
  borderRadius: 'var(--radius-full)',
  color: 'var(--vdm-status-ink)',
  display: 'inline-flex',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-medium)',
  lineHeight: '16px',
  padding: '2px 9px',
  whiteSpace: 'nowrap',
})

const detailStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 1.4,
})

/**
 * The design system's state tag: a pill in the tone's colours that keeps the width of its text
 * in any cell (`3dzxetrk`), with an optional line under it or beside it. Its other attributes
 * reach the `<span>` as they are (`aria-*`, `data-*`, a `mix` that places it).
 */
export function StatusTag(handle: Handle<StatusTagProps>) {
  return () => {
    let { children, detail, isInline, isOnTint, mix, tone, ...attributes } = handle.props

    return (
      <span
        {...attributes}
        data-inline={isInline === true ? '' : undefined}
        data-on-tint={isOnTint === true ? '' : undefined}
        data-tone={tone}
        mix={[statusTagStyle, mix]}
      >
        <span mix={tagStyle}>{children}</span>
        {detail === undefined ? null : <span mix={detailStyle}>{detail}</span>}
      </span>
    )
  }
}
