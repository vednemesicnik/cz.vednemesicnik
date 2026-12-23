/* Where a dragged row of an `OrderList` lands and how fast the window scrolls under it. */

/**
 * The place a dragged row lands at: after every other row whose middle its top edge has passed. It
 * reads the rows as if the dragged one were not there, so the answer depends on the pointer alone
 * and a row that made room does not move the line it was crossed at.
 *
 * @param heights The heights of all the rows, in the order the drag started from.
 * @param from The place of the dragged row in it.
 * @param top The top edge of the dragged row, from the top of the list.
 * @returns The place, counted from 0.
 */
export function landingPlace(heights: readonly number[], from: number, top: number): number {
  let edge = 0
  let place = 0
  for (let height of heights.toSpliced(from, 1)) {
    if (top <= edge + height / 2) break
    edge += height
    place += 1
  }
  return place
}

/** The lowest top edge a dragged row can have and stay within its list. */
export function lowestTop(heights: readonly number[], from: number): number {
  return heights.toSpliced(from, 1).reduce((sum, height) => sum + height, 0)
}

/* The band along the window's top and bottom edge in which a drag scrolls the page. */
const SCROLL_BAND = 64
const SCROLL_MOST = 12

/**
 * How far the page scrolls in one frame of a drag, in pixels, negative towards its top: faster the
 * closer the pointer is to the window's edge, and only while the list goes on past that edge.
 */
export function scrollStep(options: {
  /** The list's bottom edge in the window. */
  bottom: number
  /** The pointer's distance from the window's top. */
  pointer: number
  /** The list's top edge in the window. */
  top: number
  windowHeight: number
}): number {
  let { bottom, pointer, top, windowHeight } = options
  let intoTop = SCROLL_BAND - pointer
  let intoBottom = pointer - (windowHeight - SCROLL_BAND)
  if (intoTop > 0 && top < SCROLL_BAND) return -speed(intoTop)
  if (intoBottom > 0 && bottom > windowHeight - SCROLL_BAND) return speed(intoBottom)
  return 0
}

function speed(into: number): number {
  return Math.min(SCROLL_MOST, (into / SCROLL_BAND) * SCROLL_MOST)
}
