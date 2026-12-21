/**
 * Puts off what a field says when it is left until the press that left it ends. A message drawn
 * between the press and the release moves the button under the pointer, and the click is lost.
 *
 * @returns Runs `run` at once, or after the click when a pointer is down.
 */
export function createAfterPress(signal: AbortSignal): (run: () => void) => void {
  let isDown = false
  if (typeof document !== 'undefined') {
    let options = { capture: true, signal }
    let release = () => {
      isDown = false
    }
    document.addEventListener('pointerdown', () => (isDown = true), options)
    document.addEventListener('pointerup', release, options)
    document.addEventListener('pointercancel', release, options)
  }
  return (run) => {
    if (!isDown) {
      run()
      return
    }
    /* The click follows `pointerup` in the same task or the next one. */
    let later = () => setTimeout(() => signal.aborted || run())
    document.addEventListener('pointerup', later, { once: true, signal })
  }
}
