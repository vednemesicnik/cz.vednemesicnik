/** The gap between `⋯` and the menu, as `.vdm-menu` puts it below its trigger. */
export const GAP = 6

/** The sides of a box in the window, as `getBoundingClientRect()` gives them. */
export type Sides = { bottom: number; left: number; right: number; top: number }

/**
 * Where the open menu stands, in the coordinates of its anchor, `⋯` or the group around it: the
 * menu's top, the anchor's edge the menu meets (the one `opensFrom` names, or the other where the
 * menu would run past the screen by more from the first) and the group's width. Nothing is
 * measured against the window, whose width and height a page wider than a phone's screen would
 * make wrong. `offset` is how far from there a browser draws a `fixed` box inside a size container
 * that it makes the box's containing block, as `DetailHeader` is; elsewhere it is 0.
 */
export type Place = {
  edge: number
  isFromStart: boolean
  minWidth: number | null
  offset: { left: number; top: number }
  top: number
}

/**
 * The place of a menu already drawn at `place`, whose `offset` is still 0: above `⋯` only where it
 * fits there and not below, and from the anchor's other edge only where it runs past the screen by
 * more than it would from there, as from a `⋯` near the start of a narrow column. `place` itself
 * where nothing changes.
 */
export function measuredPlace({
  anchor,
  drawn,
  place,
  trigger,
  visible,
}: {
  anchor: Sides
  /** The menu's box where the browser drew it. */
  drawn: Sides
  place: Place
  trigger: Sides
  /** The part of the page on the screen. */
  visible: Sides
}): Place {
  let height = drawn.bottom - drawn.top
  let width = drawn.right - drawn.left
  let offset = {
    left: drawn.left - (place.isFromStart ? place.edge : place.edge - width),
    top: drawn.top - place.top,
  }
  let above = trigger.top - GAP - height
  let isAbove = trigger.bottom + GAP + height > visible.bottom && above >= visible.top
  let top = isAbove ? above : place.top
  let overLeft = visible.left - (anchor.right - width)
  let overRight = anchor.left + width - visible.right
  let isFromStart = place.isFromStart
    ? !(overRight > 0 && overLeft < overRight)
    : overLeft > 0 && overRight < overLeft
  /* Less than half a pixel is rounding. */
  let isOffset = Math.hypot(offset.left, offset.top) > 0.5
  if (!isOffset && top === place.top && isFromStart === place.isFromStart) return place
  return { ...place, edge: isFromStart ? anchor.left : anchor.right, isFromStart, offset, top }
}
