import { readdir, readFile } from 'node:fs/promises'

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

// The Remix apps draw their pages with the components of @vednemesicnik/ui, whose islands
// hydrate on the apps' component runtime, and run on the server code of
// @vednemesicnik/server-kit, which reads their request context. Every app that declares `remix`,
// and each package as a dependency and a peer, name one version, so no package runs on a
// runtime of its own.
test('the Remix apps and the shared packages declare one remix version', async () => {
  const apps = await readdir(new URL('../apps/', import.meta.url))
  const manifests = await Promise.all(
    apps.map((app) =>
      readManifest(`../apps/${app}/package.json`).catch(() => undefined),
    ),
  )
  const remixApps = apps.filter(
    (_app, index) =>
      manifests[index] && allDependencies(manifests[index]).remix,
  )
  const appVersions = manifests
    .map((manifest) => manifest && allDependencies(manifest).remix)
    .filter((version) => version !== undefined)
  const packageNames = ['ui', 'server-kit']
  const packages = await Promise.all(
    packageNames.map((name) =>
      readManifest(`../packages/${name}/package.json`),
    ),
  )

  // By name, so an app whose manifest went missing cannot pass by not being read.
  expect(remixApps).toEqual(
    expect.arrayContaining(['portal', 'publikace', 'schuzky', 'zadosti']),
  )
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
