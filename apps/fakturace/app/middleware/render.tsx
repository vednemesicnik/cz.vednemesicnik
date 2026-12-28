import { render as renderUi } from 'remix/middleware/render'

import { assetServer } from '../assets.ts'

/**
 * `context.render` for every route: a Remix UI node answered as an HTML document.
 *
 * The asset server is the whole of what this has to supply. Handed it, the renderer turns a
 * client entry's `import.meta.url` into a browser module URL and walks the graph behind it —
 * around fifty modules for an island, `remix/component` and everything the island imports from a
 * `public/` directory included — writing each into the head as `modulepreload`. That is what
 * makes the browser ask for the graph in one fan-out instead of finding it a hop at a time.
 * The walk compiles every module once per process and is answered from cache after that,
 * which is what makes it affordable per entry on every render.
 *
 * **A frame's answer is a page whatever its status**, which is the renderer's own policy and
 * the one `app/actions/public/resolve-frame.ts` applies on the client: a form re-rendering
 * itself at `400`, `catchProblems` at `422`, the document panel at `502` — each is a page
 * somebody is meant to read, and each reaches the reader.
 *
 * Two answers still fail, and both fail loudly rather than landing in the page. One that is
 * not `text/html` was never a page — a PDF or a plain-text refusal has nothing that can be
 * diffed into the document, and it means the element should have carried `data-rmx-document`.
 * And a refusal with no body at all leaves nothing to show.
 */
export function render() {
  return renderUi({ assets: assetServer })
}
