/**
 * How many uploads an app holds in memory at once: `run` starts when one of the `count` places is
 * free, in the order it was asked for, and keeps the place until it ends. The apps share one
 * process and its memory, which a class sending photos together would otherwise fill.
 *
 * A body's deadline belongs inside `run`, so it does not pass while the upload waits its turn.
 */
export function createBodySlots(count: number): <T>(run: () => Promise<T>) => Promise<T> {
  let free = count
  let waiting: (() => void)[] = []

  return async function withBodySlot(run) {
    if (free === 0) await new Promise<void>((resolve) => waiting.push(resolve))
    else free -= 1
    try {
      return await run()
    } finally {
      /* The place goes straight to the next in line, so nobody who comes now takes it first. */
      let next = waiting.shift()
      if (next === undefined) free += 1
      else next()
    }
  }
}
