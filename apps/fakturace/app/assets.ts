import { floorTarget } from '@vednemesicnik/server-kit/browser-target.ts'
import { createAssetServer } from 'remix/assets'
import { componentHmr } from 'remix/component-hmr/assets'

const rootDir = process.cwd()
const nodeEnv = process.env.NODE_ENV ?? 'development'
const isDevelopment = nodeEnv === 'development'

/*
 * `REMIX_NODE_HMR` is set by `node-hmr` in the process it supervises, so this is false under
 * `pnpm app:dev` and true under `pnpm app:hmr` — the difference being a parent process that
 * owns a browser event channel and a file watcher for this server to borrow.
 */
const isHmr = Boolean(isDevelopment && process.env.REMIX_NODE_HMR)

export const assetServer = createAssetServer({
  basePath: '/assets',
  rootDir,
  /*
   * `allowFiles`, `allowPackages` and `denyFiles` are the boundary between server code and
   * the browser, and inside `app/` a `public/` directory is the whole of it. A module is
   * fetchable because of where it sits, so an island's entire graph — the money rules it
   * imports, the style mixins it composes — sits in `public/` beside the narrowest owner
   * that needs it. Everything else in `app/` is server-only by default, which is the
   * answer for controllers, data access and auth without naming any of them.
   *
   * Type-only imports never reach here: they are erased before a module is served, so an
   * island may `import type` from anywhere in `app/` and ten domain modules do exactly that.
   *
   * `denyFiles` wins over `allowFiles`, and both entries exist to take something back that
   * `public/**` would otherwise hand over. `.server.` makes the suffix mean what it says —
   * TypeScript will happily let an island import a `.server.ts`, and this turns that into
   * a refusal instead of shipping the invoice store to the browser. `*.test.*` is what lets
   * a test keep sitting beside the code it tests: `app/domain/public/money.test.ts` is a
   * file the asset server can find and must never serve.
   *
   * `app/routes.ts` is allowed beside the `public/` rule rather than inside it, because it
   * is one file rather than a place: the route contract is the same for both sides, and a
   * browser module builds its URLs from it instead of writing them out. No island here needs
   * it yet — it is listed because the convention is the pair, and an island that reaches for
   * `routes.*.href(...)` should find it working rather than refused.
   *
   * `allowPackages` names what the browser reaches on the other side of the boundary: the
   * framework, because an island imports `remix/component`, and not the directory it happens to be
   * installed in. What `remix` itself depends on comes along without being listed; what it
   * only declares as a peer does not, which is how a database driver stays out. A package
   * file still has to sit under a mount to be reachable at all, and the asset server's own
   * defaults are the ones that carry it: `app/` at `/app`, `node_modules/` at `/npm`. They
   * are what this file wants, so `mounts` goes unnamed rather than restated.
   */
  allowFiles: ['app/routes.ts', 'app/**/public/**'],
  allowPackages: ['remix'],
  denyFiles: ['**/*.server.*', 'app/**/*.test.*'],
  /*
   * Read from `.browserslistrc`, the one place the floor is written.
   * Lowering the islands' JavaScript is the only place a support policy has teeth here;
   * the CSS never passes through a build step at all, so for `light-dark()` and `pow()`
   * the floor is a promise the reviewer keeps, not the compiler.
   */
  target: floorTarget(rootDir),
  sourceMaps: isDevelopment ? 'external' : undefined,
  minify: !isDevelopment,
  /*
   * Watching is what HMR is built on — a browser module cannot be replaced in a page nobody
   * noticed changed. Production serves files that never move, and the suite runs with
   * `NODE_ENV=test` — set by `remix test` itself, not by the script — which is what keeps
   * `pnpm test` from leaving a watcher behind.
   */
  watch: isDevelopment,
  /*
   * The channel the browser listens on, and the transform that makes an island replaceable
   * rather than reloadable. Both belong to the parent process: `remix/node-hmr/runtime`
   * resolves only inside a supervised child, so the import has to be reached for at the
   * moment it is known to work rather than at the top of the file.
   *
   * An update arrives with its own import map, appended after the page's first one, and
   * the browsers at the `.browserslistrc` floor resolve through the first map alone.
   * `moduleImporter` loads the update through the polyfill that reads all of them.
   */
  hmr: isHmr
    ? {
        channel: async () => (await import('remix/node-hmr/runtime')).createBrowserHmrChannel(),
        moduleImporter: 'remix/multiple-import-maps-polyfill',
      }
    : undefined,
  scripts: { loaders: isHmr ? [componentHmr()] : undefined },
})

/**
 * The browser runtime's entry: its URL, and the import map its graph resolves through.
 *
 * The asset server leaves some of what the graph imports as bare names, so the document has to
 * carry that map before the entry runs. The renderer adds the maps of the islands it meets,
 * and a page with no island would otherwise have none.
 */
export const scriptEntry = await assetServer.getScriptEntry('app/actions/public/entry.ts')
