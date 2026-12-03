// Each app's domain, which Fly serves on its own certificate beside the web's, and its name on
// this computer, where it comes before the web's `*.localhost`. Lower-case, as `URL` gives a
// hostname.

/** Publikace's hosts. */
export const PUBLICATIONS_HOSTS: ReadonlySet<string> = new Set([
  'publikace.vednemesicnik.cz',
  'publikace.localhost',
])

/** Účty's hosts. */
export const ACCOUNTS_HOSTS: ReadonlySet<string> = new Set([
  'ucty.vednemesicnik.cz',
  'ucty.localhost',
])
