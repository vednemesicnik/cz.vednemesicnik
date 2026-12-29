// Each app's domain, which Fly serves on its own certificate beside the web's, and its name on
// this computer, where it comes before the web's `*.localhost`. Lower-case, as `URL` gives a
// hostname.

/** Publikace's hosts. */
export const PUBLIKACE_HOSTS: ReadonlySet<string> = new Set([
  'publikace.vednemesicnik.cz',
  'publikace.localhost',
])

/** Žádosti's hosts. */
export const ZADOSTI_HOSTS: ReadonlySet<string> = new Set([
  'zadosti.vednemesicnik.cz',
  'zadosti.localhost',
])

/** Schůzky's hosts. */
export const SCHUZKY_HOSTS: ReadonlySet<string> = new Set([
  'schuzky.vednemesicnik.cz',
  'schuzky.localhost',
])

/** Portál's hosts. */
export const PORTAL_HOSTS: ReadonlySet<string> = new Set([
  'portal.vednemesicnik.cz',
  'portal.localhost',
])

/** Úkoly's hosts. */
export const UKOLY_HOSTS: ReadonlySet<string> = new Set([
  'ukoly.vednemesicnik.cz',
  'ukoly.localhost',
])

/** Fakturace's hosts. */
export const FAKTURACE_HOSTS: ReadonlySet<string> = new Set([
  'fakturace.vednemesicnik.cz',
  'fakturace.localhost',
])
