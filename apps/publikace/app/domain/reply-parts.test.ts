import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { replyParts } from './reply-parts.ts'

const INTRO = 'čt 24. 12. 2026 v 9:12 odesílatel Publikace <publikace@vednemesicnik.test> napsal:'

function kindsOf(text: string): string[] | null {
  return replyParts(text)?.map(({ kind }) => kind) ?? null
}

/* As the mail script hands them over, with the marks it added. */
const OUTLOOK = [
  '________________________________',
  'Od: Publikace Vedneměsíčník <publikace@vednemesicnik.test>',
  'Odesláno: čtvrtek 24. prosince 2026 9:12',
  'Komu: Jana Nováková <jana@external.test>',
  'Předmět: Žádost o potvrzení souhlasu [k3x9]',
]
const SEZNAM = [
  '---------- Původní e-mail ----------',
  'Od: Publikace Vedneměsíčník <publikace@vednemesicnik.test>',
  'Komu: jana@external.test',
  'Datum: 24. 12. 2026 9:12:33',
  'Předmět: Žádost o potvrzení souhlasu [k3x9]',
]

describe('replyParts', () => {
  it('parts what stands above and under the quoted e-mail from it', () => {
    let text = `Souhlasím\n\n${INTRO}\n\n> Dobrý den,\n>\n> prosíme o souhlas.\n\nAle bez třetího obrázku.`
    assert.deepEqual(replyParts(text), [
      { kind: 'own', text: 'Souhlasím' },
      { kind: 'quoted', lineCount: 3, text: `${INTRO}\n\nDobrý den,\n\nprosíme o souhlas.` },
      { kind: 'own', text: 'Ale bez třetího obrázku.' },
    ])
  })

  it('takes an introduction wrapped over several lines whole, and nothing above it', () => {
    let text =
      'Souhlasím 2 obrázky\nčt 24. 12. 2026 v 9:12 odesílatel Publikace Vedneměsíčník <\n' +
      'publikace@vednemesicnik.test> napsal:\n> Dobrý den\nTřetí ne.'
    assert.deepEqual(replyParts(text)?.[0], { kind: 'own', text: 'Souhlasím 2 obrázky' })
    assert.deepEqual(kindsOf(text), ['own', 'quoted', 'own'])
  })

  it('knows the introductions of other clients', () => {
    for (let intro of [
      'Dne 24. 12. 26 v 9:12 Publikace napsal(a):',
      '24. 12. 2026 v 9:12, Publikace <publikace@vednemesicnik.test>:',
      'On Thu, Dec 24, 2026 at 9:12 AM Publikace <publikace@vednemesicnik.test> wrote:',
    ]) {
      assert.deepEqual(kindsOf(`Ano\n${intro}\n> Dobrý den\nNe`), ['own', 'quoted', 'own'], intro)
    }
  })

  it('knows a quote by the headers Outlook and Seznam write over it', () => {
    for (let headers of [OUTLOOK, SEZNAM, OUTLOOK.slice(1), ['*Od:* Publikace']]) {
      let marked = [...headers, 'Dobrý den'].map((line) => `> ${line}`)
      assert.deepEqual(replyParts(['Souhlasím', '', ...marked, '', 'Ale ne.'].join('\n')), [
        { kind: 'own', text: 'Souhlasím' },
        {
          kind: 'quoted',
          lineCount: headers.length + 1,
          text: [...headers, 'Dobrý den'].join('\n'),
        },
        { kind: 'own', text: 'Ale ne.' },
      ])
    }
  })

  it('parts a reply to an artworks request the same way whether or not the request names the provider', () => {
    let greeting = ['Dobrý den,', 'prosíme vás o potvrzení souhlasu.']
    let provider = 'Jako poskytovatele uvádíme vás: Jana Nováková, jana@external.test.'
    let terms = ['Souhlas s užitím obrazových děl', 'Poskytovatel potvrzuje, že je oprávněn…']
    for (let request of [
      [...greeting, ...terms],
      [...greeting, provider, ...terms],
    ]) {
      for (let headers of [OUTLOOK, SEZNAM]) {
        let marked = [...headers, ...request].map((line) => `> ${line}`)
        let parts = replyParts(['Souhlasím', '', ...marked, '', 'Ale ne.'].join('\n'))
        assert.deepEqual(
          parts?.map((part) => (part.kind === 'own' ? part.text : part.lineCount)),
          ['Souhlasím', marked.length, 'Ale ne.'],
        )
      }
    }
  })

  it('hides no header the mail script left without a mark', () => {
    let typed = 'Předmět: Žádost o potvrzení souhlasu [k3x9] – ale bez třetího'
    let text = ['Souhlasím', ...OUTLOOK.slice(0, 4), typed, '> Dobrý den', 'Jana'].join('\n')
    assert.equal(replyParts(text), null)
    let between = ['Souhlasím', '> Od: Publikace', typed, '> Dobrý den', 'Jana'].join('\n')
    assert.deepEqual(replyParts(between)?.[2], { kind: 'own', text: typed })
  })

  it('leaves an introduction in sight when it cannot tell where it begins', () => {
    let intro = 'Am 24.12.2026 um 09:12 schrieb Publikace <publikace@vednemesicnik.test>:'
    let parts = replyParts(`Ano\n${intro}\n> Dobrý den\nNe`)
    assert.deepEqual(parts?.[0], { kind: 'own', text: `Ano\n${intro}` })
    let joined = `Jen první dva, čt 24. 12. 2026 v 9:12 Publikace napsal:`
    assert.deepEqual(replyParts(`${joined}\n> Dobrý den\nNe`)?.[0], { kind: 'own', text: joined })
  })

  it('never takes a dated sentence of the person for the introduction', () => {
    for (let [own, intro] of [
      ['Dne 3. 12. jsem třetí obrázek stáhl', 'Publikace <publikace@vednemesicnik.test> napsal:'],
      [
        '3. 12. jsem ho stáhl',
        'Am Do., 24. Dez. 2026 um 09:12 schrieb <publikace@vednemesicnik.test>:',
      ],
      ['1. 2. obrázek ne', 'Publikace <publikace@vednemesicnik.test> napsal(a):'],
      ['On page 3 I do not agree', 'Publikace <publikace@vednemesicnik.test> wrote:'],
    ]) {
      let parts = replyParts(`Souhlasím.\n${own}\n${intro}\n> Dobrý den\nDíky`)
      assert.deepEqual(parts?.[0], { kind: 'own', text: `Souhlasím.\n${own}\n${intro}` })
    }
    let line = 'Dne 24. 12. nesouhlasím, viz co Publikace napsal:'
    assert.deepEqual(replyParts(`${line}\n> Dobrý den\nDíky`)?.[0], { kind: 'own', text: line })
  })

  it('draws no quote out of blank quoted lines', () => {
    assert.deepEqual(kindsOf(`${INTRO}\n> Dobrý den\nAno.\n>\n>\nNe.`), ['quoted', 'own', 'own'])
  })

  it('parts each answer written between the lines', () => {
    let text = `${INTRO}\n> První dílo\nAno.\n> Druhé dílo\n\n> Třetí dílo\nNe.`
    assert.deepEqual(kindsOf(text), ['quoted', 'own', 'quoted', 'own'])
    assert.deepEqual(replyParts(text)?.[2], {
      kind: 'quoted',
      lineCount: 2,
      text: 'Druhé dílo\n\nTřetí dílo',
    })
  })

  it('keeps the rest of a quoted line a client wrapped without a mark', () => {
    let parts = replyParts(`${INTRO}\n> dlouhá věta, která\npokračuje\n> dál`)
    assert.deepEqual(parts?.[1], { kind: 'own', text: 'pokračuje' })
  })

  it('knows no quote without an introduction, without marks, or with nothing written under it', () => {
    assert.equal(replyParts('Nesouhlasím s tímto:\n> třetí obrázek\nZbytek ano.'), null)
    assert.equal(replyParts('> třetí obrázek ne\nZbytek ano.'), null)
    assert.equal(replyParts(`Souhlasím\n${INTRO}\nDobrý den\nAle bez třetího.`), null)
    assert.equal(replyParts(`Souhlasím\n${INTRO}\n> Dobrý den\n\n`), null)
    assert.equal(replyParts('ok, souhlas'), null)
    assert.equal(replyParts(''), null)
  })

  it('reads the lines of a Windows client', () => {
    assert.deepEqual(kindsOf(`Ano\r\n${INTRO}\r\n> Dobrý den\r\nNe`), ['own', 'quoted', 'own'])
  })

  it('reads a mail with more blank lines than a call takes arguments', () => {
    let text = `${INTRO}\n> Dobrý den${'\n'.repeat(300_000)}Ne`
    assert.deepEqual(kindsOf(text), ['quoted', 'own'])
  })
})
