import { readdir, readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { expect, test } from 'vitest'

type Manifest = {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

const readManifest = async (path: string): Promise<Manifest> =>
  JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))

const allDependencies = (manifest: Manifest) => ({
  ...manifest.devDependencies,
  ...manifest.dependencies,
})

// The host and the web run in one process. A package both declare must have one version,
// so pnpm links one copy: the instrument then initialises the Sentry client the web
// reports to, and the host's React Router is the one the build was made with.
test('the host and the web declare every shared package at the same version', async () => {
  const host = allDependencies(await readManifest('../package.json'))
  const web = allDependencies(await readManifest('../apps/web/package.json'))

  const shared = Object.keys(host).filter((name) => name in web)
  const hostVersions = Object.fromEntries(
    shared.map((name) => [name, host[name]]),
  )
  const webVersions = Object.fromEntries(
    shared.map((name) => [name, web[name]]),
  )

  expect(shared).toContain('react-router')
  expect(shared).toContain('@sentry/react-router')
  expect(hostVersions).toEqual(webVersions)
})

const packageNames = ['ui', 'server-kit']

/** Every app that declares `remix`, by its folder, with the version it names. */
const readRemixApps = async (): Promise<Map<string, string>> => {
  const apps = await readdir(new URL('../apps/', import.meta.url))
  const versions = await Promise.all(
    apps.map(async (app) => {
      const manifest = await readManifest(`../apps/${app}/package.json`).catch(
        () => undefined,
      )
      return [app, manifest && allDependencies(manifest).remix] as const
    }),
  )
  return new Map(
    versions.filter(
      (entry): entry is readonly [string, string] => entry[1] !== undefined,
    ),
  )
}

// By name, so an app whose manifest went missing cannot pass by not being read.
const REMIX_APPS = [
  'fakturace',
  'portal',
  'publikace',
  'schuzky',
  'ukoly',
  'zadosti',
]

// The Remix apps draw their pages with the components of @vednemesicnik/ui, whose islands
// hydrate on the apps' component runtime, and run on the server code of
// @vednemesicnik/server-kit, which reads their request context. Every app that declares `remix`,
// and each package as a dependency and a peer, name one version, so no package runs on a
// runtime of its own.
test('the Remix apps and the shared packages declare one remix version', async () => {
  const remixApps = await readRemixApps()
  const appVersions = [...remixApps.values()]
  const packages = await Promise.all(
    packageNames.map((name) =>
      readManifest(`../packages/${name}/package.json`),
    ),
  )

  expect([...remixApps.keys()]).toEqual(expect.arrayContaining(REMIX_APPS))
  expect(
    new Set([
      ...appVersions,
      ...packages.flatMap((manifest) => [
        manifest.peerDependencies?.remix,
        manifest.dependencies?.remix,
      ]),
    ]),
  ).toEqual(new Set([appVersions[0]]))
})

// One version is not enough: pnpm links a second store directory when a package's peers differ.
// The UI package's components would then load another `remix`, and `CsrfField` would read the
// async context of a copy the app's middleware never filled; so would the server kit's
// `requestAssets()`.
test('the Remix apps and the shared packages run on the same copy of remix', async () => {
  const remixApps = await readRemixApps()
  const folders = [
    ...[...remixApps.keys()].map((app) => `apps/${app}`),
    ...packageNames.map((name) => `packages/${name}`),
  ]
  const copies = await Promise.all(
    folders.map(async (folder) => {
      const link = new URL(`../${folder}/node_modules/remix`, import.meta.url)
      return [folder, await realpath(fileURLToPath(link))]
    }),
  )

  expect([...remixApps.keys()]).toEqual(expect.arrayContaining(REMIX_APPS))
  expect(Object.fromEntries(copies)).toEqual(
    Object.fromEntries(folders.map((folder) => [folder, copies[0][1]])),
  )
})
