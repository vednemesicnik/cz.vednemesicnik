import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* `7l` draws every card on the doklad the same way: white, a soft shadow and no border. */
const cardStyle = css({
  background: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-sm)',
  padding: '20px 22px',
})

export type DetailCardProps = {
  children?: RemixNode
}

export type DetailCardContext = {
  titleId: string
}

/**
 * One card on the doklad.
 *
 * `DetailCardTitle` gives it its accessible name through `titleId`. A card written without
 * one is an unnamed `<section>` — `generic` in the accessibility tree, not a landmark.
 *
 * The doklad's card only: `send-page` and `resend-page` draw a bordered one on
 * `--color-surface`.
 */
export function DetailCard(handle: Handle<DetailCardProps, DetailCardContext>) {
  let titleId = `${handle.id}-title`
  handle.context.set({ titleId })

  return () => (
    <section aria-labelledby={titleId} mix={cardStyle}>
      {handle.props.children}
    </section>
  )
}
