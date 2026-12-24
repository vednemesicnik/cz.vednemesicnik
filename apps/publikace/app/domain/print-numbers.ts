/**
 * The names of the artworks in a print folder: `obr-01.jpg`, `obr-02.png`, numbered in the order they
 * came. A number never moves to another picture, since the designer may have placed it already.
 */

const PREFIX = 'obr-'

/** The number in a copy's name, 0 for a name somebody changed. */
export function printNumberOf(name: string): number {
  let match = /^obr-(\d+)/.exec(name)
  return match === null ? 0 : Number(match[1])
}

/** The highest number given in the folder: the recorded one, or one on a copy no run wrote down. */
export function lastPrintNumber(recorded: number, names: readonly string[]): number {
  return Math.max(recorded, ...names.map(printNumberOf))
}

/** `obr-07.jpg`: the number and the extension of the stored file. */
export function printName(number: number, storedName: string): string {
  let dot = storedName.lastIndexOf('.')
  let extension = dot === -1 ? '' : storedName.slice(dot)
  return `${PREFIX}${String(number).padStart(2, '0')}${extension}`
}
