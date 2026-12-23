import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { rosterPeople } from '../../../data/schema.generated.ts'
import { ROLES_PAGE, type RolesSetting, withRoles } from './roles-test-setting.ts'

const ORDER_PAGE = `${ROLES_PAGE}?order=roles`

type OrderSetting = RolesSetting & {
  ids(): Promise<string[]>
  /** Sends the form of a role's row, from the order `seen` or the present one. */
  move(
    id: string,
    fields: { direction?: string; seen?: readonly string[]; to?: string },
  ): Promise<Response>
  orderPage(): Promise<string>
}

function withOrder(run: (setting: OrderSetting) => Promise<void>): Promise<void> {
  return withRoles((setting) => {
    let { browser, roster } = setting
    let ids = async () => (await roster.listRoles()).map(({ id }) => id)
    return run({
      ...setting,
      ids,
      move: async (id, { direction, seen, to = '' }) =>
        browser.post(
          `${ROLES_PAGE}/${id}/move`,
          {
            seen: (seen ?? (await ids())).join(','),
            to,
            ...(direction === undefined ? {} : { direction }),
          },
          ORDER_PAGE,
        ),
      orderPage: () => textOf(browser.get(ORDER_PAGE)),
    })
  })
}

/** What the page says of a move to a screen reader. */
function saidMove(html: string): string {
  return /<span role="status" class="vdm-sr-only">(Přesunuto[^<]*)</.exec(html)?.[1] ?? ''
}

describe('/newsroom/roles/:id/move', () => {
  it('orders the roles in a mode of the page, with a form for each', () =>
    withOrder(async ({ ids, orderPage }) => {
      let html = await orderPage()
      assert.match(html, /Seznam rolí · řazení/)
      assert.match(html, /href="\/newsroom\/roles"[^>]*>Hotovo</)
      assert.match(html, /Přidat roli/)
      assert.doesNotMatch(html, /v redakci<|Na webu: /)
      let seen = (await ids()).join(',')
      assert.equal(html.split(`name="seen" type="hidden" value="${seen}"`).length, 9)
      assert.equal(html.match(/aria-disabled="true"[^>]*aria-label="Výš: /g)?.length, 1)
      assert.equal(saidMove(html), '')
    }))

  it('moves a role by a button and comes back to the same button, saying the new place', () =>
    withOrder(async ({ ids, move, orderPage }) => {
      let [first, second, ...rest] = (await ids()) as [string, string, ...string[]]
      let answer = await move(second, { direction: 'up' })
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('Location'), ORDER_PAGE)
      assert.deepEqual(await ids(), [second, first, ...rest])

      let html = await orderPage()
      assert.match(saidMove(html), /^Přesunuto: Redaktorka\/redaktor\. Pozice\s1, celkem\s8\.$/)
      assert.match(html, new RegExp(`<li data-changed=""[^>]*id="role-${second}"`))
      let focused = /<button[^>]*autofocus[^>]*>/.exec(html)?.[0] ?? ''
      assert.match(focused, /aria-describedby="order-place"/)
      assert.match(focused, /aria-label="Výš: Redaktorka\/redaktor"/)
      assert.match(html, /<span hidden id="order-place">Pozice\s1, celkem\s8\.</)

      assert.doesNotMatch(await orderPage(), /data-changed=""|<button[^>]*autofocus/)
    }))

  it('puts a dragged role where it was let go and leaves focus on its row', () =>
    withOrder(async ({ ids, move, orderPage }) => {
      let [first, second, third, fourth, ...rest] = (await ids()) as [
        string,
        string,
        string,
        string,
        ...string[],
      ]
      let answer = await move(fourth, { to: '1' })
      assert.equal(answer.headers.get('Location'), `${ORDER_PAGE}#role-${fourth}`)
      assert.deepEqual(await ids(), [first, fourth, second, third, ...rest])
      let html = await orderPage()
      assert.match(saidMove(html), /Pozice\s2, celkem\s8\./)
      assert.match(html, new RegExp(`<li autofocus[^>]*id="role-${fourth}"`))
      assert.doesNotMatch(html, /<button[^>]*autofocus/)
    }))

  it('says nothing of a press at the end of the list', () =>
    withOrder(async ({ ids, move, orderPage }) => {
      let before = await ids()
      assert.equal((await move(before[0]!, { direction: 'up' })).status, 303)
      assert.deepEqual(await ids(), before)
      let html = await orderPage()
      assert.equal(saidMove(html), '')
      assert.doesNotMatch(html, /data-changed=""|Pořadí rolí se mezitím/)
    }))

  it('refuses a move from an order that changed meanwhile and shows the present one', () =>
    withOrder(async ({ ids, move, orderPage, role, roles }) => {
      let seen = await ids()
      await move(seen[0]!, { direction: 'down' })
      await orderPage()
      let present = await ids()
      await move(seen[4]!, { seen, to: '0' })
      assert.deepEqual(await ids(), present)
      let html = await orderPage()
      assert.match(html, /Pořadí rolí se mezitím změnilo\. Přesun se neuložil\./)
      assert.equal(saidMove(html), '')
      assert.match(html, new RegExp(`<li autofocus[^>]*id="role-${seen[4]}"`))

      let { id } = await role('Poradkyně/poradce')
      await roles.remove(id)
      await move(id, { direction: 'up', seen: present })
      html = await orderPage()
      assert.match(html, /Pořadí rolí se mezitím změnilo\./)
      assert.match(html, /<a [^>]*autofocus[^>]*>Hotovo</)
    }))

  it('marks nothing as changed when one role is left and the move was refused', () =>
    withOrder(async ({ app, ids, move, page, role, roles }) => {
      await app.database.query(rosterPeople).delete()
      let { id } = await role('Redaktorka/redaktor')
      for (let other of (await ids()).filter((one) => one !== id).slice(1))
        await roles.remove(other)
      let seen = await ids()
      await roles.remove(seen.find((one) => one !== id)!)
      await move(id, { direction: 'up', seen })
      let html = await page()
      assert.match(html, /Pořadí rolí se mezitím změnilo\./)
      assert.doesNotMatch(html, /data-changed=""/)
      assert.match(html, new RegExp(`<li autofocus[^>]*id="role-${id}"`))
    }))

  it('answers a form it did not draw with 400, and moves nothing for an editor', () =>
    withOrder(async ({ editor, ids, move }) => {
      let before = await ids()
      assert.equal((await move(before[1]!, { direction: 'sideways' })).status, 400)
      assert.equal((await move(before[1]!, { to: '-1' })).status, 400)
      assert.equal((await move(before[1]!, { direction: 'up', seen: ['x'] })).status, 400)
      assert.equal((await move('x', { direction: 'up' })).status, 400)

      let answer = await editor.post(
        `${ROLES_PAGE}/${before[1]}/move`,
        { direction: 'up', seen: before.join(','), to: '' },
        '/newsroom',
      )
      assert.equal(answer.headers.get('Location'), '/newsroom')
      assert.deepEqual(await ids(), before)
    }))
})
