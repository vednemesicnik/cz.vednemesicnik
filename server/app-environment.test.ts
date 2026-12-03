import { describe, expect, test } from 'vitest'

import { appEnvironment } from './app-environment.ts'

const publicationsEnvironment = (
  processEnvironment: Readonly<Record<string, string | undefined>>,
) => appEnvironment('PUBLIKACE_', processEnvironment)

describe('appEnvironment', () => {
  test("hands each app its own prefix's variables only", () => {
    const processEnvironment = {
      NODE_ENV: 'production',
      PUBLIKACE_SESSION_SECRET: 'publikace-secret',
      UCTY_ADMIN_EMAIL: 'spravce@vednemesicnik.test',
      UCTY_SESSION_SECRET: 'ucty-secret',
    }

    expect(appEnvironment('UCTY_', processEnvironment).environment).toEqual({
      ADMIN_EMAIL: 'spravce@vednemesicnik.test',
      NODE_ENV: 'production',
      SESSION_SECRET: 'ucty-secret',
    })
    expect(publicationsEnvironment(processEnvironment).environment).toEqual({
      NODE_ENV: 'production',
      SESSION_SECRET: 'publikace-secret',
    })
  })

  test('hands over the PUBLIKACE_ variables by their own names', () => {
    const result = publicationsEnvironment({
      NODE_ENV: 'production',
      PUBLIKACE_APP_ORIGIN: 'https://publikace.vednemesicnik.test',
      PUBLIKACE_SESSION_SECRET: 'publikace-secret',
    })

    expect(result).toEqual({
      environment: {
        APP_ORIGIN: 'https://publikace.vednemesicnik.test',
        NODE_ENV: 'production',
        SESSION_SECRET: 'publikace-secret',
      },
      refusal: null,
    })
  })

  test("leaves out the web's variables of the same name", () => {
    const { environment } = publicationsEnvironment({
      GOOGLE_CLIENT_ID: 'web-client',
      NODE_ENV: 'production',
      SESSION_SECRET: 'web-secret',
    })

    expect(environment).toEqual({ NODE_ENV: 'production' })
  })

  test('takes NODE_ENV from the process, never from PUBLIKACE_NODE_ENV', () => {
    const { environment } = publicationsEnvironment({
      NODE_ENV: 'production',
      PUBLIKACE_NODE_ENV: 'development',
    })

    expect(environment?.NODE_ENV).toBe('production')
  })

  test('refuses anything but production on Fly', () => {
    const result = publicationsEnvironment({
      FLY_APP_NAME: 'cz-vednemesicnik',
      NODE_ENV: 'development',
      PUBLIKACE_SESSION_SECRET: 'publikace-secret',
    })

    expect(result).toEqual({
      environment: null,
      refusal: 'NODE_ENV is development on Fly, not production',
    })
  })

  test('starts outside production off Fly', () => {
    const { refusal } = publicationsEnvironment({ NODE_ENV: 'development' })

    expect(refusal).toBeNull()
  })
})
