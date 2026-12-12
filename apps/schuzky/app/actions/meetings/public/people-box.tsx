import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { buttonAttributes, buttonStyle } from '@vednemesicnik/ui/public/button-style.ts'

import { type ListedPerson, PeopleList } from './people-list.tsx'

export type PeopleBoxProps = {
  /** Without the `@`. */
  domain: string
  /** The count follows the form, so a change of it is read out. */
  isLive?: boolean
  /** Names the list for a screen reader, beside _Zobrazit_. */
  listLabel: string
  note?: string
  /** Left out while nobody is known by name. */
  people?: readonly ListedPerson[]
  title: string
}

const boxStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  padding: '12px 16px',
  position: 'relative',
})

/* The heading leaves room for _Zobrazit_, which stands in the box's corner: its list opens under
   the whole text, so the two cannot share a row of the markup. */
const titleStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-semibold)',
  margin: 0,
  paddingInlineEnd: '88px',
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  lineHeight: 1.5,
  margin: '4px 0 0',
  textWrap: 'pretty',
})

const listStyle = css({
  '& > summary': {
    insetBlockStart: '6px',
    insetInlineEnd: '8px',
    listStyle: 'none',
    position: 'absolute',
  },
  '& > summary::-webkit-details-marker': { display: 'none' },
  '&[open] [data-when="closed"], &:not([open]) [data-when="open"]': { display: 'none' },
  '&[open] > :not(summary)': {
    borderTop: '1px solid var(--border)',
    marginTop: '12px',
    paddingTop: '12px',
  },
})

/**
 * How many people, what follows from it, and who they are behind _Zobrazit_ (`14l`). A native
 * `<details>`, so the list opens without the browser runtime.
 */
export function PeopleBox(handle: Handle<PeopleBoxProps>) {
  return () => {
    let { domain, isLive = false, listLabel, note, people, title } = handle.props
    return (
      <div mix={boxStyle}>
        <div role={isLive ? 'status' : undefined}>
          <p mix={titleStyle}>{title}</p>
          {note === undefined ? null : <p mix={noteStyle}>{note}</p>}
        </div>
        {people === undefined ? null : (
          <details mix={listStyle}>
            <summary
              {...buttonAttributes({ size: 'sm', tone: 'primary', variant: 'ghost' })}
              mix={buttonStyle}
            >
              <span data-when="closed">Zobrazit</span>
              <span data-when="open">Skrýt</span>
              <span class="vdm-sr-only">{` ${listLabel}`}</span>
            </summary>
            <div>
              <PeopleList domain={domain} people={people} />
            </div>
          </details>
        )}
      </div>
    )
  }
}
