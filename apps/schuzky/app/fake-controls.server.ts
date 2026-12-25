/*
 * What the sections of the fake app's controls share (`fake-app.server.ts`).
 */

export const CONTROLS_PATH = '/_fake'

/** After a change, the controls again. */
export function backToControls(): Response {
  return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
}
