/**
 * Counts what each key did in the last `window`, in memory.
 *
 * @returns Takes a place for `key`, or answers `false` when it already has `cap` of them.
 */
export function countRecent(
  cap: number,
  window: Temporal.Duration,
): (key: string, at: Temporal.Instant) => boolean {
  let taken = new Map<string, Temporal.Instant[]>()
  return (key, at) => {
    let since = at.subtract(window)
    let recent = (taken.get(key) ?? []).filter(
      (moment) => Temporal.Instant.compare(moment, since) > 0,
    )
    let hasRoom = recent.length < cap
    if (hasRoom) recent.push(at)
    taken.set(key, recent)
    return hasRoom
  }
}
