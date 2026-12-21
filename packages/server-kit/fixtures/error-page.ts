import { textOf } from './test-browser.ts'

/** What a browser and its runtime ask for when a person opens a page or sends a form. */
export const PAGE_REQUEST = { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }

/** The error page as a person reads it: its status, title, links and the note under the card. */
export type DrawnErrorPage = {
  links: { href: string; label: string }[]
  /** What the page says, every space a plain one. */
  text: string
  status: number
  title: string
}

/**
 * Reads an answer as the shared error page.
 *
 * @throws When the answer is not a page, or a browser may keep it.
 */
export async function readErrorPage(
  response: Response | Promise<Response>,
): Promise<DrawnErrorPage> {
  let answer = await response
  let { headers, status } = answer
  if (!headers.get('Content-Type')?.startsWith('text/html')) {
    throw new Error(`${status} came as ${headers.get('Content-Type')}, not as a page.`)
  }
  if (headers.get('Cache-Control') !== 'no-store') throw new Error('The page may be kept.')

  let html = await textOf(answer)
  let body = html.slice(html.indexOf('<body'))
  let plain = (part: string) =>
    part
      .replaceAll(/<[^>]*>/g, ' ')
      .replaceAll(/\s+/g, ' ')
      .trim()
  return {
    links: [...body.matchAll(/<a [^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
      ([, href = '', label = '']) => ({ href, label: plain(label) }),
    ),
    status,
    text: plain(body),
    title: plain(/<title>(.*?)<\/title>/.exec(html)?.[1] ?? ''),
  }
}
