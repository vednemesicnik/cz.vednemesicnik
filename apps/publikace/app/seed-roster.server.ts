import { createRosterStore } from './data/roster.server.ts'
import { rosterPeople } from './data/schema.generated.ts'
import { readSheet, type SheetKind, type SheetRow } from './domain/public/roster-sheets.ts'
import { stamp } from './domain/time.ts'
import { SEEDED_AT, type TestApp } from './test-app.server.ts'

/** The newsroom's sheet as Google downloads its two lists, with fictional people only. */
export const ROLES_CSV = `Role,Označení na webu,Pořadí
Šéfredaktorka/šéfredaktor,Šéfredakce,1
Redaktorka/redaktor,Redakce,2
Korektorka/korektor,Korektura,3
Grafička/grafik,Grafika a sazba,4
Ilustrátorka/ilustrátor,Ilustrace,5
Fotografka/fotograf,Fotografie,6
Správkyně/správce sociálních sítí,Sociální sítě,7
Poradkyně/poradce,Radí nám,8
`

export const CONTACTS_CSV = `Jméno,Role,E-mail,Telefon,Poznámka,Stav
Eva Adamová,"Redaktorka/redaktor, Korektorka/korektor",eva.adamova@vednemesicnik.test,,,V redakci
Ondřej Beneš,"Redaktorka/redaktor, Ilustrátorka/ilustrátor, Fotografka/fotograf, Správkyně/správce sociálních sítí","ondrej.benes@vednemesicnik.test, benes.kresli@external.test",,,V redakci
Klára Dvořáková,,klara.dvorakova@vednemesicnik.test,,,V redakci
Marie Horáková,"Šéfredaktorka/šéfredaktor, Redaktorka/redaktor",marie@vednemesicnik.test,,,V redakci
Matyáš Kučera,Fotografka/fotograf,,,,V redakci
Tereza Malá,Grafička/grafik,tereza.mala@external.test,,,V redakci
Jakub Novák,"Korektorka/korektor, Správkyně/správce sociálních sítí",jakub@vednemesicnik.test,,,V redakci
Alžběta Černá,Redaktorka/redaktor,alzbeta.cerna@external.test,,,Mimo redakci
Vojtěch Holub,"Grafička/grafik, Ilustrátorka/ilustrátor",vojtech.holub@external.test,,,Mimo redakci
Jan Říha,,,,,Vyřazení bez odpovědi
Barbora Šimková,Redaktorka/redaktor,barbora.simkova@external.test,,,Mimo redakci
`

/** The same list later: two more people, and rows the import leaves to a person (`16k`). */
export const LATER_CONTACTS_CSV = `${CONTACTS_CSV}Adam Zeman,Fotografka/fotograf,adam.zeman@external.test,,,V redakci
Nela Kolářová,"Redaktorka/redaktor, Zvukařka/zvukař",nela.kolarova@external.test,,,
Eva Adamová,Redaktorka/redaktor,eva.adamova@external.test,,,V redakci
Vojta Holub,Grafička/grafik,vojtech.holub@external.test,,,V redakci
,Redaktorka/redaktor,beze.jmena@external.test,,,V redakci
`

/** The days an editor would have filled in, since the import brings none. */
const DAYS: Record<string, { joined?: string; left?: string }> = {
  'Alžběta Černá': { joined: '2022-09-01', left: '2026-06-30' },
  'Barbora Šimková': { joined: '2024-02-12', left: '2026-06-30' },
  'Eva Adamová': { joined: '2023-09-01' },
  'Jakub Novák': { joined: '2022-09-01' },
  'Klára Dvořáková': { joined: '2025-10-03' },
  'Marie Horáková': { joined: '2021-09-01' },
  'Matyáš Kučera': { joined: '2026-03-15' },
  'Ondřej Beneš': { joined: '2022-02-12' },
}

function rowsOf(kind: SheetKind, csv: string): SheetRow[] {
  let sheet = readSheet(kind, new TextEncoder().encode(csv))
  if (!sheet.ok) throw new Error(sheet.message)
  return sheet.rows
}

/** The roster as after the import, with the days filled in: seven people in the newsroom, four outside. */
export async function seedRoster(app: TestApp): Promise<void> {
  await createRosterStore(app.database).importSheets({
    at: SEEDED_AT,
    by: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
    contacts: rowsOf('contacts', CONTACTS_CSV),
    roles: rowsOf('roles', ROLES_CSV),
  })
  for (let [name, { joined, left }] of Object.entries(DAYS)) {
    await app.database.updateMany(
      rosterPeople,
      { changed_at: stamp(SEEDED_AT), joined_on: joined ?? null, left_on: left ?? null },
      { where: { name } },
    )
  }
}
