import { fileURLToPath } from 'node:url'
import { type AssetServer, createAssetServer } from 'remix/assets'
import { componentHmr } from 'remix/component-hmr/assets'
import { getContext } from 'remix/middleware/async-context'
import { createContextKey } from 'remix/router'

import { type Environment, isProduction } from './auth/environment.server.ts'
import { floorTarget } from './browser-target.ts'

/*
 * The repository, whichever directory the process was started in: a host that runs the app beside
 * its own serves these files from here, not from its working directory.
 */
const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url))

/**
 * The design system's copy and the generic components (`@vednemesicnik/ui`), relative to
 * `ROOT_DIR`, as the workspace lays them out here and in the image.
 */
const UI_DIR = '../../packages/ui'

type ScriptEntry = Awaited<ReturnType<AssetServer['getScriptEntry']>>

/** The asset server and the addresses every page links to. */
export type Assets = {
  close(): Promise<void>
  /**
   * The browser runtime's entry: its URL and the import map its graph resolves through. The
   * document carries the map even on a page with no island, because the entry itself imports
   * `remix/component` bare.
   */
  scriptEntry: ScriptEntry
  server: AssetServer
  /** The design system's share image, which a messenger shows under a shared link (`02c`). */
  shareImageHref: string
  /**
   * The magazine's design system, tokens and components, from the pinned copy beside it.
   * `@import` and `url()` inside it are rewritten to asset URLs, so one link carries the fonts
   * too.
   */
  stylesheetHref: string
}

/** The app's assets on this request, which `serveAssets()` puts there for the page shell. */
export const AppAssets = createContextKey<Assets>()

/** The assets of the app answering the request being drawn. */
export function requestAssets(): Assets {
  let assets = getContext().get(AppAssets)
  if (assets === undefined) throw new Error('serveAssets() must run before a page is drawn.')
  return assets
}

/**
 * Builds the asset server and the entry and stylesheet every page links to. Called once per
 * running app; `close()` stops the watcher it keeps outside production and tests.
 */
export async function createAssets(environment: Environment): Promise<Assets> {
  let isDevelopment = environment.NODE_ENV === 'development'
  let isHmr = Boolean(isDevelopment && environment.REMIX_NODE_HMR)

  let server = createAssetServer({
    basePath: '/assets',
    rootDir: ROOT_DIR,
    /*
     * `@vednemesicnik/ui` lives outside the app, so it gets a mount of its own: its files are
     * served at `/assets/ui/…`, which `allowPackages` alone refuses as outside every mount.
     */
    mounts: { app: 'app', npm: 'node_modules', ui: UI_DIR },
    /*
     * The boundary between server code and the browser. Inside `app/`, a `public/` directory is
     * the whole of what a browser may fetch, so everything else there — controllers, the
     * database, auth — is server-only by being where it is. The shared package keeps the same
     * boundary: its `public/` and the design system's copy in `ds/`, never its server
     * components or manifest (a README in `ds/` has no extension `files` serves). `denyFiles`
     * takes back what `public/**` would otherwise hand over, in the app and the package alike,
     * since every pattern resolves from `rootDir`: a `.server.` module an island imported by
     * mistake, and a test sitting beside the code it tests.
     */
    allowFiles: ['app/routes.ts', 'app/**/public/**', `${UI_DIR}/public/**`, `${UI_DIR}/ds/**`],
    allowPackages: ['remix'],
    denyFiles: [
      '**/*.server.*',
      'app/**/*.test.*',
      `${UI_DIR}/**/*.server.*`,
      `${UI_DIR}/**/*.test.*`,
    ],
    /*
     * The design system's stylesheet pulls its two font files through `url()`, and the pages
     * behind a shared link name its share image for a messenger's preview (`02c`). A leaf file is
     * served only when its extension is listed.
     */
    files: { extensions: ['.woff2', '.jpg'] },
    /* The floor in `.browserslistrc`, which the islands and stylesheet are compiled for. */
    target: floorTarget(ROOT_DIR),
    sourceMaps: isDevelopment ? 'external' : undefined,
    minify: !isDevelopment,
    fingerprint: isProduction(environment),
    /*
     * Production serves files that never move, and `remix test` runs with `NODE_ENV=test`, which
     * is what keeps the suite from leaving a watcher behind.
     */
    watch: isDevelopment,
    hmr: isHmr
      ? {
          channel: async () => (await import('remix/node-hmr/runtime')).createBrowserHmrChannel(),
          moduleImporter: 'remix/multiple-import-maps-polyfill',
        }
      : undefined,
    scripts: { loaders: isHmr ? [componentHmr()] : undefined },
  })

  try {
    return {
      close: () => server.close(),
      scriptEntry: await server.getScriptEntry('app/actions/public/entry.ts'),
      server,
      shareImageHref: await server.getHref(`${UI_DIR}/ds/assets/og-share.jpg`),
      stylesheetHref: await server.getHref(`${UI_DIR}/ds/styles.css`),
    }
  } catch (error) {
    await server.close()
    throw error
  }
}
