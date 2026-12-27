import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { DialogText } from '../public/dialog-text/component.tsx'
import { renderInRequest } from '../render-in-request.ts'
import { QuestionDialog } from './component.tsx'

describe('QuestionDialog', () => {
  it('asks in the title what the red button does, names the thing in its body', async () => {
    let html = await renderInRequest(
      <QuestionDialog
        act="Odebrat skupinu"
        action="/settings/groups/1/remove"
        backHref="/settings"
        subject={{ email: 'vybor@vednemesicnik.test', name: 'Výbor spolku' }}
      >
        <DialogText>Skupina v Google Workspace zůstane.</DialogText>
      </QuestionDialog>,
    )
    assert.match(html, /<h2 [^>]*>Odebrat skupinu\?<\/h2>/)
    assert.match(html, /<strong>Výbor spolku<\/strong>.*Skupina v Google Workspace zůstane\./s)
    assert.match(
      html,
      /<button [^>]*data-tone="danger"[^>]*type="submit"[^>]*>Odebrat skupinu<\/button>|<button [^>]*type="submit"[^>]*data-tone="danger"[^>]*>Odebrat skupinu<\/button>/,
    )
    assert.match(html, /max-width: 360px/)
  })

  it('posts with the token, returns to the page under it and starts on the way back', async () => {
    let html = await renderInRequest(
      <QuestionDialog
        act="Odebrat skupinu"
        action="/settings/groups/1/remove"
        backHref="/settings"
        subject={{ email: 'vybor@vednemesicnik.test', name: null }}
      >
        <DialogText>Skupina v Google Workspace zůstane.</DialogText>
      </QuestionDialog>,
    )
    let form = /<form [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(form, /action="\/settings\/groups\/1\/remove"/)
    assert.match(form, /="\/settings"/)
    assert.match(html, /<input [^>]*name="_csrf"/)
    assert.match(html, /<a [^>]*autofocus[^>]*>Zpět<\/a>/)
  })
})
