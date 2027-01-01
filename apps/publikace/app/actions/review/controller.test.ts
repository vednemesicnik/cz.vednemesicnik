import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createArticleStore } from '../../data/articles.server.ts'
import { createArtworkStore } from '../../data/artworks.server.ts'
import type { BatchRow } from '../../data/artworks.server.ts'
import { createJobRunStore } from '../../data/job-runs.server.ts'
import { issues } from '../../data/schema.generated.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { APPROVAL_SEND_JOB } from '../../domain/approvals.ts'
import { REPLY_CHECK_JOB, type ReportedArchive } from '../../domain/reply-check.ts'
import { discardedBatchText } from '../../domain/review.ts'
import { formatMoment, now } from '../../domain/time.ts'
import {
  createTestApp,
  seedArticle,
  seedBatch,
  seedIssue,
  type TestApp,
} from '../../test-app.server.ts'
import { seedReplyToReview } from '../../seed-approval-runs.server.ts'
import { RECEIVED, REPLY_UNDER_QUOTE, replyTo } from '../../seed-replies.server.ts'

const MARIE = 'marie@vednemesicnik.test'

/** A later run reading the same reply again, with what it did about the archive. */
function reportAgain(app: TestApp, batch: BatchRow, messageId: string, archive: ReportedArchive) {
  return replyTo(app, batch, 'ok, souhlas', { archive, messageId })
}

/** _Je to souhlas_ as the card sends it, with the reply it showed. */
async function consent(
  app: TestApp,
  browser: ReturnType<TestApp['browser']>,
  batch: BatchRow,
  replyId?: string,
) {
  let current = await createArtworkStore(app.database).findBatch(batch.id)
  return browser.post(
    `/review/batches/${batch.id}/consent`,
    { reply: replyId ?? current?.replyMessageId ?? '' },
    '/review',
  )
}

async function setup() {
  let app = await createTestApp()
  await app.directory.seedInitialAdmin(MARIE, Temporal.Now.instant())
  let browser = app.browser()
  await browser.signInAs(MARIE, 'Marie Horáková')
  let issueId = await seedIssue(app, 'VDM_2026_5')
  let article = await seedArticle(app, issueId, 'Ilustrace k textům o volbách')
  let batch = await seedBatch(app, article, issueId)
  return { app, article, batch, browser, issueId, store: createArtworkStore(app.database) }
}

describe('Ke kontrole', () => {
  it('says there is nothing to decide, and that the job never reported', async () => {
    let { app, browser } = await setup()
    try {
      let html = await (await browser.get('/review')).text()
      assert.match(html, /Nic ke kontrole/)
      assert.match(
        html,
        /<a href="\/settings\/jobs" class="rmxc-[^"]+">Žádná z\u00a0úloh pro čtení odpovědí se zatím neohlásila\.<\/a>/,
      )
      assert.match(html, /href="\/review"[^>]*>\s*Ke kontrole\s*</)
    } finally {
      await app.close()
    }
  })

  it('gives a line a job over the queue, links a failed read to its job, and follows the filter', async () => {
    let { app, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'Můžu se zeptat, kde přesně fotka vyjde?')
      let runs = createJobRunStore(app.database)
      let at = Temporal.Now.instant()
      await runs.start({ at, intervalMinutes: 30, job: APPROVAL_SEND_JOB, runKey: 'a-1' })
      await runs.finish(APPROVAL_SEND_JOB, 'a-1', { at, error: null, outcome: 'ok' })
      let artworks = await (await browser.get('/review')).text()
      let failing = newKey()
      await runs.start({ at, intervalMinutes: 30, job: REPLY_CHECK_JOB, runKey: failing })
      await runs.finish(REPLY_CHECK_JOB, failing, { at, error: 'Gmail: 500', outcome: 'failed' })

      let html = await (await browser.get('/review')).text()
      assert.match(html, /<ul aria-label="Stav čtení odpovědí"/)
      assert.match(
        html,
        /<li><span>Články: čtení ze?\s[^<]* dokončeno<\/span> · <span>další čtení (zítra )?v/,
      )
      assert.match(
        html,
        /<li><span>Obrazová díla: <a href="\/settings\/jobs\/artwork-replies" class="rmxc-[^"]+">čtení ze?\s[^<]* skončilo chybou<\/a><\/span>/,
      )
      let only = await (await browser.get('/review?kind=artworks')).text()
      assert.match(only, /Obrazová díla: <a/)
      assert.doesNotMatch(only, /Články: čtení/)
      /* A run that is still open within its time reads as under way, with no time. */
      assert.match(artworks, /Obrazová díla: probíhá čtení odpovědí/)
    } finally {
      await app.close()
    }
  })

  it('shows a reply with who sent it, when, and its own text, and counts it in the panel', async () => {
    let { app, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'Můžu se zeptat, kde přesně fotka vyjde?')
      let html = await (await browser.get('/review')).text()
      assert.match(html, /Obrazová díla · 2 díla · VDM_2026_5/)
      assert.ok(
        html.includes(
          `Klára Šimková · klara.simkova@external.test · přijato ${formatMoment(RECEIVED, now())}`,
        ),
      )
      assert.match(
        html,
        /<blockquote data-queue-item-quote="" class="rmxc-[^"]+">Můžu se zeptat, kde přesně fotka vyjde\?<\/blockquote>/,
      )
      assert.match(html, /Další akce pro odpověď \(Klára Šimková\)/)
      assert.match(html, />Ke kontrole<span[^>]*>1<\/span>/)
      /* The artworks' job reported its run; the articles' never did, so the line names it. */
      assert.match(
        html,
        /Úloha <a href="\/settings\/jobs" class="rmxc-[^"]+">Žádosti a\u00a0odpovědi u\u00a0článků<\/a> se zatím neohlásila\./,
      )

      let detail = await (await browser.get('/issues/VDM_2026_5')).text()
      assert.match(detail, /odpověď „Můžu se zeptat, kde přesně fotka vyjde\?“/)
    } finally {
      await app.close()
    }
  })

  it('records Je to souhlas, keeps the card for one load with Vrátit, and takes it back', async () => {
    let { app, batch, browser, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      let queue = await (await browser.get('/review')).text()
      assert.match(
        queue,
        /<button aria-describedby="reply-[^"]+-about"[^>]*data-own-wait[^>]*>Je to souhlas</,
        'the card draws its own wait, so the window line stays away (32d)',
      )
      let answer = await consent(app, browser, batch)
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('Location'), `/review#reply-${batch.id}`)
      let stored = await store.findBatch(batch.id)
      assert.equal(stored?.consentVerifiedByEmail, MARIE)
      assert.equal(stored?.consentVerifiedByName, 'Marie Horáková')

      let settled = await (await browser.get('/review')).text()
      assert.match(settled, /data-queue-item="" data-settled=""/)
      assert.match(settled, /Klára Šimková · odpověď „ok, souhlas“/)
      assert.match(
        settled,
        /Souhlas zaznamenán\. Pokus o\u00a0uložení konverzace proběhne (zítra )?ve?\u00a0\d+:\d\d\./,
      )
      assert.match(
        settled,
        new RegExp(
          `<form action="/review/batches/${batch.id}/consent/undo" method="post"[^>]*><input name="_csrf" type="hidden" value="[^"]+" /><button type="submit" data-toast-action=""`,
        ),
      )
      assert.match(
        settled,
        /data-toast-action="" class="[^"]+">Vrátit<\/button><\/form><!-- rmx:h:\w+ --><button aria-label="Zavřít hlášku" type="button" data-toast-close=""/,
        'the close follows the action (11g)',
      )
      assert.match(
        settled,
        /<button[^>]*data-own-wait[^>]*data-size="sm" data-tone="neutral" data-variant="ghost"[^>]*>Vrátit</,
      )
      assert.doesNotMatch(settled, />Ke kontrole<span/)

      let next = await (await browser.get('/review')).text()
      assert.match(next, /Nic ke kontrole/)

      await browser.post(`/review/batches/${batch.id}/consent/undo`, {}, '/review')
      assert.equal((await store.findBatch(batch.id))?.consentVerifiedAt, null)
      assert.match(await (await browser.get('/review')).text(), /ok, souhlas<\/blockquote>/)
    } finally {
      await app.close()
    }
  })

  it('tells the editors a batch is discarded, and offers no menu for it', async () => {
    let { app, batch, browser, store } = await setup()
    try {
      let discardedAt = Temporal.Instant.from('2026-11-18T10:00:00Z')
      await store.discardBatch(batch.id, discardedAt)
      await replyTo(app, batch, 'Souhlasím', { isExact: true })
      let html = await (await browser.get('/review')).text()
      assert.match(html, /dávka zahozena 18\. 11\./)
      assert.ok(html.includes(discardedBatchText(discardedAt, now())))
      assert.doesNotMatch(html, /Další akce pro odpověď/)
    } finally {
      await app.close()
    }
  })

  it('brings a consent back as Chyba when its archive failed', async () => {
    let { app, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'Souhlasím', { archive: { error: 'Drive' }, isExact: true })
      let html = await (await browser.get('/review')).text()
      assert.match(html, /konverzace se neuložila/)
      assert.match(html, /Souhlas platí\. Konverzaci se nepodařilo uložit do složky Licence\./)
      assert.match(html, /href="\/settings\/jobs"[^>]*>\s*Úlohy na pozadí\s*</)
      assert.doesNotMatch(html, />Je to souhlas</)
    } finally {
      await app.close()
    }
  })

  it('keeps a decided consent whose archive failed, even against a Vrátit sent by hand', async () => {
    let { app, batch, browser, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await consent(app, browser, batch)
      let { replyMessageId } = (await store.findBatch(batch.id)) ?? {}
      await reportAgain(app, batch, replyMessageId ?? '', { error: 'Drive' })
      let html = await (await browser.get('/review')).text()
      assert.match(html, /konverzace se neuložila/)
      assert.doesNotMatch(
        html,
        /data-size="sm" data-tone="neutral" data-variant="ghost"[^>]*>Vrátit</,
      )

      await browser.post(`/review/batches/${batch.id}/consent/undo`, {}, '/review')
      let stored = await store.findBatch(batch.id)
      assert.equal(stored?.consentVerifiedByEmail, MARIE)
      assert.notEqual(stored?.archiveFailedAt, null)
    } finally {
      await app.close()
    }
  })

  it('keeps an approved batch out of the queue, and says nothing more of it in the issue', async () => {
    let { app, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'Souhlasím', { archive: { fileId: 'pdf-1' }, isExact: true })
      assert.match(await (await browser.get('/review')).text(), /Nic ke kontrole/)
      let detail = await (await browser.get('/issues/VDM_2026_5')).text()
      assert.match(detail, /Schváleno/)
      assert.doesNotMatch(detail, /konverzace/)
    } finally {
      await app.close()
    }
  })

  it('sends somebody not signed in to sign in, and records nothing they send', async () => {
    let { app, batch, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      let stranger = app.browser()
      let response = await stranger.get('/review')
      assert.equal(response.status, 303)
      assert.match(response.headers.get('Location') ?? '', /^\/sign-in/)
      await consent(app, stranger, batch)
      assert.equal((await store.findBatch(batch.id))?.consentVerifiedAt, null)
    } finally {
      await app.close()
    }
  })

  it('confirms only the reply the card showed', async () => {
    let { app, batch, browser, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      let shown = (await store.findBatch(batch.id))?.replyMessageId ?? ''
      await replyTo(app, batch, 'Ještě počkejte, prosím.')
      await consent(app, browser, batch, shown)
      assert.equal((await store.findBatch(batch.id))?.consentVerifiedAt, null)
    } finally {
      await app.close()
    }
  })

  it('sends a decided reply back to Ke kontrole when the provider writes again', async () => {
    let { app, batch, browser, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await consent(app, browser, batch)
      await replyTo(app, batch, 'Ne, beru zpět.')
      let stored = await store.findBatch(batch.id)
      assert.equal(stored?.consentVerifiedAt, null)
      assert.equal(await store.reviewCount(), 1)
    } finally {
      await app.close()
    }
  })

  it('records nothing in an issue that was closed', async () => {
    let { app, batch, browser, issueId, store } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await app.database.update(issues, issueId, { closed_at: '2026-11-19T10:00:00.000Z' })
      await consent(app, browser, batch)
      assert.equal((await store.findBatch(batch.id))?.consentVerifiedAt, null)
    } finally {
      await app.close()
    }
  })
})

describe('Ke kontrole for articles', () => {
  it('shows an author’s reply beside the artworks’, by when each arrived, and counts both', async () => {
    let { app, article, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await seedReplyToReview(app, article, 'Souhlasím, jen prosím jiný podpis.')
      let html = await (await browser.get('/review')).text()
      assert.match(html, />Ke kontrole<span[^>]*>2<\/span>/)
      let artworks = html.indexOf('Obrazová díla · 2 díla · VDM_2026_5')
      let final = html.indexOf('Finální verze článku · VDM_2026_5')
      assert.ok(artworks !== -1 && final > artworks)
      assert.match(html, /Tereza Vlková · tereza\.vlkova@external\.test · přijato 14\. 11\./)
      assert.match(html, /Souhlasím, jen prosím jiný podpis\./)
      assert.match(html, /action="\/review\/clauses\/[0-9a-z]+\/consent"/)

      let detail = await (await browser.get('/issues/VDM_2026_5')).text()
      assert.match(detail, /Jiná odpověď · Tereza Vlková/)
    } finally {
      await app.close()
    }
  })

  it('records Je to souhlas on a clause, keeps the card with Vrátit, and takes it back', async () => {
    let { app, article, browser } = await setup()
    try {
      let id = await seedReplyToReview(app, article, 'ok')
      let wrong = await browser.post(
        `/review/clauses/${id}/consent`,
        { reply: 'm-other' },
        '/review',
      )
      assert.equal(wrong.status, 303)
      let articles = createArticleStore(app.database)
      assert.equal(await articles.reviewCount(), 1)

      let response = await browser.post(
        `/review/clauses/${id}/consent`,
        { reply: 'm-article' },
        '/review',
      )
      assert.equal(response.headers.get('Location'), `/review#reply-clause-${id}`)
      assert.equal(await articles.reviewCount(), 0)
      let html = await (await browser.get('/review')).text()
      assert.match(html, /data-queue-item="" data-settled=""/)
      assert.match(html, new RegExp(`action="/review/clauses/${id}/consent/undo"`))
      assert.match(await (await browser.get('/issues/VDM_2026_5')).text(), /souhlas zaznamenán/)

      await browser.post(`/review/clauses/${id}/consent/undo`, {}, '/review')
      assert.equal(await articles.reviewCount(), 1)
    } finally {
      await app.close()
    }
  })
})

describe('Ke kontrole narrowed to one kind', () => {
  it('counts each kind in the filter and shows only the chosen one', async () => {
    let { app, article, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await seedReplyToReview(app, article, 'Souhlasím, jen prosím jiný podpis.')
      let all = await (await browser.get('/review')).text()
      assert.match(all, /<nav aria-label="Druh položky" class="[^"]+">/)
      assert.match(all, /aria-current="true"[^>]*href="\/review"[^>]*>Vše<span[^>]*>2<\/span>/)
      assert.match(all, /href="\/review\?kind=articles"[^>]*>Články<span[^>]*>1<\/span>/)
      assert.match(all, /href="\/review\?kind=artworks"[^>]*>Obrazová díla<span[^>]*>1<\/span>/)

      let articles = await (await browser.get('/review?kind=articles')).text()
      assert.match(articles, /Finální verze článku · VDM_2026_5/)
      assert.doesNotMatch(articles, /Obrazová díla · 2 díla/)
      assert.match(articles, /aria-current="true"[^>]*href="\/review\?kind=articles"/)
      assert.match(articles, /action="\/review\/clauses\/[0-9a-z]+\/consent\?kind=articles"/)

      let artworks = await (await browser.get('/review?kind=artworks')).text()
      assert.match(artworks, /Obrazová díla · 2 díla · VDM_2026_5/)
      assert.doesNotMatch(artworks, /Finální verze článku/)
      assert.match(
        artworks,
        new RegExp(`action="/review/batches/${batch.id}/consent\\?kind=artworks"`),
      )

      let unknown = await (await browser.get('/review?kind=batches')).text()
      assert.match(unknown, /Finální verze článku/)
      assert.match(unknown, /Obrazová díla · 2 díla/)
    } finally {
      await app.close()
    }
  })

  it('keeps the filter through Je to souhlas and Vrátit, and counts the decided card nowhere', async () => {
    let { app, article, batch, browser } = await setup()
    try {
      await replyTo(app, batch, 'ok, souhlas')
      await seedReplyToReview(app, article, 'ok')
      let current = await createArtworkStore(app.database).findBatch(batch.id)
      let response = await browser.post(
        `/review/batches/${batch.id}/consent?kind=artworks`,
        { reply: current?.replyMessageId ?? '' },
        '/review?kind=artworks',
      )
      assert.equal(response.headers.get('Location'), `/review?kind=artworks#reply-${batch.id}`)
      let html = await (await browser.get('/review?kind=artworks')).text()
      assert.match(html, /data-queue-item="" data-settled=""/)
      assert.match(html, /href="\/review"[^>]*>Vše<span[^>]*>1<\/span>/)
      assert.match(html, /href="\/review\?kind=artworks"[^>]*>Obrazová díla<span[^>]*>0<\/span>/)
      assert.match(
        html,
        new RegExp(`action="/review/batches/${batch.id}/consent/undo\\?kind=artworks"`),
      )

      let undo = await browser.post(
        `/review/batches/${batch.id}/consent/undo?kind=artworks`,
        {},
        '/review?kind=artworks',
      )
      assert.equal(undo.headers.get('Location'), `/review?kind=artworks#reply-${batch.id}`)
    } finally {
      await app.close()
    }
  })

  it('keeps the filter through a clause’s Je to souhlas and Vrátit', async () => {
    let { app, article, browser } = await setup()
    try {
      let id = await seedReplyToReview(app, article, 'ok')
      let response = await browser.post(
        `/review/clauses/${id}/consent?kind=articles`,
        { reply: 'm-article' },
        '/review?kind=articles',
      )
      assert.equal(response.headers.get('Location'), `/review?kind=articles#reply-clause-${id}`)
      let html = await (await browser.get('/review?kind=articles')).text()
      assert.match(html, new RegExp(`action="/review/clauses/${id}/consent/undo\\?kind=articles"`))
      let undo = await browser.post(
        `/review/clauses/${id}/consent/undo?kind=articles`,
        {},
        '/review?kind=articles',
      )
      assert.equal(undo.headers.get('Location'), `/review?kind=articles#reply-clause-${id}`)
    } finally {
      await app.close()
    }
  })

  it('says a kind has nothing and points to Vše, and shows no filter on an empty queue', async () => {
    let { app, batch, browser } = await setup()
    try {
      let empty = await (await browser.get('/review?kind=articles')).text()
      assert.match(empty, /Nic ke kontrole/)
      assert.doesNotMatch(empty, /aria-label="Druh položky"/)

      await replyTo(app, batch, 'ok, souhlas')
      let html = await (await browser.get('/review?kind=articles')).text()
      assert.match(html, /U\u00a0článků tu nic není/)
      assert.match(html, /Filtr Vše ukáže 1 položku\./)
      assert.match(html, /href="\/review" data-size="[^>]*>Zobrazit vše</)
      assert.doesNotMatch(html, /Obrazová díla · 2 díla/)
    } finally {
      await app.close()
    }
  })
})

describe('a reply with text under the quoted request in Ke kontrole', () => {
  /** The words of the card that stand outside any closed `<details>`. */
  function inSight(html: string): string {
    return html.replace(/<details(?! open)[\s\S]*?<\/details>/g, '')
  }

  it('shows an objection about artworks without a click, and the request closed under a line', async () => {
    let { app, batch, browser } = await setup()
    try {
      await replyTo(app, batch, REPLY_UNDER_QUOTE)
      let html = await (await browser.get('/review')).text()
      assert.match(inSight(html), /Souhlasím<\/p>[\s\S]*Ale bez třetího obrázku\.<\/p>/)
      assert.doesNotMatch(inSight(html), /odstavec podmínek/)
      assert.match(html, />Citovaný text \(\d+ řádků\)<\/span><\/summary>/)
      assert.match(html, /12\. odstavec podmínek/)
      assert.doesNotMatch(html, /Zobrazit celou odpověď|data-clamped=""/)
      assert.match(html, />Je to souhlas</)
    } finally {
      await app.close()
    }
  })

  it('shows an objection to a final version the same way, also over an open answer', async () => {
    let { app, article, browser } = await setup()
    try {
      let id = await seedReplyToReview(app, article, REPLY_UNDER_QUOTE)
      for (let path of ['/review', `/review?reply=clause-${id}`]) {
        let html = await (await browser.get(path)).text()
        assert.match(inSight(html), /Ale bez třetího obrázku\.<\/p>/)
        assert.doesNotMatch(inSight(html), /odstavec podmínek/)
      }
    } finally {
      await app.close()
    }
  })

  it('cuts a long reply whose quote it does not know, with the way to the whole of it', async () => {
    let { app, batch, browser } = await setup()
    try {
      let text = REPLY_UNDER_QUOTE.replace('napsal:', 'psal')
      await replyTo(app, batch, text)
      let html = await (await browser.get('/review')).text()
      assert.match(html, /<blockquote data-clamped=""/)
      assert.match(html, /Zobrazit celou odpověď/)
      assert.doesNotMatch(html, /Citovaný text/)
      let whole = await (await browser.get(`/review?whole=${batch.id}`)).text()
      assert.doesNotMatch(whole, /data-clamped=""|Zobrazit celou odpověď/)
    } finally {
      await app.close()
    }
  })
})
