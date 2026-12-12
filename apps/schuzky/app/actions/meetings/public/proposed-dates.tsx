import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'

/** One date the meeting proposes, once somebody has voted. */
export type ProposedDate = {
  id: number
  isRemoved: boolean
  /** `čt 3. 12., 17:30–19:00`. */
  label: string
  /** What saving does to it once it is marked: that it goes, and how many votes with it. */
  removal: string
  /** How the votes stand at it. */
  votes: string
}

export type ProposedDatesProps = {
  dates: ProposedDate[]
  /** The field that carries the id of a date marked _Odebrat_. */
  name: string
}

const listStyle = css({
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  fontFamily: 'var(--font-family)',
  listStyle: 'none',
  margin: 0,
  overflow: 'hidden',
  padding: 0,
})

const rowStyle = css({
  alignItems: 'start',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '12px 16px',
  '&:last-child': { borderBottom: 0 },
  '&[data-removed]': { backgroundColor: 'var(--bg-secondary)' },
  '&[data-removed] [data-date]': {
    color: 'var(--text-secondary)',
    fontWeight: 'var(--font-weight-medium)',
    textDecoration: 'line-through',
  },
  /* Of two texts in one cell the one that holds shows; the other keeps its room, so marking a
     date moves nothing under it. */
  '&[data-removed] [data-when="kept"], &:not([data-removed]) [data-when="removed"]': {
    visibility: 'hidden',
  },
})

const dateStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)',
})

const cellStyle = css({ display: 'grid', '& > *': { gridArea: '1 / 1' } })

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  '& [data-when="removed"]': {
    color: 'var(--text-primary)',
    fontWeight: 'var(--font-weight-medium)',
  },
})

/**
 * _Navržené termíny_ once somebody has voted (`14f`, `14g`): lines of text, since a vote holds for
 * a time. _Odebrat_ marks a date, and the form says what saving will do to it; _Vrátit_ takes the
 * mark back. A marked date sends its id under `name`.
 */
export const ProposedDates = clientEntry(
  import.meta.url,
  function ProposedDates(handle: Handle<ProposedDatesProps>) {
    let removed = new Set(
      handle.props.dates.filter((date) => date.isRemoved).map((date) => date.id),
    )

    function toggle(id: number): void {
      if (!removed.delete(id)) removed.add(id)
      handle.update()
    }

    return () => {
      let { dates, name } = handle.props
      return (
        <ul mix={listStyle} role="list">
          {dates.map((date) => {
            let isRemoved = removed.has(date.id)
            return (
              <li data-removed={isRemoved ? '' : undefined} key={date.id} mix={rowStyle}>
                <div>
                  <span data-date="" mix={dateStyle}>
                    {date.label}
                  </span>
                  <div mix={[cellStyle, noteStyle]}>
                    <span data-when="kept">{date.votes}</span>
                    <span data-when="removed">{date.removal}</span>
                  </div>
                  {isRemoved ? <input name={name} type="hidden" value={date.id} /> : null}
                </div>
                <Button
                  aria-label={`${isRemoved ? 'Vrátit' : 'Odebrat'} termín ${date.label}`}
                  mix={on('click', () => toggle(date.id))}
                  size="sm"
                  tone="neutral"
                  variant="ghost"
                >
                  <span mix={cellStyle}>
                    <span data-when="kept">Odebrat</span>
                    <span data-when="removed">Vrátit</span>
                  </span>
                </Button>
              </li>
            )
          })}
        </ul>
      )
    }
  },
)
