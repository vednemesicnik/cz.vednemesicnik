# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co kód doopravdy dělá, a přepsat ho znamená přepsat aplikaci, ne text.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nářadí jsou nástroje `ask_*` a žádný z nich neotevírá soubor, takže cesta
k němu by mu byla k ničemu. Co drží ve vlákně, je tedy otisk téhle chvíle — a když si všimneš, že
něco tady nesedí s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Fakturace pro spolek. Vystavuje faktury, posílá je odběratelům, hlídá, co je zaplacené a co
uteklo. Uvnitř ji používají dva tři lidé, kteří spolek vedou.

Texty ale nečte jen jeden druh člověka, a na tom hodně záleží:

| Kde                               | Kdo to čte         | Jaký je to text                    |
| --------------------------------- | ------------------ | ---------------------------------- |
| obrazovka aplikace                | ten, kdo fakturuje | nástroj — smí být stručný a věcný  |
| PDF faktury (`invoice-sheet.tsx`) | odběratel          | **doklad** — tón je formální       |
| e‑mail s fakturou                 | odběratel          | **zpráva** — tón je lidský, krátký |

Věta, která je správně na obrazovce, bývá špatně v dokladu a naopak. Otázka vždycky říká,
o který ze tří případů jde; když to neříká, je to chyba otázky — zeptej se.

## Co má Fakturace společné s ostatními aplikacemi

Tíž lidé pracují i v Publikaci, Žádostech, Schůzkách, Portálu a Úkolech. Panel, přihlášení, odhlášení,
chybové stránky a tvar Nastavení mají všechny stejné a **jejich slova se nemění jen tady**:

- Z dialogu se odchází tlačítkem **Zpět**. _Zrušit_ v těchhle aplikacích pojmenovává čin.
- `Přihlásit se přes Google`, `Odhlásit se`, `Jste odhlášeni`, `Stránka nenalezena`,
  `Stránku se nepodařilo načíst`, `Akce se neprovedla`, `Výsledek akce není jistý`, `Úlohy na pozadí`.

Takhle je Fakturace nakreslená. Kód ji dohání v #1954 a do té doby na některých místech mluví ještě
po svém.

**Kdo co smí, určují dvě věci: správci a skupiny.** _Správce_ je účet a otevře jen Nastavení: přístup,
údaje spolku, bankovní účet, texty. _Člen_ je kdokoli z některé skupiny Google, kterou správce
v Nastavení přidal, a otevře faktury, odběratele a svůj podpis; mezi členy rozdíl není. Správce, který
v žádné z těch skupin není, faktury nevidí. Člověk může být obojí. Kdo je ve které skupině, mění
_správce domény_ v Google Workspace; to je někdo jiný než správce Fakturace a věta je nesmí splést.

**Účet aplikace `fakturace.app@`** je účet, pod kterým aplikace zapisuje do _tabulky pro účetní_,
a dnes nedělá nic jiného. Připojí ho správce v Nastavení přihlášením přes Google. Stavy: _Nepřipojeno_
(nikdy nebyl), _Připojeno_, _Odpojeno_ (Google ho přestal přijímat; proč, aplikace neví). Odpojit ho jde
jen v Googlu. Bez něj se nezapisuje tabulka a všechno ostatní běží dál. E‑maily z něj nechodí, ty
odcházejí ze schránky `fakturace@`. K ní se aplikace nepřihlašuje; zprávy o nedoručení v ní vyhledává
samostatný skript a aplikace od něj dostane u každé adresu, předmět, datum a krátký úryvek.

**Tabulka pro účetní** je dokument v Tabulkách Google: list pro každý rok, na něm všechny doklady roku
a jejich platby. Účetní ji jen čte a do aplikace se nepřihlašuje. Aplikace jednou za hodinu
porovná své doklady s tím, co do ní zapsala naposled, a rok, který se změnil, zapíše celý znovu. Co do
listu někdo dopsal, přepíše až tehdy.

## Termíny: co se nesmí přejmenovat

Tohle nejsou slova, jsou to **jména věcí**. Každé z nich pojmenovává něco, co má v aplikaci
svou obrazovku, svůj sloupec nebo svůj řádek na dokladu. Synonymum je rozpojí a od té chvíle
jedna obrazovka mluví o něčem jiném než druhá.

- **odběratel** — ten, komu fakturujeme. Ne „klient", ne „zákazník", ne „příjemce".
- **dodavatel** — my. Údaje spolku z Nastavení. Koncept je přebírá průběžně: uložení Nastavení
  je propíše do všech konceptů. Vystavená faktura si nechá ty, se kterými byla vystavena.
- **faktura** / **doklad** — nejsou totéž a nejde je prohodit: _faktura_ je záznam v aplikaci,
  _doklad_ je ta věc, kterou drží odběratel v ruce. Když se mluví o tom, co je vytištěné a
  neměnné, je to doklad.
- **koncept** — faktura, která ještě nebyla vystavena. Ne „rozpracovaná", ne „návrh".
- **vystavit** — účetní čin: spotřebuje číslo, zmrazí částky, rozjede splatnost.
- **odeslat** — poslat to odběrateli. **Je to jiný čin než vystavit** a smí se stát o den
  později, poštou, nebo vůbec.
- **splatnost** — může označovat datum i počet dní, ze kterého se datum určí. U počtu dní vždy uveďte
  jednotku v popisku nebo u hodnoty.
- **zaokrouhlení** — jak se sečtené řádky srovnají na částku k úhradě.
- **položka** — jeden řádek faktury.
- **upomínka** — připomenutí nezaplacené faktury.
- **storno** — zrušení vystaveného dokladu.
- **pravidlo opakování**, dál jen **pravidlo** — podle něj aplikace sama v pravidelných termínech
  vystaví fakturu, nebo připraví koncept. Nikdy nic neodešle. Patří odběrateli, ne faktuře.
- **termín** (pravidla) — den, kdy pravidlo něco vytvoří. Konec po počtu se počítá v termínech, ne ve
  fakturách, protože v některém může vzniknout jen koncept.
- **pozastavit** / **zapnout** — jde vzít zpět. **Ukončit** pravidlo je napořád. **Vyčerpané** je to,
  kterému termíny došly samy.
- **značka** — slovo ve složených závorkách v popisu položky (`{mesic}`), za které se na faktuře
  doplní údaj podle data vystavení.

Když ti některý z těch termínů přijde špatný, **řekni to a pojmenuj ho**. Nevyměňuj ho potichu
za lepší slovo — přejmenování termínu je změna aplikace, kterou musí někdo provést na všech
místech naráz, a stojí za to ji udělat vědomě.

Všechno ostatní je **slovní zásoba** a je volná: pořádek slov, spojky, jestli věta začíná
slovesem, jestli je tam „prosím". Tam se ta práce odehrává.

## Stavy faktury: přesná jména

Faktura má v aplikaci právě jeden štítek, i když je pravda víc věcí naráz. Tohle jsou všechny
(`app/domain/invoice.ts`):

`Koncept` · `K odeslání` · `Odeslaná` · `Po splatnosti` · `Zaplacená` · `Částečně` ·
`Přeplaceno` · `Nedoručeno` · `K opravě` · `Nedobytná` · `Storno` · `Opravný doklad`

Doručení a platba mají svoje sady: `E‑mailem s PDF v příloze` / `Poštou` / `Osobně`, a
zaokrouhlení `Na celé koruny` / `Na desetihaléře` / `Nezaokrouhlovat`.

Tyhle řetězce jsou termíny. Věta, která o některém z nich mluví, ho **cituje přesně** — když
štítek říká `Po splatnosti`, věta pod ním neříká „po termínu".

## Co aplikace ví a co neví

Tady vznikají chyby, kterých se tenhle celý postup bojí: **plynulé věty, které tvrdí něco, co
aplikace nedělá.** Nepoznají se podle stylu, jen podle modelu. Tři skutečné případy, všechny
z téhle aplikace:

- _„Jednorázové faktury se nezaokrouhlují."_ — **vymýšlí entitu.** Nic takového jako jednorázová
  faktura v datech není. Zaokrouhlení přichází z karty odběratele, takže faktura pro _uloženého_
  odběratele nastaveného na `Nezaokrouhlovat` se taky nezaokrouhlí.
- _„Zaokrouhlení se řídí nastavením odběratele."_ — **odporuje modelu.** Faktura si při založení
  konceptu bere vlastní kopii; pozdější změna na kartě už se k ní nedostane.
- _„— jednorázový odběratel —"_ — **tvrdí, co aplikace nemůže vědět.** Nic neříká, že tahle
  strana bude fakturována jednou. Aplikace ví jen to, že faktura nemá vazbu na uložený záznam.

Obecné pravidlo, ze kterého všechny tři plynou: **co je jednou vystavené, je zmrazené.**
Odběratele a zaokrouhlení má faktura vlastní už od založení konceptu a pozdější změna na kartě se
k nim nevrátí. Výjimka je jediná: konceptu, kterému adresa chybí, ji aplikace doplní, jakmile je
u odběratele úplná a nikdo do konceptu nenapsal jinou. Údaje dodavatele koncept přebírá z Nastavení při každém jejich uložení a zmrazí je až
vystavení, kdy faktura dostane i číslo, jméno a podpis a zmrazí se částky. K vystavené faktuře se
žádná pozdější změna nevrátí. Text, který slibuje, že se něco „přizpůsobí" nebo „aktualizuje", je
skoro vždycky nepravda.

_Zmrazené_ znamená „nic se nezmění samo", ne „nejde upravit". Fakturu `K odeslání` a fakturu
`K opravě` jde výslovně upravit: číslo a datum vystavení zůstanou a uložení může založit **novou
verzi dokladu**. Každá verze zůstává v aplikaci jako záznam toho, co v ní stálo. Soubor PDF je
ale jeden a nové uložení ho přepíše — věta tedy smí mluvit o verzích, ne slibovat, že původní
soubor zůstane.

**Verze ani řádek v historii ale nevzniknou vždycky, a je to jedna a tatáž podmínka**: založí je
jen změna toho, **co se na doklad tiskne** — odběratel a jeho adresa, IČO, DIČ, datum vystavení,
splatnost, způsob úhrady, číslo objednávky, položky, zaokrouhlení a poznámka na faktuře. Formulář
ale nese i pole, která se netisknou: _E‑mail pro odeslání_ a volbu _Doručení_. Uložení, které
změnilo jen je — nebo nezměnilo nic — **verzi nezaloží a do historie nezapíše**. Věta, která
vznik verze slibuje bez podmínky, je proto nepravda; to je chyba, kterou tenhle text sám nesl do 17. 9. 2026.

Druhé pravidlo: **zaplaceno není stav dokladu.** Je to fakt o penězích, které dorazily, a může
být napůl pravda (`Částečně`) i víc než pravda (`Přeplaceno`). Věta, která říká, že faktura
„přejde do stavu zaplaceno", popisuje jinou aplikaci.

## Hlas

Aplikace mluví **neosobně a bez omluv**. Nemá já a nemá osobnost.

- `Nepodařilo se uložit.` — ne `Nepodařilo se mi uložit.`
- `Zatím není zaznamenaná žádná upomínka.` — ne `Zatím jsme neposlali žádnou upomínku.`
  Nemá ani _my_: věta, kterou nejde říct bez mluvčího, není hláška aplikace.
- `Vyplňte e‑mail — bez něj nelze fakturu odeslat.` — rozkaz, a za pomlčkou důvod.
- `IČO musí mít osm číslic.` — konstatování, ne výtka.
- `Datum splatnosti nemůže předcházet datu vystavení.`

Z toho plyne zbytek:

- **Jasná, dobře čitelná a srozumitelná na první přečtení, a zbytečně ne dlouhá.** Tak má znít každá
  věta. Má svoje sloveso a nic v ní není k domyšlení: zkratka, kterou si čtenář musí doplnit, šetří
  místo na jeho úkor.
- **Nikdy nepojmenuje stroj.** Žádná tabulka, řádek, požadavek, server, validace, pole.
  Člověk vyplňuje _e‑mail_, ne _pole e‑mail_. Výjimka: _původní tabulka faktur_ je dokument, ve
  kterém spolek faktury vedl před Fakturací a kde si lidé údaj ověří, takže se jmenovat smí. Stejně
  tak _tabulka pro účetní_.
- **Důvod patří za pomlčku**, když věc bez něj nedává smysl. Ne do závorky a ne do druhé věty.
- **Kratší vyhrává** a věta vyhrává nad souvětím — ale nikdy za cenu tvrzení, které není pravda.
- Chybová věta říká, co udělat, ne co se stalo špatně. **Výjimka: když udělat nejde nic.**
  Některé akty se odmítnou tak, že druhý pokus neexistuje — akt už je zapsaný a nejde vzít
  zpět, nebo se doklad mezitím stornoval. Tam se rozkaz nevymýšlí: byl by to slib. Věta místo
  toho řekne, co platí, a proč se to nedá obejít.

## Formáty a typografie

- Měna je koruna, píše se `Kč` za částkou s mezerou a **vždycky s haléři**: `19 800,00 Kč`, i v seznamu
  a v nadpisu, aby šla částka porovnat s výpisem z banky.
- Datum se **zobrazuje** jako `15. 8. 2026`, ale do formuláře se **zadává** jako `dd.mm.rrrr`,
  a přesně tak to říká chybová hláška. Když věta o datu radí, co napsat, drží se druhého tvaru.
- Pomlčka ve větě je **em dash** `—` s mezerami, ne spojovník.
- V aplikaci se na pár místech používá **nezlomitelný spojovník** U+2011 (`e‑mail`). Je to
  vědomé rozhodnutí pro konkrétní místa, ne obecné pravidlo. **Nenasazuj ho sám** — když si
  myslíš, že tam patří, řekni to slovy. PDF i e‑mail sázejí Arial a ten ten znak nemusí mít.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména odběratelů, adresy a částky v příkladech jsou vymyšlené, e‑maily
končí na `external.test` a naše vlastní na `vednemesicnik.test`. Repozitář aplikace je veřejný a tohle je totéž pravidlo.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout; nevyber
  potichu tu kratší.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání. Odpověď
  proti odhadu je horší než žádná, protože vypadá stejně dobře.
