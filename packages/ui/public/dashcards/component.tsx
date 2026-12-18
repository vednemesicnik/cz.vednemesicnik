import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<ul>` takes but a class: its `Dashcard`s are the children. */
export type DashcardsProps = Omit<Props<'ul'>, 'class'>

/*
 * The design system's `.vdm-dashcards` (Rozhodnuto 2. 12. 2026): tracks of at least 160 px, so a
 * 390 px phone shows two cards a row and a 912 px column five, every card in a row as tall as the
 * tallest. The grid is the container a wide card's span reads.
 */
const dashcardsStyle = css({
  containerType: 'inline-size',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  gap: '12px',
  gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
  listStyle: 'none',
  margin: 0,
  padding: 0,
})

/** The design system's `Dashcards`: a grid of `Dashcard`s, a band of a dashboard. */
export function Dashcards(handle: Handle<DashcardsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <ul {...attributes} data-dashcards="" mix={[dashcardsStyle, mix]} />
  }
}
