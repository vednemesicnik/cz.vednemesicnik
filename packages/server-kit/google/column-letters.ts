/** `A`, `Z`, `AA`: the letters a spreadsheet names a column by, counted from 0. */
export function columnLetters(index: number): string {
  let letter = String.fromCharCode(65 + (index % 26))
  return index < 26 ? letter : `${columnLetters(Math.floor(index / 26) - 1)}${letter}`
}
