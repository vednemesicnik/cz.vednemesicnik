import { AppAssets } from '@vednemesicnik/server-kit/assets.server.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'

import { createAssets } from './assets.ts'
import type { AccessRule } from './auth/access.server.ts'
import { createSignedInUntilCookie } from './auth/session.server.ts'
import type { Environment } from './environment.server.ts'
import { type Editor, loadEditor } from './middleware/auth.server.ts'
import { createThemeCookie } from './middleware/theme.server.ts'

/*
 * What a test that drives a controller on a router of its own puts in place of the parts
 * `createFakturace` hands the real router.
 */

export const TEST_ENVIRONMENT: Environment = { NODE_ENV: 'test' }

/** The app's own asset server, one per test file. */
export const testAssets = await createAssets(TEST_ENVIRONMENT)

export const testThemeCookie = createThemeCookie(TEST_ENVIRONMENT)

/** `render()` with the assets the page shell asks for, as `serveAssets()` leaves them there. */
export function renderPages(): ReturnType<typeof render> {
  let draw = render(testAssets)
  return (context, next) => {
    context.set(AppAssets, testAssets)
    return draw(context, next)
  }
}

/** Whoever signs in administers too, so one session reaches every screen. */
export const everybodyAdministers = { isAdministrator: async () => true }

/** A group everybody is in, so the only way out of a test is a session with nobody in it. */
const everybody: AccessRule = {
  async decide() {
    return { displayName: null, standing: 'member' }
  },
}

/**
 * The app's own `loadEditor()` over that group. The session says who is signed in, under
 * `EDITOR_SESSION_KEY`, and `people` who they are.
 */
export function loadTestEditor(people: Parameters<typeof loadEditor>[0]['people']) {
  return loadEditor(
    { access: everybody, administrators: everybodyAdministers, people },
    {
      origin: 'http://localhost',
      signedInUntil: createSignedInUntilCookie(TEST_ENVIRONMENT),
    },
  )
}

/** People with one person in them, whoever the session names. */
export function onlyPerson(
  { displayName, email }: Pick<Editor, 'displayName' | 'email'>,
  id = 'a1',
) {
  return {
    async findPersonByEmail() {
      return { displayName, email, id, issuerLabel: 'Vystavil', signature: null } as const
    },
  }
}
