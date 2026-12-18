/* The words of an order mode, the links' (`15c`) and the sections' (`20a`), as the copywriter
   settled them for the links (thread qmguc3yh). */

/** What _Výš_ says to a screen reader, since it shows an arrow alone: _Výš: Publikace_. */
export function moveUpLabel(name: string): string {
  return `Výš: ${name}`
}

/** What _Níž_ says to a screen reader: _Níž: Publikace_. */
export function moveDownLabel(name: string): string {
  return `Níž: ${name}`
}

/** The heading of a list being ordered: _Redakce · řazení_. */
export function orderingTitle(listName: string): string {
  return `${listName} · řazení`
}
