/** The record an app reads its configuration from, by its own names. */
export type AppEnvironment = Readonly<Record<string, string | undefined>>

/** An app's record, or why the host does not start the app at all. */
export type AppEnvironmentResult =
  | { environment: AppEnvironment; refusal: null }
  | { environment: null; refusal: string }

/**
 * Builds one app's configuration from this process's environment.
 *
 * One Fly app has one namespace of secrets, and the apps read the same names
 * (`SESSION_SECRET`, `GOOGLE_CLIENT_ID`), so every variable of an app is set under its prefix,
 * `PUBLIKACE_<name>`, `ZADOSTI_<name>`, `SCHUZKY_<name>`, `PORTAL_<name>`, `UKOLY_<name>` or
 * `FAKTURACE_<name>`, and handed over as `<name>`. Nothing else of this process reaches it. `NODE_ENV` is the one value
 * the apps share; it comes from this process, never from a prefixed one, because every production
 * guard in an app hangs on it.
 *
 * On Fly (`FLY_APP_NAME` is set) anything but `production` is refused: an app outside
 * production accepts a public session secret and any token audience.
 *
 * @param prefix The app's prefix, `PUBLIKACE_`, `ZADOSTI_`, `SCHUZKY_`, `PORTAL_`, `UKOLY_` or
 *   `FAKTURACE_`.
 * @param processEnvironment This process's `process.env`.
 * @returns The record, or the reason to refuse.
 */
export function appEnvironment(
  prefix: string,
  processEnvironment: Readonly<Record<string, string | undefined>>,
): AppEnvironmentResult {
  const nodeEnvironment = processEnvironment.NODE_ENV

  if (processEnvironment.FLY_APP_NAME && nodeEnvironment !== 'production') {
    return {
      environment: null,
      refusal: `NODE_ENV is ${nodeEnvironment ?? 'unset'} on Fly, not production`,
    }
  }

  const environment: Record<string, string | undefined> = {}

  for (const [name, value] of Object.entries(processEnvironment)) {
    if (name.startsWith(prefix)) environment[name.slice(prefix.length)] = value
  }

  environment.NODE_ENV = nodeEnvironment

  return { environment, refusal: null }
}
