import {
  detectMultipleImportMapSupport,
  importModule,
  preloadShim,
} from 'remix/multiple-import-maps-polyfill'
import { run } from 'remix/component'

import { guardLeaving } from './leaving.ts'
import { resolveFrame } from './resolve-frame.ts'
import { dropRepeatSubmissions } from './waiting.ts'

/*
 * Before `run()`, and the order is the whole point.
 *
 * Listeners run in the order they were added, and `run()` adds the runtime's own — a `submit`
 * listener that records the submission it is about to send, and a `navigate` listener that
 * commits the history entry inside `intercept()`. Registered after those, this one could no
 * longer say no: the press would already be counted.
 *
 * The card's own `submit` listener, in `ui/public/question-dialog.tsx`, comes after the
 * runtime's and needs no such arrangement: the runtime only notes the submission there, and
 * one the card has cancelled starts no navigation.
 */
dropRepeatSubmissions()

/* Before `run()` for the same reason and with the same consequence if it were not: the runtime's
   own `navigate` listener commits the entry inside `intercept()`, and the one screen entitled to
   stop an exit has to be able to say so first. See `leaving.ts`. */
guardLeaving()

/*
 * An island first met on a frame navigation brings its import map in the frame's answer, a
 * second map after the page's own. The browsers at the `.browserslistrc` floor resolve through
 * the first map only, so there its module and its preloads go through the polyfill,
 * which reads every map on the page. A browser that reads them all keeps native loading.
 */
const app = run({
  async loadModule(moduleUrl, exportName) {
    let mod = (await importModule(moduleUrl)) as Record<string, unknown>
    let component = mod[exportName]
    if (typeof component !== 'function') {
      throw new Error(`Unknown component: ${moduleUrl}#${exportName}`)
    }
    return component
  },
  async processClientEntryPreloads(preloads) {
    if (await detectMultipleImportMapSupport()) return preloads

    preloadShim(preloads)
    return []
  },
  resolveFrame,
})

/*
 * The console and nothing else, deliberately.
 *
 * `resolveFrame` renders every HTML answer whatever its status, so what still reaches here
 * is one of three things: the network went away, which leaves the reader on a page that is
 * intact and still true; the sign-in ended, and the redirect to Google cannot be followed from
 * here, until the next press within 10 minutes reaches the sign-in page; or an element answered with something that is not a page and should
 * have carried `data-rmx-document` — our bug, and not a sentence anybody needs in Czech. The
 * failure has to be findable, so it is logged; it does not have to be explained.
 *
 * A visible fallback would also have to be a navigation, and `location.reload()` is not one:
 * the current entry's state is `$rmx`, so the runtime intercepts the reload as well.
 */
app.addEventListener('error', (event) => {
  console.error('Remix UI:', event.error)
})

/*
 * Only under `pnpm app:hmr`, where a server module changed and the document this page was
 * rendered from is stale. Reloading the top frame is a frame navigation rather than a page
 * load, so everything hydrated below it keeps its state — which is the whole point of not
 * calling `location.reload()` here.
 */
if (import.meta.hot) {
  import.meta.hot.on('server:update', async () => {
    try {
      await app.ready()
      await app.frames.top.reload()
    } catch (error) {
      console.error('Error reloading top frame on server update', error)
    }
  })
}
