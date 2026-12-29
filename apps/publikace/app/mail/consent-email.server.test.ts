import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { WRONG_NAME_TEXT } from '../domain/artwork.ts'
import { consentEmail, licenceAttachment } from './consent-email.server.ts'
import { visibleText } from './test-visible-text.ts'
import { welcomeEmail } from './welcome-email.server.ts'

const HASH = 'f27d03217672c1b563f228ed4f148afa4754d20a1fbdf9f46b4192f57fdba81d'

/*
 * A one-letter preposition or conjunction followed by an ordinary space. The e-mails write a
 * no-break space after each in their own text; a value a person typed keeps its spaces.
 */
const LOOSE_ONE_LETTER_WORD = /(?<=^|[\s„(])[aikosuvz] /iu

/**
 * The e-mail's own text: the tags gone, and the title with them, because it is the subject, which
 * the reply checks search by and which stays as it is; the values a person typed taken out.
 */
function ownText(html: string, typed: readonly string[]): string {
  let text = html.replace(/<title>.*<\/title>/, '').replace(/<[^>]+>/g, '\n')
  for (let value of typed) text = text.replaceAll(value, '')
  return text
}

function message() {
  return consentEmail({
    holder: { kind: 'article', name: 'Školní jídelna <po> roce' },
    artworks: [
      {
        author: 'Ondřej "Beneš" <b>',
        pdfHash: HASH,
        source: 'Kniha <b>Obrazy</b>, s. 12',
        storedName: `${'3'.repeat(64)}.jpg`,
      },
    ],
    attachments: [licenceAttachment(HASH, new Uint8Array([1, 2, 3]))],
    formKey: 'form-1',
    issueName: 'VDM_2026_5',
    providerName: 'Ondřej <i>Beneš</i>',
    tag: '20261118T134500',
    to: 'ondrej.benes@external.test',
  })
}

/*
 * The whole request as a provider reads it. **The terms are a contract**: a change of a character
 * in them is a change of the licence, never of its look.
 */
const WHOLE_REQUEST = [
  'Žádost o potvrzení souhlasu s užitím obrazových děl ke článku „Obědy <v> jídelně“ –',
  'VDM_2026_5 [20261118T134500] Dobrý den, v~souvislosti s~připravovanou publikací vašich',
  'obrazových děl v~časopisu Vedneměsíčník vás prosíme o~potvrzení níže uvedeného souhlasu',
  's~jejich užitím. Jako poskytovatele uvádíme vás: Eva z Prahy, eva.prazska@external.test.',
  'Pokud jméno není vaše nebo je v~něm chyba, napište nám to do odpovědi místo „Souhlasím“.',
  'Po odeslání formuláře už jméno nejde opravit. Souhlas s~užitím obrazových děl Poskytovatel',
  'potvrzuje, že je oprávněn udělit licenci k~užití následujících obrazových děl určených',
  'k~publikaci v~časopisu Vedneměsíčník, číslo vydání VDM_2026_5: 1.',
  '3333333333333333333333333333333333333333333333333333333333333333.jpg Autor: neuveden',
  'Zdroj: https://external.test/fotky?id=1&v=2 Ověřovací otisk přílohy:',
  'f27d03217672c1b563f228ed4f148afa4754d20a1fbdf9f46b4192f57fdba81d 2.',
  '4444444444444444444444444444444444444444444444444444444444444444.heic Autor: Jan z Brna',
  'Zdroj: neuveden Ověřovací otisk přílohy:',
  '0ebb2b65f73635423d991aece9464b84531a878e1f5c6f548dcaa88811d74c08 a~že k~dílům neváznou',
  'práva třetích osob bránící jejich užití podle této licence. Poskytovatel prohlašuje, že je',
  'oprávněn tuto licenci udělit a~že v~případě, že by se ukázalo, že k~dílům váznou práva',
  'třetích osob, nese za takovou skutečnost odpovědnost. Poskytovatel tímto uděluje spolku',
  'Vedneměsíčník, z. s., IČO 22851356, bezúplatnou nevýhradní licenci k~užití výše uvedených',
  'děl pro účely vydávání časopisu Vedneměsíčník, a~to v~tištěné i~digitální podobě, ke',
  'zveřejnění na webových stránkách, v~online archivu a~pro propagaci časopisu, včetně',
  'sociálních sítí. Poskytovatel souhlasí s~technickými úpravami nezbytnými pro publikaci',
  '(ořez, změna rozlišení, barevné korekce), přičemž díla nebudou měněna způsobem snižujícím',
  'jejich hodnotu. Poskytovatel prohlašuje, že údaje o~autorech uvedené u~jednotlivých děl',
  'výše jsou správné a~že je oprávněn sjednat způsob označení děl uvedený v~tomto odstavci.',
  'U~děl s~uvedeným autorem souhlasí s~uvedením autora ve znění uvedeném u~příslušného díla.',
  'U~děl označených výše údajem „Autor: neuveden“ souhlasí s~jejich užitím bez uvedení autora',
  'a~prohlašuje, že je oprávněn takové užití sjednat. Tento způsob označení se vztahuje i~na',
  'další užití děl podle této licence. Licence se poskytuje bez územního omezení a~na dobu',
  'trvání majetkových autorských práv k~dílům. Potvrzení souhlasu bude redakcí uchováno jako',
  'doklad o~udělení licence. Přílohy tohoto e-mailu s~náhledy děl tvoří nedílnou součást',
  'tohoto souhlasu. Prosím, potvrďte souhlas odpovědí na tento e-mail jediným slovem',
  '„Souhlasím“. Takovou odpověď zpracujeme automaticky, jiné znění vyžaduje ruční kontrolu.',
  'Pokud máte dotaz nebo připomínku, napište je do odpovědi. Děkujeme. Vedneměsíčník Máte',
  'dotaz? Odpovězte na tento e-mail. Vedneměsíčník, z. s. IČO: 22851356 Tento e-mail jste',
  'obdrželi na základě nahrání obrazových děl pro Vedneměsíčník.',
].join(' ')

describe('the consent request', () => {
  it('reads word for word as agreed, with the artworks numbered in the text itself', () => {
    let html = consentEmail({
      holder: { kind: 'article', name: 'Obědy <v> jídelně' },
      artworks: [
        {
          author: null,
          pdfHash: HASH,
          source: 'https://external.test/fotky?id=1&v=2',
          storedName: `${'3'.repeat(64)}.jpg`,
        },
        {
          author: 'Jan z Brna',
          pdfHash: '0ebb2b65f73635423d991aece9464b84531a878e1f5c6f548dcaa88811d74c08',
          source: null,
          storedName: `${'4'.repeat(64)}.heic`,
        },
      ],
      attachments: [],
      formKey: 'form-1',
      issueName: 'VDM_2026_5',
      providerName: 'Eva z Prahy',
      tag: '20261118T134500',
      to: 'eva.prazska@external.test',
    }).htmlBody
    assert.equal(visibleText(html), WHOLE_REQUEST)
    assert.ok(!/<(ol|ul|li)[\s>]/.test(html))
  })

  it('carries the subject the reply check pairs by, and one PDF per artwork named by its fingerprint', () => {
    let sent = message()
    assert.equal(
      sent.subject,
      'Žádost o potvrzení souhlasu s užitím obrazových děl ke článku „Školní jídelna <po> roce“ – VDM_2026_5 [20261118T134500]',
    )
    assert.equal(sent.name, 'Publikace Vedneměsíčník')
    assert.equal(sent.idempotencyKey, 'artwork-consent:form-1')
    assert.deepEqual(sent.attachments, [
      { data: 'AQID', filename: `${HASH}.pdf`, mimeType: 'application/pdf' },
    ])
  })

  it('writes the terms as the script does, a missing author as neuveden, and the house ending', () => {
    let html = message().htmlBody
    assert.ok(html.includes('Autor: Ondřej &quot;Beneš&quot; &lt;b&gt;'))
    assert.ok(html.includes('Kniha &lt;b&gt;Obrazy&lt;/b&gt;, s. 12'))
    assert.ok(!html.includes('<b>'))
    assert.ok(visibleText(html).includes(`Ověřovací otisk přílohy: ${HASH}`))
    assert.ok(html.includes('IČO 22851356, bezúplatnou nevýhradní licenci'))
    assert.ok(
      html.includes(
        'Přílohy tohoto e-mailu s\u00a0náhledy děl tvoří nedílnou součást tohoto souhlasu.',
      ),
    )
    assert.ok(html.includes('Máte dotaz? Odpovězte na tento e-mail.'))
    assert.ok(html.includes('Vedneměsíčník, z. s. IČO: 22851356'))
    assert.ok(!html.includes('<po>'))
  })

  it('opens with the logo of the magazine from its website', () => {
    let html = message().htmlBody
    assert.ok(
      html.includes(
        '<body style="margin:0;padding:24px;font-family:\'Helvetica Neue\',Arial,sans-serif"><img src="https://vednemesicnik.cz/images/email-logo.png" width="36" height="36" alt="Vedneměsíčník"',
      ),
    )
  })

  it('names the provider above the terms, and says what to do about a wrong name', () => {
    let html = message().htmlBody
    let named = html.indexOf(
      'Jako poskytovatele uvádíme vás: <strong>Ondřej &lt;i&gt;Beneš&lt;/i&gt;</strong>, ondrej.benes@external.test.',
    )
    let wrongName = html.indexOf(WRONG_NAME_TEXT)
    let terms = html.indexOf('Souhlas s\u00a0užitím obrazových děl</p>')
    assert.ok(named !== -1)
    assert.ok(named < wrongName)
    assert.ok(wrongName < terms)
    assert.ok(!html.slice(terms).includes('Beneš&lt;/i&gt;'))
  })

  it('asks for the „Souhlasím“ reply in a paragraph of its own', () => {
    let html = message().htmlBody
    assert.ok(html.includes('jediným slovem <strong>„Souhlasím“</strong>.</p>'))
    assert.ok(html.includes('">Takovou odpověď zpracujeme automaticky, jiné znění'))
  })

  it('sets the terms alone on a card, with its text colour and its ground together', () => {
    let html = message().htmlBody
    let card = html.slice(html.indexOf('background-color:'), html.indexOf('</td>'))
    assert.equal(html.match(/background-color:#f0f4f8;color:#121418/g)?.length, 1)
    assert.equal(html.match(/color:/g)?.length, 2)
    assert.ok(card.includes('Souhlas s\u00a0užitím obrazových děl</p>'))
    assert.ok(card.includes('jako doklad o\u00a0udělení licence.</p>'))
    assert.ok(!card.includes('Přílohy tohoto e-mailu'))
  })

  it('keeps every one-letter word of its own with the next, the terms included, and typed values as typed', () => {
    let sent = consentEmail({
      holder: { kind: 'article', name: 'Obědy v jídelně' },
      artworks: [
        {
          author: 'Jan z Brna',
          pdfHash: HASH,
          source: 'Archiv k výročí',
          storedName: `${'3'.repeat(64)}.jpg`,
        },
      ],
      attachments: [],
      formKey: 'form-1',
      issueName: 'VDM_2026_5',
      providerName: 'Eva z Prahy',
      tag: '20261118T134500',
      to: 'jan.brna@external.test',
    })
    let html = sent.htmlBody
    assert.ok(
      !LOOSE_ONE_LETTER_WORD.test(
        ownText(html, ['Obědy v jídelně', 'Jan z Brna', 'Archiv k výročí', 'Eva z Prahy']),
      ),
    )
    assert.ok(html.includes('k\u00a0užití výše uvedených děl'))
    assert.ok(html.includes('a\u00a0to v\u00a0tištěné i\u00a0digitální podobě'))
    assert.ok(html.includes('Autor: Jan z Brna'))
    assert.ok(html.includes('<strong>Eva z Prahy</strong>'))
    assert.ok(visibleText(html).includes('Zdroj: Archiv k výročí'))
    assert.ok(html.includes('Vedneměsíčník, z. s., IČO 22851356'))
    assert.ok(sent.subject.includes('ke článku „Obědy v jídelně“'))
  })
})

describe('the welcome e-mail', () => {
  it('signs as the magazine, ends in the house pattern and colours only its primary button', () => {
    let sent = welcomeEmail({
      articleName: 'Školní jídelna po roce',
      artworksUrl: 'https://publikace.vednemesicnik.test/l/AAAAAAAAAAAA/artworks',
      coauthors: [],
      documentUrl: 'https://docs.google.com/document/d/x/edit',
      formKey: 'form-1',
      issueName: 'VDM_2026_5',
      to: 'tereza.vlkova@external.test',
    })
    assert.equal(sent.name, 'Publikace Vedneměsíčník')
    assert.ok(sent.htmlBody.includes('S\u00a0pozdravem'))
    assert.ok(
      sent.htmlBody.includes(
        'Tento e-mail jste obdrželi na základě adresy uvedené u\u00a0vašeho jména při založení článku.',
      ),
    )
    assert.ok(!sent.htmlBody.includes('studentské nekritické noviny'))
    /* The button's cell and its link, each with its ground. */
    assert.equal(sent.htmlBody.match(/[;"]color:(?!inherit)/g)?.length, 2)
    assert.equal(sent.htmlBody.match(/background-color:#7c3aed;color:#ffffff/g)?.length, 2)
  })

  it('names only the next steps and announces no later e-mail', () => {
    let html = welcomeEmail({
      articleName: 'Školní jídelna po roce',
      artworksUrl: 'https://publikace.vednemesicnik.test/l/AAAAAAAAAAAA/artworks',
      coauthors: [],
      documentUrl: 'https://docs.google.com/document/d/x/edit',
      formKey: 'form-1',
      issueName: 'VDM_2026_5',
      to: 'tereza.vlkova@external.test',
    }).htmlBody
    assert.ok(html.includes('Text pište přímo v\u00a0dokumentu Google.'))
    assert.ok(html.includes('Až bude text připravený ke korektuře, dejte prosím vědět šéfredakci.'))
    assert.ok(!html.includes('Souhlasím'))
    assert.ok(!html.includes('finální verzi'))
    assert.ok(!html.includes('Souhrnné upozornění'))
  })

  it('keeps every one-letter word of its own with the next, and the names as typed', () => {
    let sent = welcomeEmail({
      articleName: 'Obědy v jídelně',
      artworksUrl: 'https://publikace.vednemesicnik.test/l/AAAAAAAAAAAA/artworks',
      coauthors: ['Jan z Brna', 'Robin Malá'],
      documentUrl: 'https://docs.google.com/document/d/x/edit',
      formKey: 'form-1',
      issueName: 'VDM_2026_5',
      to: 'tereza.vlkova@external.test',
    })
    let html = sent.htmlBody
    assert.ok(!LOOSE_ONE_LETTER_WORD.test(ownText(html, ['Obědy v jídelně', 'Jan z Brna'])))
    assert.ok(html.includes('článek „Obědy v jídelně“ je zařazený'))
    assert.ok(html.includes('podílejí Jan z Brna a\u00a0Robin Malá.'))
    assert.ok(html.includes('Dotazy k\u00a0textu pište přímo do komentářů v\u00a0dokumentu.'))
    assert.equal(sent.subject, 'Článek „Obědy v jídelně“ je ve vydání VDM_2026_5')
  })
})
