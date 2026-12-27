/**
 * The headings of a page's sections in its order, read out of its HTML by the `aria-labelledby` that
 * names each `<section>`. Throws on a section that no heading names.
 */
export function readSectionHeadings(html: string): string[] {
  let headings = new Map<string, string>()
  for (let [, attributes = '', content = ''] of html.matchAll(
    /<h[1-6]\b([^>]*)>(.*?)<\/h[1-6]>/gs,
  )) {
    let id = /\sid="([^"]+)"/.exec(attributes)?.[1]
    if (id !== undefined) headings.set(id, content.replaceAll(/<[^>]+>/g, '').trim())
  }

  return [...html.matchAll(/<section\b[^>]*>/g)].map(([tag]) => {
    let heading = headings.get(/\saria-labelledby="([^"]+)"/.exec(tag)?.[1] ?? '')
    if (heading === undefined || heading === '') throw new Error(`No heading names ${tag}`)
    return heading
  })
}
