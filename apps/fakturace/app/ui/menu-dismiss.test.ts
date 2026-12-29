import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'remix/test'

/**
 * What the menus' one inline script actually does, driven against a stub of the four DOM calls
 * it makes.
 *
 * There is no browser in this suite, and the script is a string that no bundler touches — so
 * the alternative to this was asserting that the source contains the word `ArrowDown`, which
 * would pass just as happily with the arithmetic backwards. The stub below is deliberately the
 * smallest thing the script can run against: `querySelectorAll` for two selectors, `contains`,
 * `querySelector('summary')` and `focus`. What it cannot tell us is whether a real browser
 * gives focus where we asked, or whether `preventDefault` stops the page scrolling — those stay
 * a by-hand check in Chrome, Safari and Firefox.
 *
 * The source is read out of `row-actions.tsx` rather than copied, so a change to the script
 * that nobody reflects here fails instead of drifting. That is also why `new Function` is the
 * right tool and not a hazard: what it evaluates is a tracked file of this repository, read at
 * test time, and nothing from a request or a fixture is interpolated into it. Copying the
 * script into this file to avoid the call would buy nothing and lose the only property that
 * makes the test worth having.
 */

type Node = {
  attrs: Record<string, string>
  children: Node[]
  id?: string
  name: string
  open?: boolean
  tag: string
}

function node(tag: string, name: string, attrs: Record<string, string> = {}): Node {
  return { attrs, children: [], name, tag }
}

/** A `<details data-menu>` with a `<summary>` and `count` items, in the shape `Menu` renders. */
function menu(name: string, count: number, open: boolean): Node {
  let details = node('details', name, { 'data-menu': '' })
  details.open = open
  details.children.push(node('summary', `${name}:trigger`))

  let panel = node('div', `${name}:panel`)
  for (let index = 0; index < count; index++) {
    panel.children.push(node('a', `${name}:item${index}`, { href: '/x' }))
  }
  details.children.push(panel)

  return details
}

/**
 * The other panel this script serves: the split button's, whose rows are a radio group.
 *
 * `checked` on the row given, because the whole question is where focus goes when the panel
 * is a **choice** rather than a list of acts.
 */
function chooser(name: string, count: number, checked: number): Node {
  let details = node('details', name, { 'data-menu': '' })
  details.open = true
  details.children.push(node('summary', `${name}:trigger`))

  let panel = node('div', `${name}:panel`)
  for (let index = 0; index < count; index++) {
    let attrs: Record<string, string> = index === checked ? { checked: '' } : {}
    panel.children.push(node('input', `${name}:item${index}`, attrs))
  }
  details.children.push(panel)

  return details
}

function descendants(root: Node): Node[] {
  return root.children.flatMap((child) => [child, ...descendants(child)])
}

type Stub = {
  activeElement: Node | null
  body: Node
  fire: (type: string, event: Record<string, unknown>) => void
  focusOn: (name: string) => void
  focused: () => string | null
}

function run(script: string, roots: Node[]): Stub {
  let listeners: Record<string, ((event: Record<string, unknown>) => void)[]> = {}
  let all = roots.flatMap((root) => [root, ...descendants(root)])

  let contains = (self: Node, target: unknown) =>
    target === self || descendants(self).includes(target as Node)

  let attach = (self: Node) => {
    let element = self as Node & Record<string, unknown>
    element['contains'] = (target: unknown) => contains(self, target)
    element['focus'] = () => {
      stub.activeElement = self
    }
    element['getAttribute'] = (name: string) => self.attrs[name] ?? null
    element['querySelector'] = (selector: string) => {
      if (selector === 'input:checked') {
        return descendants(self).find((child) => child.attrs['checked'] !== undefined) ?? null
      }

      assert.equal(selector, 'summary', `the stub does not implement ${selector}`)
      return descendants(self).find((child) => child.tag === 'summary') ?? null
    }
    element['querySelectorAll'] = (selector: string) => {
      assert.equal(
        selector,
        'a[href],button,input:not([type=hidden])',
        `the stub does not implement ${selector}`,
      )
      return descendants(self).filter(
        (child) =>
          (child.tag === 'a' && 'href' in child.attrs) ||
          child.tag === 'button' ||
          (child.tag === 'input' && child.attrs['type'] !== 'hidden'),
      )
    }
    return element
  }

  all.forEach(attach)

  let body = node('body', 'body')
  attach(body)

  let document = {
    activeElement: null as Node | null,
    body,
    addEventListener(type: string, listener: (event: Record<string, unknown>) => void) {
      ;(listeners[type] ??= []).push(listener)
    },
    querySelector(selector: string) {
      let anchor = /^\[data-anchor="(.*)"\]$/.exec(selector)
      assert.ok(anchor, `the stub does not implement ${selector}`)
      return all.find((element) => element.attrs['data-anchor'] === anchor[1]) ?? null
    },
    querySelectorAll(selector: string) {
      assert.equal(selector, '[data-menu][open]', `the stub does not implement ${selector}`)
      return all.filter((element) => 'data-menu' in element.attrs && element.open === true)
    },
  }

  let stub: Stub = {
    get activeElement() {
      return document.activeElement
    },
    set activeElement(element: Node | null) {
      document.activeElement = element
    },
    fire(type, event) {
      for (let listener of listeners[type] ?? []) listener(event)
    },
    focusOn(name) {
      let element = all.find((candidate) => candidate.name === name)
      assert.ok(element, `nothing in the page is called ${name}`)
      document.activeElement = element
    },
    focused: () => document.activeElement?.name ?? null,
    get body() {
      return body
    },
  }

  new Function('document', script)(document)

  return stub
}

let source = await (async () => {
  let file = await readFile(new URL('./row-actions.tsx', import.meta.url), 'utf8')
  let script = /const DISMISS = `<script>(.*?)<\/script>`/s.exec(file)

  assert.ok(script, 'row-actions.tsx no longer carries a DISMISS script to test')

  return script[1]!
})()

describe('the script behind an open menu', () => {
  it('closes a menu the click landed outside of, and leaves the other alone', () => {
    let [first, second] = [menu('first', 2, true), menu('second', 2, true)]
    let page = run(source, [first, second])

    page.fire('click', { detail: 1, target: second.children[0] })

    assert.equal(first.open, false, 'the menu the click missed stayed open')
    assert.equal(second.open, true, 'the click landed inside this one')
  })

  /* The browser flips `open` on the way down, so by the time this runs the target is inside a
     menu that is already open — which is exactly what keeps a second click on the trigger from
     being undone here. */
  it('leaves a menu open when the click is its own trigger', () => {
    let only = menu('only', 2, true)
    let page = run(source, [only])

    page.fire('click', { detail: 1, target: only.children[0] })

    assert.equal(only.open, true)
  })

  it('closes every menu on Escape and puts focus back on the trigger it was in', () => {
    let [first, second] = [menu('first', 2, true), menu('second', 2, true)]
    let page = run(source, [first, second])
    page.focusOn('second:item1')

    page.fire('keydown', { key: 'Escape' })

    assert.equal(first.open, false)
    assert.equal(second.open, false)
    assert.equal(page.focused(), 'second:trigger', 'the reader was left standing nowhere')
  })

  /*
   * The condition is "would focus be lost", not "was this a keyboard". A click on bare page —
   * a table's background, a paragraph — moves focus nowhere, so without this the `<details>`
   * closes around the focused item and the next Tab restarts at the top of the document.
   */
  it('catches focus a click would have dropped inside the closing menu', () => {
    let only = menu('only', 2, true)
    let page = run(source, [only])
    page.focusOn('only:item0')

    page.fire('click', { detail: 1, target: null })

    assert.equal(only.open, false)
    assert.equal(page.focused(), 'only:trigger')
  })

  /* And leaves it alone where the hand has already chosen: the click landed on something
     focusable, so focus is out of the menu before this runs. */
  it('does not haul focus back off what the click actually hit', () => {
    let only = menu('only', 2, true)
    let elsewhere = node('button', 'elsewhere')
    let page = run(source, [only, elsewhere])
    page.focusOn('elsewhere')

    page.fire('click', { detail: 1, target: elsewhere })

    assert.equal(only.open, false)
    assert.equal(page.focused(), 'elsewhere', 'the click moved focus that was not its to move')
  })

  /*
   * `Řádek tabulky → Menu řádku`: *"Otevření klávesnicí zaostří první položku."* A keyboard
   * activation of a `<summary>` arrives as a click with `detail === 0`, which is the only
   * honest way to tell it from a mouse — the summary takes focus either way.
   */
  it('lands on the first item when the menu was opened from the keyboard', () => {
    let only = menu('only', 3, false)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('click', { detail: 0, target: only.children[0] })
    only.open = true
    page.fire('toggle', { newState: 'open', target: only })

    assert.equal(page.focused(), 'only:item0')
  })

  /* Asked for on 20 Aug 2026 alongside the arrows: Space and Enter open the panel and both
     arrive here as the same `detail === 0` click, so the picked row answers for all three. */
  it('lands on the picked row when a choice was opened from the keyboard', () => {
    let only = chooser('only', 4, 3)
    only.open = false
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('click', { detail: 0, target: only.children[0] })
    only.open = true
    page.fire('toggle', { newState: 'open', target: only })

    assert.equal(page.focused(), 'only:item3')
  })

  it('leaves focus on the trigger when the mouse opened it', () => {
    let only = menu('only', 3, false)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('click', { detail: 1, target: only.children[0] })
    only.open = true
    page.fire('toggle', { newState: 'open', target: only })

    assert.equal(page.focused(), 'only:trigger')
  })

  /* Safari does not focus a `<summary>` the mouse clicked, so after a menu opened by hand
     nothing holds focus — and without a fallback the arrows would do nothing at all there. */
  it('walks the only open menu even when nothing in it holds focus', () => {
    let only = menu('only', 3, true)
    let page = run(source, [only])

    page.fire('keydown', { key: 'ArrowDown', preventDefault: () => {} })

    assert.equal(page.focused(), 'only:item0')
  })

  /* The popover branch repairs dropped focus; it does not have opinions about focus the
     browser placed itself. */
  it('leaves a closing popover alone when the browser kept focus somewhere real', () => {
    let only = menu('only', 2, false)
    only.children[0]!.attrs['data-anchor'] = 'note-1'
    let panel = node('div', 'panel', { popover: 'auto' })
    panel.id = 'note-1'
    let elsewhere = node('button', 'elsewhere')
    let page = run(source, [only, panel, elsewhere])
    page.focusOn('elsewhere')

    page.fire('toggle', { newState: 'closed', target: panel })

    assert.equal(page.focused(), 'elsewhere')
  })

  /*
   * Tab is the page's, not the menu's. `Seznam faktur - akce v seznamu → 3e` puts the actions in the tab order
   * rather than in a ring of their own, so tabbing past the last item leaves — and leaving is
   * what closes the menu. A Tab that looped would be a focus trap, which is a dialog's device
   * and not a menu's.
   */
  it('closes behind focus that tabs out of it', () => {
    let only = menu('only', 2, true)
    let elsewhere = node('a', 'elsewhere', { href: '/x' })
    let page = run(source, [only, elsewhere])
    page.focusOn('only:item1')

    page.fire('focusin', { target: elsewhere })

    assert.equal(only.open, false, 'the menu stayed open behind the reader')
  })

  /*
   * A popover hands focus back to whatever invoked it, and in a table that invoker is a menu
   * item inside a `<details>` that has since closed — so the browser has nowhere to put it.
   * Measured in Chrome: the panel's own trigger is the `<summary>`, and this is what puts the
   * reader back on it.
   */
  it('puts focus on the trigger a closing popover cannot give it back to', () => {
    let only = menu('only', 2, false)
    only.children[0]!.attrs['data-anchor'] = 'note-1'
    let panel = node('div', 'panel', { popover: 'auto' })
    panel.id = 'note-1'
    let page = run(source, [only, panel])

    page.fire('toggle', { newState: 'closed', target: panel })

    assert.equal(page.focused(), 'only:trigger')
  })

  /* A `<details>` fires `toggle` too, and it is not a popover asking for anything. */
  it('ignores the toggle a details fires on its own account', () => {
    let only = menu('only', 2, true)
    only.children[0]!.attrs['data-anchor'] = 'note-1'
    let page = run(source, [only])
    page.focusOn('only:item0')

    page.fire('toggle', { newState: 'closed', target: only })

    assert.equal(page.focused(), 'only:item0', 'a details closing moved focus that was not its')
  })

  it('walks down from the trigger onto the first item', () => {
    let only = menu('only', 3, true)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('keydown', { key: 'ArrowDown', preventDefault: () => {} })

    assert.equal(page.focused(), 'only:item0')
  })

  /*
   * Asked for on 20 Aug 2026: an arrow pressed on the trigger should land where Tab lands — on
   * the row that is picked. A list of acts has no such row and keeps the ends it always had,
   * which is the case above and below this one.
   */
  it('lands on the picked row rather than the first, where the panel is a choice', () => {
    let only = chooser('only', 4, 2)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('keydown', { key: 'ArrowDown', preventDefault: () => {} })

    assert.equal(page.focused(), 'only:item2')
  })

  it('lands on the picked row from either arrow', () => {
    let only = chooser('only', 4, 1)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('keydown', { key: 'ArrowUp', preventDefault: () => {} })

    assert.equal(page.focused(), 'only:item1', 'Up from the trigger went to the last row')
  })

  it('walks on down the items and wraps at the end', () => {
    let only = menu('only', 3, true)
    let page = run(source, [only])
    page.focusOn('only:item1')

    page.fire('keydown', { key: 'ArrowDown', preventDefault: () => {} })
    assert.equal(page.focused(), 'only:item2')

    page.fire('keydown', { key: 'ArrowDown', preventDefault: () => {} })
    assert.equal(page.focused(), 'only:item0', 'the last item is not the end of the road')
  })

  /* Up from the first item is not a way out: Escape is the only one, and this is the only
     record that the arrow does not quietly become a second. */
  it('walks up around the end rather than back onto the trigger', () => {
    let only = menu('only', 3, true)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    page.fire('keydown', { key: 'ArrowUp', preventDefault: () => {} })
    assert.equal(page.focused(), 'only:item2')

    page.focusOn('only:item0')
    page.fire('keydown', { key: 'ArrowUp', preventDefault: () => {} })

    assert.equal(page.focused(), 'only:item2', 'Up from the first item left the menu')
  })

  /* The arrows belong to an open menu and to nothing else — in a table of invoices they are how
     somebody scrolls. */
  it('leaves the arrows alone when no menu is open', () => {
    let only = menu('only', 3, false)
    let page = run(source, [only])
    page.focusOn('only:trigger')

    let prevented = false
    page.fire('keydown', {
      key: 'ArrowDown',
      preventDefault: () => {
        prevented = true
      },
    })

    assert.equal(page.focused(), 'only:trigger')
    assert.equal(prevented, false, 'a closed menu swallowed a keystroke meant for the page')
  })
})
