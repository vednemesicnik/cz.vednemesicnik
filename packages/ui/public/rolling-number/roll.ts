/**
 * How many whole times each place fits into a number, by the place's exponent: 1289 is 1 at
 * place 3, 12 at 2, 128 at 1 and 1289 at 0.
 */
export type Counts = ReadonlyMap<number, number>

/** How one wheel gets from the old number to the new one. */
export type Turn = {
  /**
   * The easing its room opens or closes by, where that differs from `EASING`: from the start of the
   * roll until the digit stands there, so the number widens gently rather than in the moment of the
   * carry.
   */
  opening?: string
  /** The easing its digit comes into view by, or leaves by, where that differs from `EASING`. */
  showing?: string
  /** Digits to turn by: up when positive, down when negative. */
  steps: number
  /** The easing it turns by, where that differs from `EASING`. */
  turning?: string
}

/*
 * The most digits a wheel turns by. A place that gains one gets at most nineteen from the place
 * below it (0 to 19 at the hundreds is 0 to 1 at the thousands), so with this many the place below
 * is always the one that turns it over.
 */
const MOST_STEPS = 19

/* About one for each frame of the roll, so a carry keeps its corners. */
const SAMPLES = 60

/* How hard the spring pulls: higher starts faster and settles for longer. */
const STIFFNESS = 7

/** The roll of the driver and the places under it: `springProgress` as CSS writes it. */
export const EASING = sampled((progress) => progress)

/**
 * Turns the wheels from one number to another as a mechanical counter does, without the hundreds
 * of turns the units would really make.
 *
 * The lowest place that gets there within `MOST_STEPS` drives the roll and turns by its true count.
 * Every place above it waits, and turns by one while the place below passes from 9 to 0, so from
 * 600 to 1200 the thousands appear only once the hundreds run over. The places under the driver
 * would only blur: each makes one whole turn and stops at its digit.
 */
export function roll(from: Counts, to: Counts): Map<number, Turn> {
  /* A place with no count yet was zero; a decimal one was not written, and has nowhere to turn
     from. */
  let before = (place: number) => from.get(place) ?? (place < 0 ? count(to, place) : 0)
  let change = (place: number) => count(to, place) - before(place)

  let places = [...to.keys()].sort((one, other) => one - other)
  let driver =
    places.find(
      (place) => (place >= 0 || from.has(place)) && Math.abs(change(place)) <= MOST_STEPS,
    ) ??
    places.at(-1) ??
    0
  let start = before(driver)
  let distance = change(driver)

  let turns = new Map<number, Turn>()
  for (let place of places) {
    let steps = change(place)
    let turn: Turn = { steps: place < driver ? oneTurn(before(place), count(to, place)) : steps }

    /* Where the wheel stands when the driver has come this far. A place under the driver comes into
       view with it. */
    let size = 10 ** Math.max(place - driver, 0)
    let at = (progress: number) => carriedPosition(start + distance * progress, size)
    let first = at(0)
    if (place > driver && steps !== 0) {
      turn.turning = sampled((progress) => (at(progress) - first) / steps)
    }
    if ((before(place) === 0) !== (count(to, place) === 0)) {
      let shown = (progress: number) => Math.min(at(progress), 1)
      turn.showing = sampled((progress) => Math.abs(shown(progress) - shown(0)))

      let lower = Math.min(start, start + distance)
      let open = (progress: number) =>
        Math.min((start + distance * progress - lower) / (size - lower), 1)
      turn.opening = sampled((progress) => Math.abs(open(progress) - open(0)))
    }
    turns.set(place, turn)
  }
  return turns
}

/**
 * The position of a wheel `size` times slower than the driver: it stands still, and turns to the
 * next digit during the driver's last step before that digit is due.
 */
function carriedPosition(driver: number, size: number): number {
  return Math.floor(driver / size) + Math.max(0, (driver % size) - size + 1)
}

/** To the new digit in the direction of the change, by way of one whole turn. */
function oneTurn(from: number, to: number): number {
  let direction = Math.sign(to - from)
  return direction * (10 + (((((to - from) * direction) % 10) + 10) % 10))
}

/**
 * A spring damped just enough not to swing: it sets off softly, settles slowly and never passes the
 * end, where a wheel would show a digit the number does not hold.
 */
function springProgress(time: number): number {
  let travelled = (at: number) => 1 - (1 + STIFFNESS * at) * Math.exp(-STIFFNESS * at)
  return travelled(time) / travelled(1)
}

/** An easing that follows the driver: `valueAt` its progress, over the time of the roll. */
function sampled(valueAt: (progress: number) => number): string {
  let values = Array.from({ length: SAMPLES + 1 }, (_, index) =>
    Number(valueAt(springProgress(index / SAMPLES)).toFixed(3)),
  )
  return `linear(${values.join(', ')})`
}

function count(counts: Counts, place: number): number {
  return counts.get(place) ?? 0
}
