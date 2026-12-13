import { html } from 'remix/html-template'

/*
 * What the sections of the fake app's controls share (`fake-app.server.ts`).
 */

export const CONTROLS_PATH = '/_fake'

/** A button for each of `choices`, the one that holds locked and marked. */
export function choiceList<Key extends string>(
  action: string,
  name: string,
  choices: readonly { key: Key; label: string }[],
  current: Key,
) {
  return choices.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${action}">
          <input type="hidden" name="${name}" value="${key}" />
          <button type="submit" ${key === current ? html`disabled` : ''}>${label}</button>
          ${key === current ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
}

/** After a change, the controls again. */
export function backToControls(): Response {
  return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
}
