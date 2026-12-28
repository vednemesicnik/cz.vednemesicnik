import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { EmailAddress } from '../email-address/component.tsx'
import { QueueItemActions } from '../queue-item-actions/component.tsx'
import { QueueItemCompose } from '../queue-item-compose/component.tsx'
import { QueueItemHead } from '../queue-item-head/component.tsx'
import { QueueItemMore } from '../queue-item-more/component.tsx'
import { QueueItemOwn } from '../queue-item-own/component.tsx'
import { QueueItemQuote } from '../queue-item-quote/component.tsx'
import { QueueItemQuoted } from '../queue-item-quoted/component.tsx'
import { QueueItemReply } from '../queue-item-reply/component.tsx'
import { QueueItemSent } from '../queue-item-sent/component.tsx'
import { Queue } from '../queue/component.tsx'
import { StatusTag } from '../status-tag/component.tsx'
import { QueueItem } from './component.tsx'

/* The markup after the page's styles, which name every attribute the components read. */
async function body(node: Parameters<typeof renderToString>[0]): Promise<string> {
  return (await renderToString(node)).split('</head>').at(-1) ?? ''
}

function card(isSettled: boolean) {
  return (
    <Queue>
      <QueueItem id="reply-7" isSettled={isSettled}>
        <QueueItemHead
          aboutId="reply-7-about"
          kind="Obrazová díla · 1 dílo · VDM_2026_4"
          meta="Tomáš Černý · tomas.cerny@external.test"
          title="Fotky z dne otevřených dveří"
          titleHref="/issues/VDM_2026_4"
        >
          <StatusTag tone="waiting">Ke kontrole</StatusTag>
        </QueueItemHead>
        <QueueItemQuote id="reply-7-quote" isClamped>
          Můžu se zeptat, kde přesně fotka vyjde?
        </QueueItemQuote>
        <QueueItemMore href="?more=7">Zobrazit celou odpověď</QueueItemMore>
        <QueueItemSent isOpen summary="Dřívější odpovědi z Publikace (1)">
          <QueueItemReply meta="19. 11. v 9:41 · Marie Horáková">Dobrý den,</QueueItemReply>
        </QueueItemSent>
        <QueueItemActions id="reply-7-actions">
          <button type="button">Je to souhlas</button>
        </QueueItemActions>
      </QueueItem>
    </Queue>
  )
}

describe('QueueItem', () => {
  it('draws the card and its parts by data attributes, with no class of the design system', async () => {
    let html = await body(card(false))
    assert.match(
      html,
      /<ol data-queue="" class="rmxc-[^"]+"><li data-rmx-key="reply-7" id="reply-7" data-queue-item=""/,
    )
    assert.match(html, /<div data-queue-item-head="" class="rmxc-[^"]+"><div id="reply-7-about"/)
    assert.match(html, /<a href="\/issues\/VDM_2026_4" class="rmxc-[^"]+">Fotky z dne/)
    assert.match(html, /<blockquote id="reply-7-quote" data-clamped="" data-queue-item-quote=""/)
    assert.match(html, /<a href="\?more=7" class="rmxc-[^"]+">Zobrazit celou odpověď<\/a>/)
    assert.match(
      html,
      /<details data-queue-item-sent="" data-disclosure="" data-variant="quiet" open class="[^"]+"><summary[^>]*><svg[^>]*><path[^>]*><\/path><\/svg><span[^>]*>Dřívější odpovědi z Publikace \(1\)<\/span><\/summary><div[^>]*><div><div data-queue-item-reply=""/,
    )
    assert.match(html, /<div id="reply-7-actions" data-queue-item-actions=""/)
    assert.doesNotMatch(html, /data-settled/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a settled card and leaves a title without a link as text', async () => {
    let html = await body(
      <QueueItem isSettled>
        <QueueItemHead kind="Článek" meta="Jana Nová" title="Rozhovor">
          <StatusTag tone="done">Hotovo</StatusTag>
        </QueueItemHead>
        <QueueItemQuote>Souhlasím</QueueItemQuote>
      </QueueItem>,
    )
    assert.match(html, /<li data-queue-item="" data-settled=""/)
    assert.match(html, /<span class="rmxc-[^"]+">Rozhovor<\/span>/)
    assert.doesNotMatch(html, /data-clamped/)
    assert.doesNotMatch(html, /<details[^>]* open/)
  })

  it('draws a head without a kind, its meta a node', async () => {
    let html = await body(
      <QueueItemHead meta={<EmailAddress email="jana@external.test" />} title="Jana Nová" />,
    )
    assert.match(
      html,
      /<div data-queue-item-head="" class="[^"]+"><div class="[^"]+"><span class="[^"]+">Jana Nová<\/span><span class="[^"]+"><span class="[^"]+">jana<wbr/,
    )
  })

  it('puts the tag at the head’s end from 438 px, by the head’s attribute', async () => {
    let html = await renderToString(card(false))
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*container-type: inline-size/)
    assert.match(html, /@container \(width >= 438px\)[^<]*\[data-queue-item-head\] > & \{/)
    assert.match(html, /-webkit-line-clamp: 12/)
  })

  it('draws the reply form as a form, its attributes as given', async () => {
    let html = await body(
      <QueueItemCompose action="/review/7/answer" method="post">
        <QueueItemActions>
          <button type="submit">Odeslat odpověď</button>
        </QueueItemActions>
      </QueueItemCompose>,
    )
    assert.match(
      html,
      /<form action="\/review\/7\/answer" method="post" data-queue-item-compose="" class="rmxc-[^"]+"><div data-queue-item-actions=""/,
    )
  })

  it('closes an e-mail quoted among the sender’s words under its line', async () => {
    let html = await body(
      <QueueItemQuote hasParts>
        <QueueItemOwn>Souhlasím</QueueItemOwn>
        <QueueItemQuoted summary="Citovaný text (1 řádek)">Dobrý den</QueueItemQuoted>
        <QueueItemOwn>Ale bez třetího.</QueueItemOwn>
      </QueueItemQuote>,
    )
    assert.match(html, /<blockquote data-parts="" data-queue-item-quote="" class="rmxc-[^"]+">/)
    assert.match(
      html,
      /<p data-queue-item-own=""[^>]*>Souhlasím<\/p><details data-queue-item-quoted="" data-disclosure="" data-variant="quiet" class="[^"]+"><summary[^>]*><svg[^>]*><path[^>]*><\/path><\/svg><span[^>]*>Citovaný text \(1 řádek\)<\/span><\/summary><div[^>]*><blockquote[^>]*>Dobrý den<\/blockquote><\/div><\/details><p/,
    )
  })
})
