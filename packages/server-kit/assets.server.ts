import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type AssetServer, createAssetServer } from 'remix/assets'
import { componentHmr } from 'remix/component-hmr/assets'
import { getContext } from 'remix/middleware/async-context'
import { createContextKey } from 'remix/router'

import { floorTarget } from './browser-target.ts'
import { type Environment, isProduction } from './environment.ts'

/*
 * The design system's copy and the generic components (`@vednemesicnik/ui`), found from this
 * package's own folder, so every app mounts the same one whichever directory it sits in, here
 * and in the image.
 */
const UI_PACKAGE_DIR = fileURLToPath(new URL('../ui', import.meta.url))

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
  /** The design system's share image, which a messenger shows under a shared link. */
  shareImageHref: string
  /**
   * The UI package's `public/styles.css`: the design system's tokens and fonts from its pinned
   * copy, and the rules no component owns. `@import` and `url()` inside it are rewritten to asset
   * URLs, so one link carries the fonts too.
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

export type AppAssetsOptions = {
  environment: Environment
  /**
   * The app's folder, absolute: the one holding `app/`, `node_modules/` and `.browserslistrc`.
   * A host that runs the app beside its own serves the files from here, not from its working
   * directory.
   */
  rootDir: string
  /** The browser runtime's entry, relative to `rootDir` (`app/actions/public/entry.ts`). */
  scriptEntry: string
}

/**
 * Builds an app's asset server and the entry, stylesheet and share image every page links to.
 * Called once per running app; `close()` stops the watcher it keeps outside production and tests.
 */
export async function createAppAssets(options: AppAssetsOptions): Promise<Assets> {
  let { environment, rootDir } = options
  let isDevelopment = environment.NODE_ENV === 'development'
  let isHmr = Boolean(isDevelopment && environment.REMIX_NODE_HMR)
  let uiDir = relative(rootDir, UI_PACKAGE_DIR)

  let server = createAssetServer({
    basePath: '/assets',
    rootDir,
    /*
     * `@vednemesicnik/ui` lives outside the app, so it gets a mount of its own: its files are
     * served at `/assets/ui/…`, which `allowPackages` alone refuses as outside every mount.
     */
    mounts: { app: 'app', npm: 'node_modules', ui: uiDir },
    /*
     * The boundary between server code and the browser. Inside `app/`, a `public/` directory is
     * the whole of what a browser may fetch, so everything else there — controllers, the
     * database, auth — is server-only by being where it is. The shared package keeps the same
     * boundary: its `public/`, which holds the tokens' stylesheet, and the fonts and share image
     * of the design system's copy in `ds/`, never its server components, its manifest or the
     * copy's reference files (`tokens.json`, `components/bundle.css`).
     * `denyFiles` takes back what `public/**` would otherwise hand over, in the app and the
     * package alike, since every pattern resolves from `rootDir`: a `.server.` module an island
     * imported by mistake, and a test sitting beside the code it tests. This package is mounted
     * by nothing.
     */
    allowFiles: [
      'app/routes.ts',
      'app/**/public/**',
      `${uiDir}/public/**`,
      `${uiDir}/ds/fonts/**`,
      `${uiDir}/ds/assets/**`,
    ],
    allowPackages: ['remix'],
    denyFiles: [
      '**/*.server.*',
      'app/**/*.test.*',
      `${uiDir}/**/*.server.*`,
      `${uiDir}/**/*.test.*`,
    ],
    /*
     * The design system's stylesheet pulls its two font files through `url()`, and a page behind
     * a shared link names its share image for a messenger's preview. A leaf file is served only
     * when its extension is listed.
     */
    files: { extensions: ['.woff2', '.jpg'] },
    /* The floor in the app's `.browserslistrc`, which the islands and stylesheet are compiled for. */
    target: floorTarget(rootDir),
    sourceMaps: isDevelopment ? 'external' : undefined,
    minify: !isDevelopment,
    fingerprint: isProduction(environment),
    /*
     * Production serves files that never move, and `remix test` runs with `NODE_ENV=test`, which
     * is what keeps a suite from leaving a watcher behind.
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
      scriptEntry: await server.getScriptEntry(options.scriptEntry),
      server,
      shareImageHref: await server.getHref(`${uiDir}/ds/assets/og-share.jpg`),
      stylesheetHref: await server.getHref(`${uiDir}/public/styles.css`),
    }
  } catch (error) {
    await server.close()
    throw error
  }
}
