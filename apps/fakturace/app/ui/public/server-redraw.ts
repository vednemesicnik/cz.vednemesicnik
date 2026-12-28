/**
 * Tells an island when the server has drawn it again.
 *
 * A round trip that keeps the document — *Načíst* at the picker, a refused save — renders a
 * hydrated island again instead of mounting a new one, so its setup does not run twice. Whatever
 * the island copied out of its props into setup variables keeps saying what the first page said,
 * while the server has just drawn something else: a picked customer's term, their delivery, their
 * rounding.
 *
 * Every server render hands the island freshly deserialised props, and a local `handle.update()`
 * hands it the same ones, so a changed identity on an object or array prop is the sign — even
 * when the server drew exactly the values it drew before.
 *
 * @param drawn The prop as setup read it.
 * @returns A check for the render function: true once per new drawing, and it takes the new one
 *   as seen.
 */
export function watchRedraw<T extends object>(drawn: T): (current: T) => boolean {
  let seen = drawn

  return (current) => {
    if (current === seen) return false

    seen = current
    return true
  }
}
