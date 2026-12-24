import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type ApprovalEmailDetails,
  approvalEmail,
  approvalMailKey,
} from './approval-email.server.ts'
import { licenceAttachment } from './consent-email.server.ts'

const HASH = 'f27d03217672c1b563f228ed4f148afa4754d20a1fbdf9f46b4192f57fdba81d'

const DETAILS: ApprovalEmailDetails = {
  articleName: 'Kavárna <v> knihovně & „u nás“',
  attachment: licenceAttachment(HASH, new Uint8Array([1, 2, 3])),
  authorEmail: 'tereza.vlkova@external.test',
  clauseKey: '20261121T081200_1',
  issueName: 'VDM_2026_6',
  pdfHash: HASH,
  replacesAgreed: false,
  replacesEarlier: false,
  sendKey: '20261121T081200_1_2',
  signature: 'Tereza "Terka" Vlková',
}

/*
 * What `SCRIPT__Publication__Article_Approvals` made of the same details with its own template, so
 * that an author reads the same e-mail and agrees to the same clause whichever of them sent it.
 * `~` is a no-break space.
 */
const SUBJECT =
  'Žádost o potvrzení finální verze článku „Kavárna <v> knihovně & „u nás““ – VDM_2026_6 [20261121T081200_1]'

const OPENINGS = {
  first: [
    'Dobrý den, zasíláme vám finální verzi díla „Kavárna <v> knihovně & „u nás““ určeného',
    'k~publikaci v~časopisu Vedneměsíčník, číslo vydání VDM_2026_6 . Prosíme vás',
    'o~prostudování zaslaného dokumentu a~potvrzení následující redakční doložky.',
  ].join(' '),
  replacesEarlier: [
    'Dobrý den, zasíláme vám novou finální verzi díla „Kavárna <v> knihovně & „u nás““',
    'určeného k~publikaci v~časopisu Vedneměsíčník, číslo vydání VDM_2026_6 . Pokud vám',
    'přišla dřívější žádost, už na ni prosím neodpovídejte. Prostudujte si prosím přiloženou',
    'novou verzi a~potvrďte následující redakční doložku odpovědí na tento e-mail, i~pokud',
    'jste s~dřívější verzí už souhlasili.',
  ].join(' '),
  replacesAgreed: [
    'Dobrý den, zasíláme vám novou finální verzi díla „Kavárna <v> knihovně & „u nás““',
    'určeného k~publikaci v~časopisu Vedneměsíčník, číslo vydání VDM_2026_6 . Váš předchozí',
    'souhlas se vztahuje k~dřívější verzi. Prostudujte si prosím přiložené PDF a~potvrďte',
    'následující redakční doložku odpovědí na tento e-mail.',
  ].join(' '),
}

const CLAUSE_AND_ENDING = [
  'Redakční doložka Autor potvrzuje, že se seznámil s~finální verzí díla „Kavárna <v>',
  'knihovně & „u nás““ identifikovanou ověřovacím otiskem (hash):',
  'f27d03217672c1b563f228ed4f148afa4754d20a1fbdf9f46b4192f57fdba81d a~souhlasí s~jeho',
  'zveřejněním v~časopisu Vedneměsíčník. Autor potvrzuje, že je autorem nebo spoluautorem',
  'tohoto díla a~že k~dílu neváznou práva třetích osob bránící jeho užití podle této',
  'licence. Autor prohlašuje, že je oprávněn udělit níže uvedenou licenci v~rozsahu',
  'odpovídajícím jeho autorským právům a~že v~případě, že by se ukázalo, že k~části díla',
  'váznou práva třetích osob, nese za takovou skutečnost odpovědnost. Autor tímto uděluje',
  'spolku Vedneměsíčník, z. s., IČO 22851356, bezúplatnou nevýhradní licenci k~užití díla',
  'pro účely vydávání časopisu Vedneměsíčník, zejména k~jeho zveřejnění v~tištěné',
  'i~digitální podobě, na webových stránkách, v~online archivu a~pro propagaci časopisu,',
  'včetně zveřejnění na sociálních sítích. Autor souhlasí s~jazykovými a~stylistickými',
  'úpravami díla, se zkrácením textu a~s~úpravami rozsahu a~formátu pro potřeby vydání',
  'a~zveřejnění, přičemž dílo nebude měněno způsobem snižujícím jeho hodnotu. Autor',
  'souhlasí s~uvedením svého jména ve tvaru: „Tereza "Terka" Vlková“ Licence se poskytuje',
  'bez územního omezení a~na dobu trvání majetkových autorských práv k~dílu. Potvrzení',
  'souhlasu bude redakcí uchováno jako doklad o~udělení licence. Prosím, potvrďte souhlas',
  'odpovědí na tento e-mail jediným slovem „Souhlasím“ . Takovou odpověď zpracujeme',
  'automaticky, jiné znění vyžaduje ruční kontrolu. Pokud máte dotaz nebo připomínku,',
  'napište je do odpovědi. Děkujeme. Vedneměsíčník Máte dotaz? Odpovězte na tento e-mail.',
  'Vedneměsíčník, z. s. IČO: 22851356 Tento e-mail jsme vám poslali, protože tato adresa je',
  'uvedená u~vašeho jména mezi autory článku.',
].join(' ')

/** What the e-mail reads as: its tags gone, its entities and its lines as text. */
function visibleText(html: string): string {
  return html
    .replaceAll(/<[^>]+>/g, ' ')
    .replaceAll(/&nbsp;|\u00a0/g, '~')
    .replaceAll(/\s+/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .trim()
}

describe('the e-mail with a final version', () => {
  it('reads word for word as the script’s, with each of its three openings', () => {
    let read = (details: Partial<ApprovalEmailDetails>) =>
      visibleText(approvalEmail({ ...DETAILS, ...details }).htmlBody)
    assert.equal(read({}), `${SUBJECT} ${OPENINGS.first} ${CLAUSE_AND_ENDING}`)
    assert.equal(
      read({ replacesEarlier: true }),
      `${SUBJECT} ${OPENINGS.replacesEarlier} ${CLAUSE_AND_ENDING}`,
    )
    assert.equal(
      read({ replacesAgreed: true, replacesEarlier: true }),
      `${SUBJECT} ${OPENINGS.replacesAgreed} ${CLAUSE_AND_ENDING}`,
    )
  })

  it('has the subject the reply is found by, and the PDF named by its fingerprint', () => {
    let sent = approvalEmail(DETAILS)
    assert.equal(sent.subject, SUBJECT)
    assert.equal(sent.to, 'tereza.vlkova@external.test')
    assert.equal(sent.name, 'Publikace Vedneměsíčník')
    assert.deepEqual(sent.attachments, [
      { data: 'AQID', filename: `${HASH}.pdf`, mimeType: 'application/pdf' },
    ])
  })

  it('goes under the key the script gave the same sending', () => {
    let key = 'article-approvals:6548f5d876dffe76312ae4dc5e8827b26104d3a810dd7e1c6663549d88be0360'
    assert.equal(approvalMailKey('20261121T081200_1_2'), key)
    assert.equal(approvalEmail(DETAILS).idempotencyKey, key)
  })
})
