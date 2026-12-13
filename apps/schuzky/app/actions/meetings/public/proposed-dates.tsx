import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { buttonAttributes, buttonStyle } from '@vednemesicnik/ui/public/button-style.ts'

/** One date the meeting proposes, once somebody has voted. */
export type ProposedDate = {
  id: number
  isRemoved: boolean
  /** `čt 3. 12., 17:30–19:00`. */
  label: string
  /** What saving does to it once it is marked: that it goes, and how many votes with it. */
  removal: string
  /** What its mark sends. */
  value: string
  /** How the votes stand at it. */
  votes: string
}

export type ProposedDatesProps = {
  dates: ProposedDate[]
  /** The field that carries the `value` of a date marked _Odebrat_. */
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
  '&:has(:checked)': { backgroundColor: 'var(--bg-secondary)' },
  '&:has(:checked) [data-date]': {
    color: 'var(--text-secondary)',
    fontWeight: 'var(--font-weight-medium)',
    textDecoration: 'line-through',
  },
  /* Of two texts in one cell the one that holds shows; the other keeps its room, so marking a
     date moves nothing under it. */
  '&:has(:checked) [data-when="kept"], &:not(:has(:checked)) [data-when="removed"]': {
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

/* The button's face, with the checkbox inside it out of sight. */
const faceStyle = css({
  position: 'relative',
  textAlign: 'center',
  '&:has(:focus-visible)': { boxShadow: 'var(--focus-shadow)' },
})

const inputStyle = css({
  appearance: 'none',
  height: '1px',
  margin: 0,
  opacity: 0,
  pointerEvents: 'none',
  position: 'absolute',
  width: '1px',
})

/** Enter marks a date as Space does: it looks like a button, and Enter would send the form. */
function toggleOnEnter(event: KeyboardEvent & { currentTarget: HTMLInputElement }): void {
  if (event.key !== 'Enter') return
  event.preventDefault()
  event.currentTarget.click()
}

/**
 * _Navržené termíny_ once somebody has voted (`14f`, `14g`): lines of text, since a vote holds for
 * a time. _Odebrat_ marks a date, and the form says what saving will do to it; _Vrátit_ takes the
 * mark back. The mark is a checkbox that sends the date's `value` under `name`, so it works before the
 * browser runtime, and the CSS reads it. Its name stays _Odebrat_ while the face says _Vrátit_,
 * since a screen reader says the state too and checked means removed.
 */
export const ProposedDates = clientEntry(
  import.meta.url,
  function ProposedDates(handle: Handle<ProposedDatesProps>) {
    return () => {
      let { dates, name } = handle.props
      return (
        <ul mix={listStyle} role="list">
          {dates.map((date) => (
            <li key={date.id} mix={rowStyle}>
              <div>
                <span data-date="" mix={dateStyle}>
                  {date.label}
                </span>
                <div mix={[cellStyle, noteStyle]}>
                  <span data-when="kept">{date.votes}</span>
                  <span data-when="removed" id={`removal-${date.id}`}>
                    {date.removal}
                  </span>
                </div>
              </div>
              <label
                {...buttonAttributes({ size: 'sm', tone: 'neutral', variant: 'ghost' })}
                mix={[buttonStyle, faceStyle]}
              >
                <input
                  aria-describedby={`removal-${date.id}`}
                  aria-label={`Odebrat termín ${date.label}`}
                  defaultChecked={date.isRemoved}
                  mix={[inputStyle, on('keydown', toggleOnEnter)]}
                  name={name}
                  type="checkbox"
                  value={date.value}
                />
                <span mix={cellStyle}>
                  <span data-when="kept">Odebrat</span>
                  <span data-when="removed">Vrátit</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )
    }
  },
)
