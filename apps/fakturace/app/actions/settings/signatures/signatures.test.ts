import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { createAccessGroupStore } from '../../../data/access-groups.server.ts'
import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { createSignatureStore } from '../../../data/signatures.server.ts'
import type { PersonId } from '../../../domain/person.ts'
import { FAKE_ACCOUNTS, FAKE_GROUP } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* _Podpisy_ (`9a`, `9n`) through the whole app, as an administrator who is a member too. */

const SETTINGS = routes.settings.index.href()
const { signatures } = routes.settings
const PAGE = { Accept: 'text/html' }
const ISLAND = '/notice-check/component.tsx'

type TestApp = Awaited<ReturnType<typeof startTestApp>>

type Section = {
  /** Another person who signed in, with a stored signature unless told otherwise. */
  addPerson(email: string, name: string, options?: { signs?: boolean }): Promise<PersonId>
  app: TestApp
  repository: InvoiceRepository
  /** The page at a path, with ordinary spaces. */
  see(path: string): Promise<string>
  send(path: string, fields?: Record<string, string>): Promise<Response>
}

function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

async function inSettings(run: (section: Section) => Promise<void>): Promise<void> {
  let app = await startTestApp()
  try {
    let browser = app.browser()
    await browser.signIn(FAKE_ACCOUNTS.editor)
    let _csrf = await browser.csrfToken(SETTINGS)
    let repository = createInvoiceRepository(app.database())
    let images = createSignatureStore(app.database())

    await run({
      async addPerson(email, name, { signs = true } = {}) {
        let { id } = await repository.recordSignIn(email, name, Temporal.Now.instant())
        if (signs) {
          let key = await images.store(new TextEncoder().encode(email))
          await repository.savePersonSignature(id, { fileName: 'podpis.png', key })
        }
        return id
      },
      app,
      repository,
      see: async (path) => plain(await textOf(browser.get(path))),
      send: (path, fields = {}) => browser.post(path, { _csrf, ...fields }, undefined, PAGE),
    })
  } finally {
    await app.close()
  }
}

const { colleague, outsider } = FAKE_ACCOUNTS

async function signerOf(repository: InvoiceRepository): Promise<PersonId | null> {
  return (await repository.getSettings()).signingPersonId
}

async function noticeOf(response: Promise<Response>): Promise<string | null> {
  let { notice } = (await (await response).json()) as { notice: { text: string } | null }
  return notice === null ? null : plain(notice.text)
}

describe('Podpisy', () => {
  it('appoints a member, shows them with their signature, and takes the appointment back', async () => {
    await inSettings(async ({ addPerson, repository, see, send }) => {
      let id = await addPerson(colleague.email, colleague.name)

      let dialog = await see(signatures.askSignatory.href())
      assert.ok(dialog.includes(colleague.email))
      let saved = await send(signatures.appointSignatory.href(), { person: id })

      assert.equal(saved.headers.get('Location'), SETTINGS)
      assert.equal(await signerOf(repository), id)
      let page = await see(SETTINGS)
      assert.match(page, /podepisuje za spolek/)
      assert.ok(page.includes(ISLAND))

      await send(signatures.appointSignatory.href(), { person: 'nobody' })
      assert.equal(await signerOf(repository), null)
      assert.match(await see(SETTINGS), /Zatím nikdo\./)
    })
  })

  it('refuses whom nothing would be issued under, and keeps the choice and the last signer', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await inSettings(async ({ addPerson, app, repository, send }) => {
      let member = await addPerson(colleague.email, colleague.name)
      let outside = await addPerson(outsider.email, outsider.name)
      let unasked = await addPerson('jana.vzorova@vednemesicnik.test', 'Jana Vzorová')
      await send(signatures.appointSignatory.href(), { person: member })
      let refusedWith = async (fields: Record<string, string>) => {
        let refused = await send(signatures.appointSignatory.href(), fields)
        assert.equal(refused.status, 400)
        assert.equal(await signerOf(repository), member)
        return plain(await textOf(refused))
      }

      let page = await refusedWith({ person: outside })
      assert.match(page, /Vyberte někoho jiného\. Eva Malá není v žádné ze skupin s přístupem\./)
      assert.match(page, new RegExp(`<input(?=[^>]*value="${outside}")(?=[^>]*checked)`))

      assert.match(await refusedWith({ person: 'smazany' }), /Původně vybraný člověk už v seznamu/)
      assert.match(await refusedWith({}), /Původně vybraný člověk už v seznamu/)
      /* An answer already given holds for a while, so the service is asked about somebody new. */
      app.membership.setMode('unavailable')
      assert.match(await refusedWith({ person: unasked }), /Členství teď nelze ověřit/)
    })
  })

  it('removes a signature after a question that says what follows, and leaves the appointment', async () => {
    await inSettings(async ({ addPerson, repository, see, send }) => {
      let id = await addPerson(colleague.email, colleague.name)
      let question = signatures.askRemove.href({ id })
      assert.match(await see(question), /vytiskne jen jméno/)
      await send(signatures.appointSignatory.href(), { person: id })
      assert.match(await see(question), /budou dál používat jméno tohoto účtu/)

      let removed = await send(signatures.remove.href({ id }))

      assert.equal(removed.headers.get('Location'), SETTINGS)
      let page = await see(SETTINGS)
      assert.match(page, /Podpis odebrán/)
      assert.match(page, /Zatím žádné\./)
      assert.equal((await repository.getPerson(id))?.signature, null)
      assert.equal(await signerOf(repository), id)
    })
  })

  it('says after the page stands that the signer has left, or that no group is listed', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await inSettings(async ({ addPerson, app, see, send }) => {
      let check = () => noticeOf(send(signatures.checkSignatory.href()))
      assert.equal(await check(), null)
      let id = await addPerson(colleague.email, colleague.name)
      await send(signatures.appointSignatory.href(), { person: id })
      assert.equal(await check(), null)

      app.membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.editor.email])
      assert.match(
        (await check()) ?? '',
        /^Zkontrolujte skupiny v sekci Přístup a výběr podepisujícího\. Jana Nováková už není v žádné ze skupin s přístupem\. Faktury z \d+ pravid(el|la) opakování proto zůstávají jako koncepty\.$/,
      )

      let groups = createAccessGroupStore(app.database())
      let [group] = await groups.list()
      let question = await see(routes.settings.access.askRemoveGroup.href({ id: group!.id }))
      assert.match(question, /Další faktury z pravidel opakování zůstanou jako koncepty\. Uložené/)
      await groups.remove(FAKE_ACCOUNTS.editor.email, group!.id)
      assert.match((await check()) ?? '', /přidejte skupinu, ve které je účet Jana Nováková/)
    })
  })

  it('says nothing of a signer the service does not answer about', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await inSettings(async ({ addPerson, app, repository, send }) => {
      let id = await addPerson(outsider.email, outsider.name)
      await repository.appointSigner(FAKE_ACCOUNTS.editor.email, id)
      app.membership.setMode('unavailable')

      assert.equal(await noticeOf(send(signatures.checkSignatory.href())), null)
    })
  })

  it('changes nothing for somebody who administers no more', async () => {
    await inSettings(async ({ addPerson, app, repository, send }) => {
      let id = await addPerson(colleague.email, colleague.name)
      let administrators = createAdministratorStore(app.database())
      let self = (await administrators.list()).find(
        ({ email }) => email === FAKE_ACCOUNTS.editor.email,
      )!
      await administrators.remove(FAKE_ACCOUNTS.administrator.email, self.id)

      await send(signatures.appointSignatory.href(), { person: id })
      await send(signatures.remove.href({ id }))

      assert.equal(await signerOf(repository), null)
      assert.notEqual((await repository.getPerson(id))?.signature, null)
    })
  })
})
