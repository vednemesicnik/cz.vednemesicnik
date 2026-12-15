/** What a meeting says of itself, as it is stored. */
export type Details = { description: string; place: string; title: string }

/** Some of a meeting's texts; one left out is not spoken of. */
export type DetailTexts = { description?: string; place?: string; title?: string }

export const DETAILS = ['title', 'description', 'place'] as const

/** Those of `texts` that `current` does not have, an emptied one left out: nobody misses it. */
export function textsNotIn(current: Details, texts: DetailTexts): DetailTexts {
  let kept: DetailTexts = {}
  for (let name of DETAILS) {
    let text = texts[name]
    if (text !== undefined && text !== '' && text !== current[name]) kept[name] = text
  }
  return kept
}

/** Whether `current` says everything `texts` do. */
export function hasTexts(current: Details, texts: DetailTexts): boolean {
  return DETAILS.every((name) => texts[name] === undefined || texts[name] === current[name])
}
