import type { ResolveFrameOptions } from 'remix/component'

import { takeAnswer } from './frame-answers.ts'
import { beginWaiting } from './waiting.ts'

/**
 * How an intercepted navigation fetches the page it is navigating to.
 *
 * `run()` progressively enhances every same-origin link and form into a frame navigation,
 * and this is the fetch behind each one. It stands in for the library's `defaultResolveFrame`
 * because of the status policy below, the wait it draws, and the one answer it may be handed
 * instead of asking for it.
 *
 * ## An HTML answer is a page, whatever its status
 *
 * A refusal here is a page somebody is meant to read. Every form's validation failure
 * re-renders itself at **400**, carrying the errors *and* everything that was typed.
 * `catchProblems` renders `ProblemPage` at **422**, and the send screen its own banner at
 * **422** — `9g`'s rule that what blocks belongs on the screen it happened on. The document
 * panel reports Drive at **502**. Under a resolver that rejects, each of those is discarded:
 * the URL moves, the page does not, and the person is looking at a form that appears to have
 * ignored them.
 *
 * The library's resolver renders an HTML answer up to **500**, which covers the first three,
 * and rejects from there — so the Drive report is the one only this keeps.
 *
 * So the status is not consulted. `unwrapFrameResolution` does not look at it either —
 * returning a `Response` at any status is the customisation the library names.
 *
 * ## The answer goes back whole, and the redirect rides on it
 *
 * `unwrapFrameResolution` reads `redirected` and `url` off a `Response` and hands the runtime
 * a `redirectedTo`, which is what moves the top frame to the address the submission landed on.
 * The same function accepts a stream or a string, and for those there is nothing to read: the
 * frame draws the right page and the address bar keeps pointing at the form that was posted.
 * Every `return` below is therefore the `Response` itself, the stashed one included.
 *
 * ## Anything that is not HTML was never a page
 *
 * A PDF, a plain-text refusal, an image: the runtime has nothing it can diff into the
 * document, and rendering one produces garbage where the page was. Such an answer means the
 * element should have carried `data-rmx-document` and left the navigation to the browser, so this
 * throws — loudly, into the `error` event the app runtime dispatches — rather than quietly
 * making a mess. `Content-Type` is the test because it is the only thing about a response
 * that says whether it is a page.
 *
 * ## `Accept` is load-bearing
 *
 * A preference has two callers and answers them differently (`actions/preference-answer.ts`): the
 * island asks for JSON and gets `204`, a submitted form gets the redirect. Asking for HTML here is what
 * keeps an intercepted submission on the second answer — a `204` reaching it would be silent.
 *
 * ## The wait belongs here because every frame passes through here
 *
 * `beginWaiting` draws `9g`'s thin line once the answer is more than 300 ms late, and takes
 * it away whatever the answer turns out to be — a refusal is an answer. It wraps the fetch
 * and not the render, because what it reports is the server's silence and not the diff.
 *
 * It is handed the frame being resolved, because the line is the top edge of the piece of
 * screen that is changing: a named frame lights its own, and the top frame — which has no
 * name — lights the one across the window.
 *
 * ## The one answer that arrives before the render does
 *
 * `ui/public/question-dialog.tsx` fetches first and draws afterwards — the question before the
 * card opens, the act's answer before the screen under it is repainted. What it fetched is
 * stashed, and taken here by the render it was fetched for, so the server is asked once.
 * Everything else asks.
 */
export async function resolveFrame(src: string, options?: ResolveFrameOptions): Promise<Response> {
  let answered = takeAnswer(src)
  if (answered !== undefined) return answered

  let stopWaiting = beginWaiting(options?.target)
  let response: Response
  try {
    response = await fetch(src, {
      body: encodeSubmission(options),
      headers: { Accept: 'text/html' },
      method: options?.method,
      signal: options?.signal,
    })
  } finally {
    stopWaiting()
  }

  /* Lowercased because a media type is case-insensitive and only the comparison here cares
     — a proxy answering `TEXT/HTML` would otherwise turn a page into a refused navigation. */
  let contentType = (response.headers.get('Content-Type') ?? '').toLowerCase()
  if (!contentType.startsWith('text/html')) {
    throw new Error(
      `Frame answer is not a page: ${src} replied ${response.status} as ${contentType || 'nothing in particular'}`,
    )
  }

  return response
}

/**
 * The submission, encoded the way the form asked for.
 *
 * All three encodings a form can name are here, `text/plain` too although no form uses it: one
 * left out would send its body under the wrong encoding and say nothing.
 */
function encodeSubmission(options?: ResolveFrameOptions): BodyInit | undefined {
  let formData = options?.formData
  let method = options?.method
  if (!formData || !method || ['get', 'head'].includes(method.toLowerCase())) return

  let encType = options?.encType
  if (encType === 'text/plain') {
    let text = ''
    for (let [name, value] of formData) {
      let line = typeof value === 'string' ? value : value.name
      text += `${normalizeLineBreaks(name)}=${normalizeLineBreaks(line)}\r\n`
    }
    return new Blob([text], { type: 'text/plain' })
  }

  /* Multipart is the `FormData` itself: `fetch` writes the boundary, which nothing else can
     do without knowing what it chose. The signature upload is the one form that needs it. */
  if (encType !== 'application/x-www-form-urlencoded') return formData

  let body = new URLSearchParams()
  for (let [name, value] of formData) {
    body.append(name, typeof value === 'string' ? value : value.name)
  }
  return body
}

function normalizeLineBreaks(value: string): string {
  return value.replace(/\r\n|\r|\n/g, '\r\n')
}
