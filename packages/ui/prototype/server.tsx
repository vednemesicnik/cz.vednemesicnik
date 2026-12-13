import * as http from 'node:http'
import { fileURLToPath } from 'node:url'
import { createAssetServer } from 'remix/assets'
import { render } from 'remix/middleware/render'
import { staticFiles } from 'remix/middleware/static'
import { createRequestListener } from 'remix/node-fetch-server'
import { createRouter } from 'remix/router'

import { PrototypePage } from './page.tsx'

/*
 * `pnpm prototype`: a component tried out before any app draws it. It runs by hand only, on
 * 127.0.0.1; no app mounts this folder, so nothing here reaches production.
 */

const host = '127.0.0.1'
const port = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 44900
const rootDir = fileURLToPath(new URL('..', import.meta.url))

const assets = createAssetServer({
  allowFiles: ['public/**', 'prototype/public/**', 'ds/fonts/**'],
  allowPackages: ['remix'],
  basePath: '/assets',
  denyFiles: ['**/*.test.*'],
  files: { extensions: ['.woff2'] },
  mounts: { ds: 'ds', npm: 'node_modules', prototype: 'prototype', public: 'public' },
  rootDir,
  sourceMaps: 'external',
})

const pageAssets = {
  scriptEntry: await assets.getScriptEntry('prototype/public/entry.ts'),
  stylesheetHref: await assets.getHref('public/styles.css'),
}

const router = createRouter({
  middleware: [staticFiles(`${rootDir}/favicon`, { index: false }), render({ assets })],
})
router.get(
  '/assets/*path',
  async ({ request }) =>
    (await assets.fetch(request)) ?? new Response('Not Found', { status: 404 }),
)
router.get('/', (context) => context.render(<PrototypePage assets={pageAssets} />))

http
  .createServer(createRequestListener((request) => router.fetch(request)))
  .listen(port, host, () => console.log(`Prototype on http://${host}:${port}`))
