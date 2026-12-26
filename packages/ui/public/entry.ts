import { run } from 'remix/component'
import {
  detectMultipleImportMapSupport,
  importModule,
  preloadShim,
} from 'remix/multiple-import-maps-polyfill'

import { resolvePage } from './resolve-page.ts'

/*
 * Starts the browser runtime on every page of every Remix app: it hydrates the islands the page
 * draws and takes over its forms and links. The server kit's `createAppAssets()` names it as the
 * script entry, so an app has none of its own.
 */
const app = run({
  async loadModule(moduleUrl, exportName) {
    let loaded = await importModule(moduleUrl)
    let Component = loaded[exportName]
    if (typeof Component !== 'function') {
      throw new Error(`Unknown component: ${moduleUrl}#${exportName}`)
    }
    return Component
  },
  async processClientEntryPreloads(preloads) {
    if (await detectMultipleImportMapSupport()) return preloads

    preloadShim(preloads)
    return []
  },
  resolveFrame: resolvePage,
})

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
