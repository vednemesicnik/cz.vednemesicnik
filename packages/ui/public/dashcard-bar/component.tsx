import type { Handle } from 'remix/component'
import { css } from 'remix/component'

export type DashcardBarProps = {
  /** The share done, from 0 to 1; the figure says it in words, so the bar is only drawn. */
  share: number
}

/* The design system's `.vdm-dashcard__bar`: a 6 px track. */
const barStyle = css({
  backgroundColor: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-full)',
  display: 'block',
  height: '6px',
  marginTop: '10px',
  overflow: 'hidden',
})

/* Its fill, in success ink, as wide as the share. */
const fillStyle = css({
  backgroundColor: 'var(--text-success)',
  borderRadius: 'inherit',
  display: 'block',
  height: '100%',
})

/** A progress card's share done, under its label. */
export function DashcardBar(handle: Handle<DashcardBarProps>) {
  return () => {
    let { share: given } = handle.props
    let share = Number.isFinite(given) ? Math.min(1, Math.max(0, given)) : 0
    return (
      <span aria-hidden="true" mix={barStyle}>
        <span mix={fillStyle} style={{ width: `${Math.round(share * 1000) / 10}%` }} />
      </span>
    )
  }
}
