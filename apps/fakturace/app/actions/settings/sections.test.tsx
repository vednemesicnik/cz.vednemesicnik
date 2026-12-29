import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'

import { createTestRepository } from '../../data/test-repository.server.ts'
import type { Settings } from '../../domain/invoice.ts'
import { noSettingsErrors, toSettingsFormValues } from '../../domain/public/settings-form.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { CodeListsPage } from './code-lists.tsx'
import { EmailPage } from './email.tsx'
import { InvoicingPage } from './invoicing.tsx'
import { OrganizationPage } from './organization.tsx'
import { SettingsPage } from './settings-page.tsx'
import { renderPages, testThemeCookie } from '../../test-middleware.server.ts'
import type { RemixNode } from 'remix/component'

/**
 * Nastavení as five screens: what each one is allowed to carry, and what none of them may.
 *
 * The shapes pinned here are the ones `9a` argues for rather than the ones that happen to be
 * easy to assert. A section that quietly grew a second button, or a rozcestník that grew
 * tabs, would still render and still look reasonable — and would have given back exactly the
 * thing the split was for.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}
const ORG = 'Vedneměsíčník, z. s.'

async function pageHtml(node: RemixNode): Promise<string> {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      loadTheme(testThemeCookie),
      csrf(),
    ],
  })

  router.get('/page', (context) => context.render(node))

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

async function seedSettings(): Promise<Settings> {
  return await (await createTestRepository()).getSettings()
}

async function settingsHtml(nobodySigns = false): Promise<string> {
  let settings = await seedSettings()

  return await pageHtml(
    <SettingsPage
      administrators={[]}
      domain="vednemesicnik.test"
      editor={EDITOR}
      groups={[]}
      groupsCheckLoad={null}
      orgName={ORG}
      signpost={{
        dueDays: settings.invoice.dueDays,
        nobodySigns,
        unitCount: settings.units.length,
      }}
    />,
  )
}

/** Every section that has one, so a rule about buttons can be asserted over all of them. */
async function sectionHtml(): Promise<Record<string, string>> {
  let settings = await seedSettings()
  let values = toSettingsFormValues(settings)
  let errors = noSettingsErrors()

  let [organization, invoicing, email, codeLists] = await Promise.all([
    pageHtml(
      <OrganizationPage
        people={[{ displayName: 'Marek Vzorový', id: 'a1' }]}
        editor={EDITOR}
        errors={errors}
        orgName={ORG}
        unsignedPlans={0}
        values={values}
      />,
    ),
    pageHtml(<InvoicingPage editor={EDITOR} errors={errors} orgName={ORG} values={values} />),
    pageHtml(<EmailPage editor={EDITOR} orgName={ORG} values={values} />),
    pageHtml(
      <CodeListsPage editor={EDITOR} errors={{}} orgName={ORG} values={{ units: 'ks\nhod' }} />,
    ),
  ])

  return { codeLists, email, invoicing, organization }
}

describe('the rozcestník', () => {
  /*
   * `10a`: a screen that is itself a panel item sits one step from the root, and a path of
   * one step is not a path. Drawing `Nastavení` alone above the heading that already says
   * `Nastavení` is the shape the rule exists to prevent.
   */
  it('draws no breadcrumb, because it is the panel item itself', async () => {
    let html = await settingsHtml()

    assert.match(html, /<h1[^>]*>Nastavení<\/h1>/)
    /*
     * Counted rather than matched, because the panel's own item points here too and would
     * answer for a crumb that is not drawn. One link to `/settings` is the panel; a second
     * is a trail this screen must not have back to itself.
     */
    assert.equal([...html.matchAll(/href="\/settings"/g)].length, 1)
  })

  it('opens all four sections', async () => {
    let html = await settingsHtml()

    for (let path of [
      '/settings/organization',
      '/settings/invoicing',
      '/settings/email',
      '/settings/code-lists',
    ]) {
      assert.match(html, new RegExp(`href="${path}"`))
    }
  })

  /*
   * What the rows report is the argument for the extra click: this is the only screen where the
   * state of all four is visible at once.
   */
  it('carries live state and not just names', async () => {
    let html = await settingsHtml()

    assert.match(html, /splatnost \d+ (den|dny|dní)/)
    assert.match(html, /\d+ (jednotka|jednotky|jednotek)/)
  })

  /* No tabs and no column of sections: `9a` counts what a second navigation would cost —
     panel, breadcrumb and tabs stacked over one another. */
  it('adds no second navigation', async () => {
    assert.doesNotMatch(await settingsHtml(), /role="tablist"/)
  })
})

describe('a settings section', () => {
  it('names where it came from, and says so the same way each time', async () => {
    let sections = await sectionHtml()

    for (let [name, label] of [
      ['organization', 'Údaje spolku'],
      ['invoicing', 'Fakturace'],
      ['email', 'E‑maily'],
      ['codeLists', 'Číselníky'],
    ] as const) {
      /* Two links to `/settings`: the panel's item, and the crumb this screen opens with.
         The panel's alone would satisfy a match, which is why this counts. */
      assert.equal([...sections[name]!.matchAll(/href="\/settings"/g)].length, 2, name)
      assert.match(sections[name]!, new RegExp(`>${label}<`), name)
    }
  })

  /*
   * One button, and named `Uložit` with nothing after it — the heading says which section it
   * belongs to, and four sections naming the same act four ways is four things to keep in
   * step. Counting rather than matching is the point: a second button is the failure.
   */
  it('has exactly one Uložit', async () => {
    let sections = await sectionHtml()

    for (let name of ['organization', 'invoicing', 'email', 'codeLists'] as const) {
      assert.equal([...sections[name]!.matchAll(/>Uložit</g)].length, 1, name)
    }
  })

  /*
   * A section says what its button covers by where the button sits, never in a sentence
   * beside it. The two phrases below are the shape such a sentence takes — a screen
   * explaining that its switches apply on the click and are not waiting for the save.
   */
  it('explains none of its own save behaviour in a sentence', async () => {
    let sections = await sectionHtml()

    for (let html of Object.values(sections)) {
      assert.doesNotMatch(html, /Uložit na (ně|ni) nečeká/)
      assert.doesNotMatch(html, /Týká se vypsaných polí/)
    }
  })
})

describe('QR platba on Fakturace', () => {
  /*
   * What the button covers is inside its form, and the switch is not. Asserting the *order*
   * alone would pass with the switch inside the form, which is the arrangement the design
   * rules out — so this cuts the page at the form's closing tag and looks for the switch on
   * the far side of it.
   */
  it('stands outside the form the button submits', async () => {
    let html = (await sectionHtml()).invoicing!
    let closing = html.indexOf('</form>')

    assert.ok(closing > 0, 'the section has a form at all')
    assert.doesNotMatch(html.slice(0, closing), /QR platba na faktuře/)
    assert.match(html.slice(closing), /QR platba na faktuře/)
  })

  /* It applies on the click, through the same route the theme uses and under its own key. */
  it('posts itself as a preference', async () => {
    let html = (await sectionHtml()).invoicing!

    assert.match(html, /action="\/settings\/preference"/)
    assert.match(html, /name="preference"[^>]*value="qr"/)
    for (let value of ['yes', 'no']) {
      assert.match(html, new RegExp(`name="value"[^>]*value="${value}"`))
    }
  })
})

/*
 * The state the app has to say out loud, because it is how every association starts: until
 * somebody is appointed, the scheduler issues invoices with no signature strip.
 */
describe('when nobody signs for the association', () => {
  it('tags the row that leads to the field', async () => {
    assert.match(await settingsHtml(true), />Za spolek nikdo nepodepisuje</)
  })

  /* Silent until it has a consequence: before the first standing order, whoever presses the
     button signs, so there is nothing to warn about. */
  it('says nothing while no rule is issuing', async () => {
    assert.doesNotMatch(await settingsHtml(), />Za spolek nikdo nepodepisuje</)
  })

  it('counts the rules in the banner over the section', async () => {
    let settings = await seedSettings()
    let html = await pageHtml(
      <OrganizationPage
        people={[{ displayName: 'Marek Vzorový', id: 'a1' }]}
        editor={EDITOR}
        errors={noSettingsErrors()}
        orgName={ORG}
        unsignedPlans={2}
        values={toSettingsFormValues(settings)}
      />,
    )

    assert.match(html, /2 pravidla opakování vystavují faktury bez podpisového pruhu/)
  })

  it('leaves the section without a banner when somebody signs', async () => {
    assert.doesNotMatch((await sectionHtml()).organization!, /nikdo nepodepisuje/)
  })
})
